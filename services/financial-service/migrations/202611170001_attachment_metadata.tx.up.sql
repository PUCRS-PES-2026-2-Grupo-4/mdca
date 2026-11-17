-- Anexos passam a ser objetos num bucket S3-compatível. A linha guarda a chave
-- do objeto (não uma URL, que expiraria ou dependeria do host) e os metadados
-- necessários para servir o download.
ALTER TABLE attachments RENAME COLUMN url TO object_key;

ALTER TABLE attachments
    ADD COLUMN file_name VARCHAR(255) NOT NULL DEFAULT '',
    ADD COLUMN content_type VARCHAR(255) NOT NULL DEFAULT 'application/octet-stream',
    ADD COLUMN size_bytes BIGINT NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
    ADD CONSTRAINT attachments_object_key_unique UNIQUE (object_key);

ALTER TABLE attachments
    ALTER COLUMN file_name DROP DEFAULT,
    ALTER COLUMN content_type DROP DEFAULT,
    ALTER COLUMN size_bytes DROP DEFAULT;
