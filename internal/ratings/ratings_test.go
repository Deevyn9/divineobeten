package ratings

import (
	"context"
	"errors"
	"testing"
	"time"
)

// fakeStore keeps everything in maps. It satisfies Store without declaring it.
type fakeStore struct {
	votes map[string]int
	hits  map[string]int
}

func newFake() *fakeStore {
	return &fakeStore{votes: map[string]int{}, hits: map[string]int{}}
}

func (f *fakeStore) SetRating(_ context.Context, voter string, v int) error {
	f.votes[voter] = v
	return nil
}

func (f *fakeStore) AllRatings(context.Context) (map[string]int, error) { return f.votes, nil }

func (f *fakeStore) Hit(_ context.Context, key string, _ time.Duration) (int, error) {
	f.hits[key]++
	return f.hits[key], nil
}

func TestChangingARatingReplacesIt(t *testing.T) {
	svc := New(newFake(), "salt")
	ctx := context.Background()

	if _, err := svc.Rate(ctx, "1.1.1.1", "voter-aaaaaaaaaaaa", 4); err != nil {
		t.Fatal(err)
	}
	got, err := svc.Rate(ctx, "1.1.1.1", "voter-aaaaaaaaaaaa", 2)
	if err != nil {
		t.Fatal(err)
	}
	if got.Count != 1 || got.Average != 2 {
		t.Fatalf("got %+v, want 1 rating averaging 2", got)
	}
}

func TestRateValidation(t *testing.T) {
	tests := []struct {
		name  string
		voter string
		value int
		want  error
	}{
		{"zero stars", "voter-aaaaaaaaaaaa", 0, ErrBadValue},
		{"six stars", "voter-aaaaaaaaaaaa", 6, ErrBadValue},
		{"short voter id", "abc", 3, ErrBadVoter},
		{"valid", "voter-aaaaaaaaaaaa", 5, nil},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			_, err := New(newFake(), "salt").Rate(context.Background(), "1.1.1.1", tc.voter, tc.value)
			if !errors.Is(err, tc.want) {
				t.Fatalf("got %v, want %v", err, tc.want)
			}
		})
	}
}

func TestRateLimit(t *testing.T) {
	svc := New(newFake(), "salt")

	var err error
	for i := 0; i <= maxChangesPerHour; i++ { // one more request than allowed
		_, err = svc.Rate(context.Background(), "9.9.9.9", "voter-aaaaaaaaaaaa", 3)
	}
	if !errors.Is(err, ErrRateLimited) {
		t.Fatalf("got %v, want %v", err, ErrRateLimited)
	}
}