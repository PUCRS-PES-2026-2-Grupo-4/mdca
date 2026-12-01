-- Single-row table with the SMTP server used to send e-mails (id is always 1).
CREATE TABLE IF NOT EXISTS smtp_settings (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    host VARCHAR(255) NOT NULL,
    port INT NOT NULL CHECK (port BETWEEN 1 AND 65535),
    security VARCHAR(16) NOT NULL CHECK (security IN ('starttls', 'tls', 'none')),
    username VARCHAR(255) NOT NULL DEFAULT '',
    -- AES-256-GCM, base64(nonce || ciphertext). Empty when no password is set.
    password_encrypted TEXT,
    from_email VARCHAR(255) NOT NULL,
    from_name VARCHAR(255) NOT NULL DEFAULT '',
    updated_by BIGINT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Password reset state per normalized (lower-case, trimmed) e-mail. Rows also
-- exist for unknown e-mails so the send throttle applies to every address.
CREATE TABLE IF NOT EXISTS password_resets (
    email VARCHAR(255) PRIMARY KEY,
    user_id BIGINT,
    code_hash TEXT,
    code_expires_at TIMESTAMPTZ,
    attempts INT NOT NULL DEFAULT 0,
    reset_token_id TEXT,
    send_count INT NOT NULL DEFAULT 0,
    last_sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
