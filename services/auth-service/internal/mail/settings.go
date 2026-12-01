package mail

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/apperr"
	"github.com/uptrace/bun"
)

// StoredSettings is the single row of smtp_settings (id is always 1).
type StoredSettings struct {
	bun.BaseModel `bun:"table:smtp_settings,alias:ss"`

	ID                int16     `bun:"id,pk"`
	Host              string    `bun:"host,notnull"`
	Port              int       `bun:"port,notnull"`
	Security          string    `bun:"security,notnull"`
	Username          string    `bun:"username,notnull"`
	PasswordEncrypted string    `bun:"password_encrypted"`
	FromEmail         string    `bun:"from_email,notnull"`
	FromName          string    `bun:"from_name,notnull"`
	UpdatedBy         *int64    `bun:"updated_by"`
	UpdatedAt         time.Time `bun:"updated_at,notnull"`
}

// SettingsStore persists the SMTP settings row.
type SettingsStore interface {
	// Get returns nil, nil when the settings were never saved.
	Get(ctx context.Context) (*StoredSettings, error)
	Save(ctx context.Context, s *StoredSettings) error
}

type settingsRepository struct {
	db *bun.DB
}

func NewSettingsRepository(db *bun.DB) SettingsStore {
	return &settingsRepository{db: db}
}

func (r *settingsRepository) Get(ctx context.Context) (*StoredSettings, error) {
	s := new(StoredSettings)
	err := r.db.NewSelect().Model(s).Where("ss.id = 1").Scan(ctx)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return s, nil
}

func (r *settingsRepository) Save(ctx context.Context, s *StoredSettings) error {
	s.ID = 1
	_, err := r.db.NewInsert().
		Model(s).
		On("CONFLICT (id) DO UPDATE").
		Set("host = EXCLUDED.host").
		Set("port = EXCLUDED.port").
		Set("security = EXCLUDED.security").
		Set("username = EXCLUDED.username").
		Set("password_encrypted = EXCLUDED.password_encrypted").
		Set("from_email = EXCLUDED.from_email").
		Set("from_name = EXCLUDED.from_name").
		Set("updated_by = EXCLUDED.updated_by").
		Set("updated_at = EXCLUDED.updated_at").
		Exec(ctx)
	return err
}

// SettingsView is the API representation. The password is never returned.
type SettingsView struct {
	Configured  bool       `json:"configured" example:"true"`
	Host        string     `json:"host" example:"smtp.gmail.com"`
	Port        int        `json:"port" example:"587"`
	Security    string     `json:"security" enums:"starttls,tls,none" example:"starttls"`
	Username    string     `json:"username" example:"no-reply@example.com"`
	FromEmail   string     `json:"from_email" example:"no-reply@example.com"`
	FromName    string     `json:"from_name" example:"MDCA"`
	PasswordSet bool       `json:"password_set" example:"true"`
	UpdatedAt   *time.Time `json:"updated_at" example:"2026-11-26T10:30:00Z"`
}

// UpdateSettingsRequest is the PUT body. An empty password keeps the stored one.
type UpdateSettingsRequest struct {
	Host      string `json:"host" example:"smtp.gmail.com"`
	Port      int    `json:"port" example:"587"`
	Security  string `json:"security" enums:"starttls,tls,none" example:"starttls"`
	Username  string `json:"username" example:"no-reply@example.com"`
	Password  string `json:"password" example:"app-password"`
	FromEmail string `json:"from_email" example:"no-reply@example.com"`
	FromName  string `json:"from_name" example:"MDCA"`
}

// SettingsService reads, validates and stores the SMTP settings.
type SettingsService struct {
	store  SettingsStore
	cipher *Cipher
	sender Sender
	now    func() time.Time
}

func NewSettingsService(store SettingsStore, cipher *Cipher, sender Sender) *SettingsService {
	return &SettingsService{store: store, cipher: cipher, sender: sender, now: time.Now}
}

func (s *SettingsService) View(ctx context.Context) (SettingsView, error) {
	stored, err := s.store.Get(ctx)
	if err != nil {
		return SettingsView{}, err
	}
	return toView(stored), nil
}

func toView(stored *StoredSettings) SettingsView {
	if stored == nil {
		return SettingsView{Security: SecurityStartTLS}
	}
	updated := stored.UpdatedAt.UTC()
	return SettingsView{
		Configured:  true,
		Host:        stored.Host,
		Port:        stored.Port,
		Security:    stored.Security,
		Username:    stored.Username,
		FromEmail:   stored.FromEmail,
		FromName:    stored.FromName,
		PasswordSet: stored.PasswordEncrypted != "",
		UpdatedAt:   &updated,
	}
}

func (s *SettingsService) Update(ctx context.Context, adminID int64, req UpdateSettingsRequest) (SettingsView, error) {
	host := strings.TrimSpace(req.Host)
	security := strings.ToLower(strings.TrimSpace(req.Security))
	username := strings.TrimSpace(req.Username)
	fromEmail := strings.TrimSpace(req.FromEmail)
	fromName := strings.TrimSpace(req.FromName)

	for _, v := range []string{req.Host, req.Username, req.Password, req.FromEmail, req.FromName, req.Security} {
		if hasNewline(v) {
			return SettingsView{}, apperr.InvalidInput("Os campos não podem conter quebras de linha.")
		}
	}
	if host == "" {
		return SettingsView{}, apperr.InvalidInput("Servidor SMTP (host) é obrigatório.")
	}
	if strings.ContainsAny(host, " /\\") {
		return SettingsView{}, apperr.InvalidInput("Servidor SMTP (host) inválido.")
	}
	if req.Port < 1 || req.Port > 65535 {
		return SettingsView{}, apperr.InvalidInput("Porta deve estar entre 1 e 65535.")
	}
	if !IsValidSecurity(security) {
		return SettingsView{}, apperr.InvalidInput("Segurança inválida. Valores permitidos: %s", strings.Join(Securities, ", "))
	}
	if fromEmail == "" || !ValidAddress(fromEmail) {
		return SettingsView{}, apperr.InvalidInput("E-mail do remetente inválido.")
	}

	current, err := s.store.Get(ctx)
	if err != nil {
		return SettingsView{}, err
	}
	encrypted := ""
	if current != nil {
		encrypted = current.PasswordEncrypted
	}
	if req.Password != "" {
		encrypted, err = s.cipher.Encrypt(req.Password)
		if err != nil {
			return SettingsView{}, err
		}
	}

	stored := &StoredSettings{
		ID:                1,
		Host:              host,
		Port:              req.Port,
		Security:          security,
		Username:          username,
		PasswordEncrypted: encrypted,
		FromEmail:         fromEmail,
		FromName:          fromName,
		UpdatedBy:         &adminID,
		UpdatedAt:         s.now().UTC().Truncate(time.Microsecond), // Postgres precision
	}
	if err := s.store.Save(ctx, stored); err != nil {
		return SettingsView{}, err
	}
	return toView(stored), nil
}

// Load returns the decrypted settings; ok is false when none were saved.
func (s *SettingsService) Load(ctx context.Context) (Settings, bool, error) {
	stored, err := s.store.Get(ctx)
	if err != nil || stored == nil {
		return Settings{}, false, err
	}
	password, err := s.cipher.Decrypt(stored.PasswordEncrypted)
	if err != nil {
		return Settings{}, false, err
	}
	return Settings{
		Host:      stored.Host,
		Port:      stored.Port,
		Security:  stored.Security,
		Username:  stored.Username,
		Password:  password,
		FromEmail: stored.FromEmail,
		FromName:  stored.FromName,
	}, true, nil
}

// SendTest sends a test e-mail to the given address with the stored settings.
func (s *SettingsService) SendTest(ctx context.Context, to string) error {
	settings, ok, err := s.Load(ctx)
	if err != nil {
		return err
	}
	if !ok {
		return apperr.InvalidInput("Configure o servidor SMTP antes de enviar um e-mail de teste.")
	}
	msg := Message{
		To:      to,
		Subject: "E-mail de teste do MDCA",
		Text: "Olá!\n\n" +
			"Este é um e-mail de teste enviado pelas configurações de SMTP do MDCA.\n" +
			"Se você recebeu esta mensagem, o envio de e-mails está funcionando.\n",
	}
	if err := s.sender.Send(ctx, settings, msg); err != nil {
		return apperr.BadGateway("Falha ao enviar e-mail: %v", err)
	}
	return nil
}

// Mailer sends messages with the stored settings and the configured driver.
type Mailer struct {
	settings        *SettingsService
	sender          Sender
	requireSettings bool
}

// NewMailer builds the application mailer. With requireSettings false (the
// log driver) messages are sent even when no SMTP settings were saved.
func NewMailer(settings *SettingsService, sender Sender, requireSettings bool) *Mailer {
	return &Mailer{settings: settings, sender: sender, requireSettings: requireSettings}
}

func (m *Mailer) Send(ctx context.Context, msg Message) error {
	settings, ok, err := m.settings.Load(ctx)
	if err != nil && m.requireSettings {
		return err
	}
	if !ok && m.requireSettings {
		return ErrNotConfigured
	}
	return m.sender.Send(ctx, settings, msg)
}
