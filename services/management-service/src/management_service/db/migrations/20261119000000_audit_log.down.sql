-- Only this service's triggers: audit_log and audit_log_capture_v1() are shared
-- with the financial-service and keep the history.
DROP TRIGGER IF EXISTS audit_pessoa ON pessoa;
DROP TRIGGER IF EXISTS audit_funcionario ON funcionario;
DROP TRIGGER IF EXISTS audit_educando ON educando;
DROP TRIGGER IF EXISTS audit_responsavel ON responsavel;
DROP TRIGGER IF EXISTS audit_financiador ON financiador;
DROP TRIGGER IF EXISTS audit_projeto ON projeto;
DROP TRIGGER IF EXISTS audit_atividade ON atividade;
DROP TRIGGER IF EXISTS audit_participacao_pessoa_projeto ON participacao_pessoa_projeto;
DROP TRIGGER IF EXISTS audit_participacao_pessoa_atividade ON participacao_pessoa_atividade;
DROP TRIGGER IF EXISTS audit_responsabilidade ON responsabilidade;
