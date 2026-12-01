package mail

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
)

// Cipher encrypts the stored SMTP password with AES-256-GCM.
type Cipher struct {
	aead cipher.AEAD
}

// NewCipher derives the key from SMTP_ENCRYPTION_KEY, or from JWT_SECRET when
// that is empty. Changing the key makes the stored password unreadable: the
// admin then has to save it again.
func NewCipher(encryptionKey, jwtSecret string) (*Cipher, error) {
	var key [32]byte
	if encryptionKey != "" {
		key = sha256.Sum256([]byte(encryptionKey))
	} else {
		key = sha256.Sum256([]byte("smtp:" + jwtSecret))
	}
	block, err := aes.NewCipher(key[:])
	if err != nil {
		return nil, err
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	return &Cipher{aead: aead}, nil
}

// Encrypt returns base64(nonce || ciphertext). An empty input stays empty.
func (c *Cipher) Encrypt(plain string) (string, error) {
	if plain == "" {
		return "", nil
	}
	nonce := make([]byte, c.aead.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	sealed := c.aead.Seal(nonce, nonce, []byte(plain), []byte("smtp_settings.password"))
	return base64.StdEncoding.EncodeToString(sealed), nil
}

func (c *Cipher) Decrypt(encoded string) (string, error) {
	if encoded == "" {
		return "", nil
	}
	raw, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return "", errors.New("mail: malformed encrypted password")
	}
	n := c.aead.NonceSize()
	if len(raw) < n {
		return "", errors.New("mail: malformed encrypted password")
	}
	plain, err := c.aead.Open(nil, raw[:n], raw[n:], []byte("smtp_settings.password"))
	if err != nil {
		return "", errors.New("mail: cannot decrypt the SMTP password (encryption key changed?)")
	}
	return string(plain), nil
}
