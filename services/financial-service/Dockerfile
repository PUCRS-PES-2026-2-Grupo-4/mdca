FROM golang:1.26-alpine AS builder

WORKDIR /app

COPY go.mod go.sum ./

RUN go mod download

COPY . .

RUN CGO_ENABLED=0 GOOS=linux go build -o financial-service -ldflags="-s -w" ./cmd/api && \
    CGO_ENABLED=0 GOOS=linux go build -o financial-migrate -ldflags="-s -w" ./cmd/migrate

FROM alpine:latest

RUN apk --no-cache add ca-certificates tzdata

# "Today" (GET /today, overdue, default month) follows the NGO's local date.
ENV TZ=America/Sao_Paulo

RUN adduser -D -H -h /app appuser

WORKDIR /app

COPY --from=builder /app/financial-service .
COPY --from=builder /app/financial-migrate .

RUN chown -R appuser:appuser /app

USER appuser

ENTRYPOINT ["/app/financial-service"]
