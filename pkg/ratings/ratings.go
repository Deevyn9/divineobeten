// Package ratings holds the rules for the portfolio's star ratings.
// It knows nothing about Vercel or Redis: it talks to a Store interface,
// which is what makes it easy to test.
package ratings

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"math"
	"regexp"
	"time"
)

// Summary is what the website shows. The struct tags decide the JSON names.
type Summary struct {
	Average float64 `json:"average"`
	Count   int     `json:"count"`
}

// Store is everything the service needs from a database. Any type with these
// three methods can be plugged in (Upstash in production, a map in tests).
type Store interface {
	SetRating(ctx context.Context, voter string, value int) error
	AllRatings(ctx context.Context) (map[string]int, error)
	// Hit counts one request under key and returns how many were seen in the window.
	Hit(ctx context.Context, key string, window time.Duration) (int, error)
}

// Errors are values in Go. Callers compare against these with errors.Is.
var (
	ErrBadValue    = errors.New("value must be a whole number from 1 to 5")
	ErrBadVoter    = errors.New("bad voter id")
	ErrRateLimited = errors.New("too many requests")
)

var voterPattern = regexp.MustCompile(`^[a-zA-Z0-9-]{16,64}$`)

const maxChangesPerHour = 10

type Service struct {
	store Store
	salt  string
}

func New(store Store, salt string) *Service {
	return &Service{store: store, salt: salt}
}

// Summary averages every stored rating.
func (s *Service) Summary(ctx context.Context) (Summary, error) {
	all, err := s.store.AllRatings(ctx)
	if err != nil {
		return Summary{}, err
	}

	sum, count := 0, 0
	for _, v := range all {
		if v >= 1 && v <= 5 {
			sum += v
			count++
		}
	}
	if count == 0 {
		return Summary{}, nil
	}

	avg := math.Round(float64(sum)/float64(count)*10) / 10
	return Summary{Average: avg, Count: count}, nil
}

// Rate saves (or replaces) one visitor's rating and returns the new summary.
func (s *Service) Rate(ctx context.Context, ip, voter string, value int) (Summary, error) {
	if value < 1 || value > 5 {
		return Summary{}, ErrBadValue
	}
	if !voterPattern.MatchString(voter) {
		return Summary{}, ErrBadVoter
	}

	// the limit is counted per hashed IP, so the address itself is never stored
	hits, err := s.store.Hit(ctx, "portfolio:rl:"+s.hashIP(ip), time.Hour)
	if err != nil {
		return Summary{}, err
	}
	if hits > maxChangesPerHour {
		return Summary{}, ErrRateLimited
	}

	if err := s.store.SetRating(ctx, voter, value); err != nil {
		return Summary{}, err
	}
	return s.Summary(ctx)
}

func (s *Service) hashIP(ip string) string {
	sum := sha256.Sum256([]byte(ip + s.salt))
	return hex.EncodeToString(sum[:8])
}