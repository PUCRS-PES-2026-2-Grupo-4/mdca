package config

import "testing"

func TestLoadMailSettings(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://db")
	t.Setenv("JWT_SECRET", "secret")

	cases := map[string]string{"": MailDriverSMTP, "smtp": MailDriverSMTP, " LOG ": MailDriverLog}
	for env, want := range cases {
		t.Setenv("MAIL_DRIVER", env)
		cfg, err := Load()
		if err != nil {
			t.Fatalf("MAIL_DRIVER=%q: %v", env, err)
		}
		if cfg.MailDriver != want {
			t.Errorf("MAIL_DRIVER=%q: got %q, want %q", env, cfg.MailDriver, want)
		}
	}

	t.Setenv("MAIL_DRIVER", "sendgrid")
	if _, err := Load(); err == nil {
		t.Fatal("unknown MAIL_DRIVER must fail")
	}

	t.Setenv("MAIL_DRIVER", "")
	t.Setenv("SMTP_ENCRYPTION_KEY", "k")
	if cfg, err := Load(); err != nil || cfg.SMTPEncryptionKey != "k" {
		t.Fatalf("SMTP_ENCRYPTION_KEY: %+v %v", cfg, err)
	}
}
