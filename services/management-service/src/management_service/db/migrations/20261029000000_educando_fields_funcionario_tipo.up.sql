-- =========================================================
-- Educando: status, data de ingresso e observações
-- =========================================================

ALTER TABLE educando
    ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'ativo',
    ADD COLUMN IF NOT EXISTS data_ingresso DATE,
    ADD COLUMN IF NOT EXISTS observacoes TEXT;

DO $$ BEGIN
    ALTER TABLE educando ADD CONSTRAINT educando_status_check
        CHECK (status IN ('ativo', 'inativo'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- O campo observacoes do educando substitui a tabela de doenças crônicas.
DROP TABLE IF EXISTS educando_doenca_cronica;

-- =========================================================
-- Funcionário: tipo de vínculo
-- =========================================================

ALTER TABLE funcionario ADD COLUMN IF NOT EXISTS tipo VARCHAR(20);

DO $$ BEGIN
    ALTER TABLE funcionario ADD CONSTRAINT funcionario_tipo_check
        CHECK (tipo IN ('clt', 'pj', 'voluntario'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
