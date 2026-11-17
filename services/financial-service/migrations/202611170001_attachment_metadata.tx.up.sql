-- Anexos passam a ter o arquivo guardado num bucket S3-compatível. A linha
-- guarda a chave do objeto; a URL entregue ao frontend é assinada na hora
-- (expira), por isso a coluna url, sempre vazia até aqui, sai.
-- Linhas antigas (só metadados, sem arquivo) ficam com object_key NULL.
ALTER TABLE attachments
    DROP COLUMN url,
    ADD COLUMN object_key TEXT,
    ADD COLUMN content_type VARCHAR(255),
    ADD COLUMN size_bytes BIGINT CHECK (size_bytes >= 0),
    ADD CONSTRAINT attachments_object_key_unique UNIQUE (object_key);
