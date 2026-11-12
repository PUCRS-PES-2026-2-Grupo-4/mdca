ALTER TABLE atividade DROP CONSTRAINT IF EXISTS atividade_projeto_id_fkey;
ALTER TABLE atividade
    ADD CONSTRAINT atividade_projeto_id_fkey
    FOREIGN KEY (projeto_id) REFERENCES projeto(id);

ALTER TABLE projeto ADD COLUMN IF NOT EXISTS total_participantes INT NOT NULL DEFAULT 0;
