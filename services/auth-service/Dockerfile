FROM golang:1.26-alpine AS builder

WORKDIR /app

COPY go.mod go.sum ./

RUN go mod download

COPY . .

RUN CGO_ENABLED=0 GOOS=linux go build -o auth-service -ldflags="-s -w" ./cmd/api && \
    CGO_ENABLED=0 GOOS=linux go build -o auth-migrate -ldflags="-s -w" ./cmd/migrate

FROM alpine:latest

RUN apk --no-cache add ca-certificates

RUN adduser -D -H -h /app appuser

WORKDIR /app

COPY --from=builder /app/auth-service .
COPY --from=builder /app/auth-migrate .

RUN chown -R appuser:appuser /app

USER appuser

ENTRYPOINT ["/app/auth-service"]