package management

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/auth"
)

// The management-service requires the caller's Bearer (issue #263).
func TestClientForwardsAuthorization(t *testing.T) {
	var got string
	server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		got = request.Header.Get("Authorization")
		writer.Write([]byte(`[]`))
	}))
	defer server.Close()

	ctx := auth.WithAuthorization(context.Background(), "Bearer abc")
	if _, err := NewClient(server.URL).ListProjects(ctx); err != nil {
		t.Fatalf("ListProjects: %v", err)
	}
	if got != "Bearer abc" {
		t.Errorf("Authorization header = %q, want %q", got, "Bearer abc")
	}
}

func TestClientList(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		switch request.URL.Path {
		case "/projetos/":
			writer.Write([]byte(`[{"id":1,"nome":"Reforço Escolar","tipo":"Educação"},{"id":3,"nome":"Inclusão Digital"}]`))
		default:
			writer.WriteHeader(http.StatusNotFound)
		}
	}))
	defer server.Close()

	client := NewClient(server.URL)

	projects, err := client.ListProjects(context.Background())
	if err != nil {
		t.Fatalf("ListProjects: %v", err)
	}
	if len(projects) != 2 || projects[0].ID != 1 || projects[0].Name != "Reforço Escolar" || projects[1].Name != "Inclusão Digital" {
		t.Errorf("ListProjects = %+v", projects)
	}
}

func TestClientUnavailable(t *testing.T) {
	client := NewClient("http://127.0.0.1:1")
	if _, err := client.ListProjects(context.Background()); !errors.Is(err, ErrUnavailable) {
		t.Errorf("ListProjects err = %v, want ErrUnavailable", err)
	}
}

func TestResolverNamesDegradesOnOutage(t *testing.T) {
	var calls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		if calls.Add(1) == 1 {
			writer.Write([]byte(`[{"id":1,"nome":"Geral"}]`))
			return
		}
		writer.WriteHeader(http.StatusInternalServerError)
	}))
	defer server.Close()

	resolver := NewResolver(NewClient(server.URL))
	names := resolver.Names(context.Background())
	if names[1] != "Geral" {
		t.Fatalf("first Names = %v", names)
	}

	resolver.mu.Lock()
	resolver.fetchedAt = time.Now().Add(-time.Hour) // expire the TTL
	resolver.mu.Unlock()

	names = resolver.Names(context.Background())
	if names[1] != "Geral" {
		t.Errorf("stale Names after outage = %v, want stale snapshot", names)
	}
}

func TestResolverNamesEmptyWithoutCache(t *testing.T) {
	resolver := NewResolver(NewClient("http://127.0.0.1:1"))
	names := resolver.Names(context.Background())
	if len(names) != 0 {
		t.Errorf("Names = %v, want empty map", names)
	}
}

func TestResolverListReportsOutage(t *testing.T) {
	resolver := NewResolver(NewClient("http://127.0.0.1:1"))
	if _, err := resolver.List(context.Background()); !errors.Is(err, ErrUnavailable) {
		t.Errorf("List err = %v, want ErrUnavailable", err)
	}
}

func TestResolverExists(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		writer.Write([]byte(`[{"id":7,"nome":"Geral"}]`))
	}))
	defer server.Close()

	resolver := NewResolver(NewClient(server.URL))
	if ok, err := resolver.Exists(context.Background(), 7); err != nil || !ok {
		t.Errorf("Exists(7) = %v, %v", ok, err)
	}
	if ok, err := resolver.Exists(context.Background(), 8); err != nil || ok {
		t.Errorf("Exists(8) = %v, %v; want false with nil error", ok, err)
	}
}

func TestResolverExistsDegradesToTrueOnOutage(t *testing.T) {
	resolver := NewResolver(NewClient("http://127.0.0.1:1"))
	ok, err := resolver.Exists(context.Background(), 1)
	if !ok {
		t.Error("Exists during outage = false, want true (write not blocked)")
	}
	if !errors.Is(err, ErrUnavailable) {
		t.Errorf("Exists err = %v, want ErrUnavailable", err)
	}
}
