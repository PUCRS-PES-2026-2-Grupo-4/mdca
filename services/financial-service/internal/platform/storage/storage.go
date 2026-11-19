// Package storage guarda arquivos binários (anexos) num bucket S3-compatível.
package storage

import (
	"context"
	"fmt"
	"io"
	"log"
	"mime"
	"net/url"
	"time"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
)

// DownloadURLTTL é a validade das URLs assinadas entregues ao frontend.
const DownloadURLTTL = time.Hour

// URLSigner gera links temporários de download. O frontend abre o link direto
// no navegador, que não manda o Bearer da API: a assinatura é a autorização.
type URLSigner interface {
	DownloadURL(ctx context.Context, key, fileName string) (string, error)
}

// ObjectStore é o mínimo que o serviço precisa de um armazenamento de objetos.
type ObjectStore interface {
	URLSigner
	Put(ctx context.Context, key string, r io.Reader, size int64, contentType string) error
	Delete(ctx context.Context, key string) error
}

type Config struct {
	// Endpoint é o host:porta que o serviço usa para falar com o storage.
	Endpoint string
	// PublicEndpoint é o host:porta que o navegador alcança, usado só para
	// assinar URLs. Vazio = Endpoint.
	PublicEndpoint string
	AccessKey      string
	SecretKey      string
	Bucket         string
	Region         string
	UseSSL         bool
}

// S3 implementa ObjectStore sobre qualquer servidor compatível com S3
// (RustFS/MinIO em desenvolvimento, AWS S3 ou R2 em produção).
type S3 struct {
	client *minio.Client
	signer *minio.Client
	bucket string
}

func NewS3(cfg Config) (*S3, error) {
	if cfg.Region == "" {
		// Com região fixa o minio-go assina URLs localmente, sem consultar o servidor.
		cfg.Region = "us-east-1"
	}
	client, err := newClient(cfg, cfg.Endpoint)
	if err != nil {
		return nil, err
	}
	signer := client
	if cfg.PublicEndpoint != "" && cfg.PublicEndpoint != cfg.Endpoint {
		if signer, err = newClient(cfg, cfg.PublicEndpoint); err != nil {
			return nil, err
		}
	}
	return &S3{client: client, signer: signer, bucket: cfg.Bucket}, nil
}

func newClient(cfg Config, endpoint string) (*minio.Client, error) {
	client, err := minio.New(endpoint, &minio.Options{
		Creds:  credentials.NewStaticV4(cfg.AccessKey, cfg.SecretKey, ""),
		Secure: cfg.UseSSL,
		Region: cfg.Region,
	})
	if err != nil {
		return nil, fmt.Errorf("create S3 client for %s: %w", endpoint, err)
	}
	return client, nil
}

// EnsureBucket cria o bucket se ele não existir. Tenta algumas vezes porque,
// no docker compose, o servidor de objetos pode subir depois do serviço.
func (s *S3) EnsureBucket(ctx context.Context) error {
	var err error
	for attempt := 1; attempt <= 10; attempt++ {
		if err = s.ensureBucket(ctx); err == nil {
			return nil
		}
		log.Printf("storage: bucket %q indisponível (tentativa %d): %v", s.bucket, attempt, err)
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(2 * time.Second):
		}
	}
	return err
}

func (s *S3) ensureBucket(ctx context.Context) error {
	exists, err := s.client.BucketExists(ctx, s.bucket)
	if err != nil {
		return err
	}
	if exists {
		return nil
	}
	return s.client.MakeBucket(ctx, s.bucket, minio.MakeBucketOptions{})
}

func (s *S3) Put(ctx context.Context, key string, r io.Reader, size int64, contentType string) error {
	_, err := s.client.PutObject(ctx, s.bucket, key, r, size, minio.PutObjectOptions{ContentType: contentType})
	if err != nil {
		return fmt.Errorf("put object %q: %w", key, err)
	}
	return nil
}

func (s *S3) Delete(ctx context.Context, key string) error {
	if err := s.client.RemoveObject(ctx, s.bucket, key, minio.RemoveObjectOptions{}); err != nil {
		return fmt.Errorf("remove object %q: %w", key, err)
	}
	return nil
}

// DownloadURL assina um GET com o nome original do arquivo no download.
func (s *S3) DownloadURL(ctx context.Context, key, fileName string) (string, error) {
	params := url.Values{}
	params.Set("response-content-disposition", mime.FormatMediaType("inline", map[string]string{"filename": fileName}))
	u, err := s.signer.PresignedGetObject(ctx, s.bucket, key, DownloadURLTTL, params)
	if err != nil {
		return "", fmt.Errorf("presign object %q: %w", key, err)
	}
	return u.String(), nil
}
