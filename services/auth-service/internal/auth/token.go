package auth

import (
	"errors"
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const (
	tokenTypeAccess  = "access"
	tokenTypeRefresh = "refresh"
)

type tokenData struct {
	Sub  string
	Type string
}

type tokenClaims struct {
	Type string `json:"type"`
	jwt.RegisteredClaims
}

func (s *Service) createToken(sub, tokenType string, expires time.Duration) (string, error) {
	now := time.Now()
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, tokenClaims{
		Type: tokenType,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   sub,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(expires)),
		},
	})
	return token.SignedString(s.secret)
}

func (s *Service) decodeToken(raw string) (tokenData, error) {
	claims := &tokenClaims{}
	token, err := jwt.ParseWithClaims(raw, claims, func(t *jwt.Token) (any, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", t.Header["alg"])
		}
		return s.secret, nil
	})
	if err != nil {
		if errors.Is(err, jwt.ErrTokenExpired) {
			return tokenData{}, errAuthentication("Token expirado.")
		}
		return tokenData{}, errAuthentication("Token inválido")
	}
	if !token.Valid {
		return tokenData{}, errAuthentication("Token inválido")
	}
	return tokenData{Sub: claims.Subject, Type: claims.Type}, nil
}
