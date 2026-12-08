package handler

import (
	"net/http"

	"github.com/deevyn9/divineobeten/internal/ratings"
)

// built once per cold start, then reused by every request
var h = ratings.FromEnv()

// Handler is called by Vercel for /api/ratings.
func Handler(w http.ResponseWriter, r *http.Request) {
	h.ServeHTTP(w, r)
}