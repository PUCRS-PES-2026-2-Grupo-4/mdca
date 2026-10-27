# Instructions for Coding Agents

## Conventions

- Backend services live in `services/*` (Go: gin + bun; Python: FastAPI). One shared
  Postgres; migrations are per service.
- Go: run `go build ./... && go vet ./... && go test ./...` from the service dir before
  declaring work done. Tests follow the existing fake-`Store` handler style.
- Frontend: `npm run test` from `services/frontend`.
