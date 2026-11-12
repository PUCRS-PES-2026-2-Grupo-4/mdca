-- =========================================================
-- Presença em atividade: não existe mais "não registrada".
-- Participante novo começa ausente.
-- =========================================================

UPDATE participacao_pessoa_atividade SET presenca = FALSE WHERE presenca IS NULL;

ALTER TABLE participacao_pessoa_atividade
    ALTER COLUMN presenca SET DEFAULT FALSE,
    ALTER COLUMN presenca SET NOT NULL;
