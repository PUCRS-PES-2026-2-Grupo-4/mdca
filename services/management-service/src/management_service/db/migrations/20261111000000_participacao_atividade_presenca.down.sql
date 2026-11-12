ALTER TABLE participacao_pessoa_atividade
    ALTER COLUMN presenca DROP NOT NULL,
    ALTER COLUMN presenca DROP DEFAULT;
