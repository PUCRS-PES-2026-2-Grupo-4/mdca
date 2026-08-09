FROM golang:1.26-alpine AS builder

WORKDIR /app

COPY go.mod go.sum ./

RUN go mod download

COPY main.go ./

RUN CGO_ENABLED=0 GOOS=linux go build -o mdca -ldflags="-s -w" .

FROM alpine:latest

RUN apk --no-cache add ca-certificates

RUN adduser -D -H -h /app appuser

WORKDIR /app

COPY --from=builder /app/mdca .

RUN chown -R appuser:appuser /app

USER appuser

ENTRYPOINT ["/app/mdca"]
