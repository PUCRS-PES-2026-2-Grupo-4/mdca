-- Anexos passam a ter o arquivo guardado num bucket S3-compatível. A linha
-- guarda a chave do objeto; a URL entregue ao frontend é assinada na hora
-- (expira). Linhas sem arquivo (object_key NULL) continuam usando a coluna url.
ALTER TABLE attachments
    ADD COLUMN object_key TEXT,
    ADD COLUMN content_type VARCHAR(255),
    ADD COLUMN size_bytes BIGINT CHECK (size_bytes >= 0),
    ADD CONSTRAINT attachments_object_key_unique UNIQUE (object_key);
