package auth

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
)

var (
	// ErrUnauthenticated is returned when the auth-service rejects the token.
	ErrUnauthenticated = errors.New("unauthenticated")
	// ErrUnavailable is returned when the auth-service cannot be reached or
	// answers with an unexpected response.
	ErrUnavailable = errors.New("auth service unavailable")
)

// User mirrors the user.DTO returned by the auth-service /api/v1/me endpoint.
type User struct {
	ID       int64    `json:"id"`
	Username string   `json:"username"`
	Email    string   `json:"email"`
	Roles    []string `json:"roles"`
	Status   string   `json:"status"`
}

func (u User) HasRole(role string) bool {
	for _, r := range u.Roles {
		if r == role {
			return true
		}
	}
	return false
}

// Verifier resolves an Authorization header into the authenticated user.
type Verifier interface {
	Verify(ctx context.Context, authHeader string) (User, error)
}

// Client delegates token verification to the auth-service over HTTP.
type Client struct {
	baseURL    string
	httpClient *http.Client
}

func NewClient(baseURL string, timeout time.Duration) *Client {
	return &Client{
		baseURL:    strings.TrimRight(baseURL, "/"),
		httpClient: &http.Client{Timeout: timeout},
	}
}

// Verify forwards the Authorization header to GET /api/v1/me on the
// auth-service and returns the user it identifies.
func (c *Client) Verify(ctx context.Context, authHeader string) (User, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.baseURL+"/api/v1/me", nil)
	if err != nil {
		return User{}, fmt.Errorf("%w: build request: %v", ErrUnavailable, err)
	}
	req.Header.Set("Authorization", authHeader)
	req.Header.Set("Accept", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return User{}, fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	defer resp.Body.Close()

	switch resp.StatusCode {
	case http.StatusOK:
		var u User
		if err := json.NewDecoder(resp.Body).Decode(&u); err != nil {
			return User{}, fmt.Errorf("%w: decode response: %v", ErrUnavailable, err)
		}
		return u, nil
	case http.StatusUnauthorized:
		return User{}, ErrUnauthenticated
	default:
		return User{}, fmt.Errorf("%w: unexpected status %d", ErrUnavailable, resp.StatusCode)
	}
}
