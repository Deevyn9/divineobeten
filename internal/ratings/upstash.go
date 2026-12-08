package ratings

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const hashKey = "portfolio:ratings" // one Redis hash: voter id -> stars

// Upstash is a Store backed by Upstash Redis's REST API: plain HTTPS, no driver.
type Upstash struct {
	url    string
	token  string
	client *http.Client
}

// compile-time check: if Upstash ever stops satisfying Store, the build fails here
var _ Store = (*Upstash)(nil)

func NewUpstash(url, token string) *Upstash {
	return &Upstash{
		url:    strings.TrimRight(url, "/"),
		token:  token,
		client: &http.Client{Timeout: 5 * time.Second}, // never hang on the database
	}
}

// do sends one Redis command, e.g. do(ctx, "HSET", key, field, "4"),
// and returns the raw "result" from the reply.
func (u *Upstash) do(ctx context.Context, args ...string) (json.RawMessage, error) {
	body, err := json.Marshal(args)
	if err != nil {
		return nil, err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, u.url, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+u.token)
	req.Header.Set("Content-Type", "application/json")

	res, err := u.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close() // runs when do returns, whichever way it returns

	var out struct {
		Result json.RawMessage `json:"result"`
		Error  string          `json:"error"`
	}
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		return nil, err
	}
	if out.Error != "" {
		return nil, fmt.Errorf("upstash: %s", out.Error)
	}
	return out.Result, nil
}

func (u *Upstash) SetRating(ctx context.Context, voter string, value int) error {
	_, err := u.do(ctx, "HSET", hashKey, voter, strconv.Itoa(value))
	return err
}

func (u *Upstash) AllRatings(ctx context.Context) (map[string]int, error) {
	raw, err := u.do(ctx, "HGETALL", hashKey)
	if err != nil {
		return nil, err
	}

	// HGETALL replies with a flat list: [field, value, field, value, ...]
	var flat []string
	if err := json.Unmarshal(raw, &flat); err != nil {
		return nil, err
	}

	out := make(map[string]int, len(flat)/2)
	for i := 0; i+1 < len(flat); i += 2 {
		if n, err := strconv.Atoi(flat[i+1]); err == nil {
			out[flat[i]] = n
		}
	}
	return out, nil
}

func (u *Upstash) Hit(ctx context.Context, key string, window time.Duration) (int, error) {
	raw, err := u.do(ctx, "INCR", key)
	if err != nil {
		return 0, err
	}

	var n int
	if err := json.Unmarshal(raw, &n); err != nil {
		return 0, err
	}

	if n == 1 { // first request in the window starts the countdown
		if _, err := u.do(ctx, "EXPIRE", key, strconv.Itoa(int(window.Seconds()))); err != nil {
			return 0, err
		}
	}
	return n, nil
}