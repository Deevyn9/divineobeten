package ratings

import (
	"encoding/json"
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"strings"
)

// NewHandler turns HTTP requests into calls on the service and back into JSON.
// A handler is anything with a ServeHTTP method, so Vercel and a local server
// can both run exactly this.
func NewHandler(svc *Service, allowedOrigins map[string]bool) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {

		case http.MethodGet:
			sum, err := svc.Summary(r.Context())
			if err != nil {
				log.Printf("summary: %v", err)
				writeJSON(w, http.StatusBadGateway, map[string]string{"error": "storage unavailable"})
				return
			}
			w.Header().Set("Cache-Control", "public, s-maxage=30, stale-while-revalidate=300")
			writeJSON(w, http.StatusOK, sum)

		case http.MethodPost:
			// only your own pages may rate
			if !allowedOrigins[r.Header.Get("Origin")] {
				writeJSON(w, http.StatusForbidden, map[string]string{"error": "forbidden"})
				return
			}

			var in struct {
				Value int    `json:"value"`
				Voter string `json:"voter"`
			}
			r.Body = http.MaxBytesReader(w, r.Body, 1<<10) // 1 KB is plenty
			// decoding into an int also rejects 4.5, so "whole number" is checked for free
			if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": "bad json"})
				return
			}

			sum, err := svc.Rate(r.Context(), clientIP(r), in.Voter, in.Value)
			switch {
			case err == nil:
				writeJSON(w, http.StatusOK, sum)
			case errors.Is(err, ErrBadValue), errors.Is(err, ErrBadVoter):
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			case errors.Is(err, ErrRateLimited):
				writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "slow down"})
			default:
				log.Printf("rate: %v", err)
				writeJSON(w, http.StatusBadGateway, map[string]string{"error": "storage unavailable"})
			}

		default:
			w.Header().Set("Allow", "GET, POST")
			writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		}
	})
}

// FromEnv builds the real handler from environment variables.
// If the database is not configured it answers 503, and the website quietly
// falls back to storing the rating in the visitor's browser.
func FromEnv() http.Handler {
	url := firstEnv("UPSTASH_REDIS_REST_URL", "KV_REST_API_URL")
	token := firstEnv("UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_TOKEN")

	if url == "" || token == "" {
		return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "not configured"})
		})
	}

	svc := New(NewUpstash(url, token), os.Getenv("RATING_SALT"))
	return NewHandler(svc, map[string]bool{
		"https://divineobeten.xyz":     true,
		"https://www.divineobeten.xyz": true,
		"http://localhost:4321":        true, // astro dev
	})
}

func firstEnv(keys ...string) string {
	for _, k := range keys {
		if v := os.Getenv(k); v != "" {
			return v
		}
	}
	return ""
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func clientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		first, _, _ := strings.Cut(xff, ",")
		return strings.TrimSpace(first)
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}