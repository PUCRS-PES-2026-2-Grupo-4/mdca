-- =========================================================
-- Projeto: total de participantes passa a ser calculado na leitura
-- =========================================================

ALTER TABLE projeto DROP COLUMN IF EXISTS total_participantes;

-- =========================================================
-- Atividade: excluir o projeto não exclui as atividades; elas ficam avulsas
-- =========================================================

ALTER TABLE atividade DROP CONSTRAINT IF EXISTS atividade_projeto_id_fkey;
ALTER TABLE atividade
    ADD CONSTRAINT atividade_projeto_id_fkey
    FOREIGN KEY (projeto_id) REFERENCES projeto(id) ON DELETE SET NULL;
