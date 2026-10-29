-- =========================================================
-- Reverter tipo do funcionário
-- =========================================================

ALTER TABLE funcionario DROP CONSTRAINT IF EXISTS funcionario_tipo_check;
ALTER TABLE funcionario DROP COLUMN IF EXISTS tipo;

-- =========================================================
-- Recriar tabela de doenças crônicas (sem dados)
-- =========================================================

CREATE TABLE IF NOT EXISTS educando_doenca_cronica (
    id SERIAL PRIMARY KEY,
    educando_cpf VARCHAR(14),
    nome_doenca VARCHAR(100),
    medicamento_continuo VARCHAR(255),
    observacoes TEXT,
    FOREIGN KEY (educando_cpf) REFERENCES educando(cpf)
);

-- =========================================================
-- Reverter campos do educando
-- =========================================================

ALTER TABLE educando DROP CONSTRAINT IF EXISTS educando_status_check;
ALTER TABLE educando
    DROP COLUMN IF EXISTS observacoes,
    DROP COLUMN IF EXISTS data_ingresso,
    DROP COLUMN IF EXISTS status;
