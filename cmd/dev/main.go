package main

import (
	"log"
	"net/http"

	"github.com/deevyn9/divineobeten/internal/ratings"
)

func main() {
	http.Handle("/api/ratings", ratings.FromEnv())
	log.Println("ratings api on http://localhost:8080")
	log.Fatal(http.ListenAndServe(":8080", nil))
}