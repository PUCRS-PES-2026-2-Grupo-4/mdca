// Package management is the financial-service's HTTP client for the
// management-service (projects live there; docs/api/financeiro-rotas.md §1).
package management

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"sync"
	"time"
)

// ErrUnavailable is returned when the management-service cannot be reached
// or answers with an unexpected status.
var ErrUnavailable = errors.New("management-service indisponível")

// ErrProjectNotFound is returned when the management-service does not know
// the requested project.
var ErrProjectNotFound = errors.New("projeto não encontrado no management-service")

// Project is the lookup shape used across the financial-service: {id, name}.
type Project struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
}

// Client talks to the management-service project endpoints.
type Client interface {
	// ListProjects returns every project, in the management-service order.
	ListProjects(ctx context.Context) ([]Project, error)
	// GetProject returns one project or ErrProjectNotFound.
	GetProject(ctx context.Context, id int64) (Project, error)
}

type httpClient struct {
	baseURL string
	client  *http.Client
}

// NewClient builds a Client for baseURL (e.g. http://management-service:8081).
func NewClient(baseURL string) Client {
	return &httpClient{
		baseURL: baseURL,
		client:  &http.Client{Timeout: 5 * time.Second},
	}
}

type projectDTO struct {
	ID   int64  `json:"id"`
	Nome string `json:"nome"`
}

func (c *httpClient) ListProjects(ctx context.Context) ([]Project, error) {
	body, status, err := c.get(ctx, "/projetos/")
	if err != nil {
		return nil, err
	}
	if status == http.StatusNotFound {
		return nil, ErrProjectNotFound
	}
	if status != http.StatusOK {
		return nil, fmt.Errorf("%w: status %d", ErrUnavailable, status)
	}
	var dtos []projectDTO
	if err := json.Unmarshal(body, &dtos); err != nil {
		return nil, fmt.Errorf("%w: resposta inválida", ErrUnavailable)
	}
	projects := make([]Project, 0, len(dtos))
	for _, dto := range dtos {
		projects = append(projects, Project{ID: dto.ID, Name: dto.Nome})
	}
	return projects, nil
}

func (c *httpClient) GetProject(ctx context.Context, id int64) (Project, error) {
	body, status, err := c.get(ctx, "/projetos/"+strconv.FormatInt(id, 10))
	if err != nil {
		return Project{}, err
	}
	if status == http.StatusNotFound {
		return Project{}, ErrProjectNotFound
	}
	if status != http.StatusOK {
		return Project{}, fmt.Errorf("%w: status %d", ErrUnavailable, status)
	}
	var dto projectDTO
	if err := json.Unmarshal(body, &dto); err != nil {
		return Project{}, fmt.Errorf("%w: resposta inválida", ErrUnavailable)
	}
	return Project{ID: dto.ID, Name: dto.Nome}, nil
}

func (c *httpClient) get(ctx context.Context, path string) ([]byte, int, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, c.baseURL+path, nil)
	if err != nil {
		return nil, 0, fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	response, err := c.client.Do(request)
	if err != nil {
		return nil, 0, fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	defer response.Body.Close()
	body, err := io.ReadAll(io.LimitReader(response.Body, 1<<20))
	if err != nil {
		return nil, 0, fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	return body, response.StatusCode, nil
}

// Resolver caches the project list briefly so every response can decorate
// rows with projectName without hammering the management-service.
//
// Failure behaviour (decision in docs/plans/financeiro-api.md): Names never
// fails — it falls back to the last successful snapshot and finally to an
// empty map (projectName renders as ""). List serves only a fresh (within TTL)
// snapshot, never a stale one, and otherwise reports the client error so
// GET /projects can answer 502.
type Resolver struct {
	client Client
	ttl    time.Duration

	mu        sync.Mutex
	cached    []Project
	fetchedAt time.Time
}

// NewResolver creates a Resolver with a 30s cache TTL.
func NewResolver(client Client) *Resolver {
	return &Resolver{client: client, ttl: 30 * time.Second}
}

// Names returns an id→name map. Never returns nil on error: stale or empty
// data is preferred over failing the surrounding financial read.
func (r *Resolver) Names(ctx context.Context) map[int64]string {
	projects, _ := r.snapshot(ctx)
	names := make(map[int64]string, len(projects))
	for _, project := range projects {
		names[project.ID] = project.Name
	}
	return names
}

// Exists reports whether the management-service knows the project. When the
// service is unavailable it returns true so writes are not blocked by an
// outage (the name simply renders empty); ErrUnavailable is returned alongside
// for logging.
func (r *Resolver) Exists(ctx context.Context, id int64) (bool, error) {
	projects, err := r.snapshot(ctx)
	if err != nil {
		return true, err
	}
	for _, project := range projects {
		if project.ID == id {
			return true, nil
		}
	}
	return false, nil
}

// List returns the project list for GET /projects, served from the fresh
// cache when possible. It never falls back to stale data — an outage must
// surface as 502 there (decision in docs/plans/financeiro-api.md).
func (r *Resolver) List(ctx context.Context) ([]Project, error) {
	r.mu.Lock()
	cached, fetchedAt := r.cached, r.fetchedAt
	r.mu.Unlock()
	if fetchedAt.Add(r.ttl).After(time.Now()) && cached != nil {
		return cached, nil
	}
	projects, err := r.client.ListProjects(ctx)
	if err != nil {
		return nil, err
	}
	r.store(projects)
	return projects, nil
}

// ResolveName returns the project name or "" when unknown/unavailable.
func (r *Resolver) ResolveName(ctx context.Context, id int64) string {
	names := r.Names(ctx)
	return names[id]
}

func (r *Resolver) snapshot(ctx context.Context) ([]Project, error) {
	r.mu.Lock()
	cached, fetchedAt := r.cached, r.fetchedAt
	r.mu.Unlock()

	if fetchedAt.Add(r.ttl).After(time.Now()) && cached != nil {
		return cached, nil
	}
	projects, err := r.client.ListProjects(ctx)
	if err != nil {
		if cached != nil {
			return cached, err
		}
		return nil, err
	}
	r.store(projects)
	return projects, nil
}

func (r *Resolver) store(projects []Project) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.cached = projects
	r.fetchedAt = time.Now()
}
