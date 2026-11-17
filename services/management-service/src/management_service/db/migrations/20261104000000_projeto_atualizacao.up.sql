-- =========================================================
-- Educando: status, data de ingresso e observações
-- =========================================================

ALTER TABLE projeto
    ADD COLUMN IF NOT EXISTS total_participantes INT NOT NULL DEFAULT 0;