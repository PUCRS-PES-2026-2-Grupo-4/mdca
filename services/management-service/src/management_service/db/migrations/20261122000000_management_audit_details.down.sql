-- Restore only management trigger bindings. Keep the shared audit table,
-- historical rows, shared v1 function and financial trigger unchanged.
DROP TRIGGER IF EXISTS audit_pessoa ON pessoa;
CREATE TRIGGER audit_pessoa
    AFTER INSERT OR UPDATE OR DELETE ON pessoa
    FOR EACH ROW EXECUTE FUNCTION audit_log_capture_v1('gestao', 'pessoa', 'cpf');

DROP TRIGGER IF EXISTS audit_funcionario ON funcionario;
CREATE TRIGGER audit_funcionario
    AFTER INSERT OR UPDATE OR DELETE ON funcionario
    FOR EACH ROW EXECUTE FUNCTION audit_log_capture_v1('gestao', 'funcionario', 'cpf');

DROP TRIGGER IF EXISTS audit_educando ON educando;
CREATE TRIGGER audit_educando
    AFTER INSERT OR UPDATE OR DELETE ON educando
    FOR EACH ROW EXECUTE FUNCTION audit_log_capture_v1('gestao', 'educando', 'cpf');

DROP TRIGGER IF EXISTS audit_responsavel ON responsavel;
CREATE TRIGGER audit_responsavel
    AFTER INSERT OR UPDATE OR DELETE ON responsavel
    FOR EACH ROW EXECUTE FUNCTION audit_log_capture_v1('gestao', 'responsavel', 'cpf');

DROP TRIGGER IF EXISTS audit_financiador ON financiador;
CREATE TRIGGER audit_financiador
    AFTER INSERT OR UPDATE OR DELETE ON financiador
    FOR EACH ROW EXECUTE FUNCTION audit_log_capture_v1('gestao', 'financiador', 'cnpj');

DROP TRIGGER IF EXISTS audit_projeto ON projeto;
CREATE TRIGGER audit_projeto
    AFTER INSERT OR UPDATE OR DELETE ON projeto
    FOR EACH ROW EXECUTE FUNCTION audit_log_capture_v1('gestao', 'projeto', 'id');

DROP TRIGGER IF EXISTS audit_atividade ON atividade;
CREATE TRIGGER audit_atividade
    AFTER INSERT OR UPDATE OR DELETE ON atividade
    FOR EACH ROW EXECUTE FUNCTION audit_log_capture_v1('gestao', 'atividade', 'id');

DROP TRIGGER IF EXISTS audit_participacao_pessoa_projeto ON participacao_pessoa_projeto;
CREATE TRIGGER audit_participacao_pessoa_projeto
    AFTER INSERT OR UPDATE OR DELETE ON participacao_pessoa_projeto
    FOR EACH ROW EXECUTE FUNCTION audit_log_capture_v1('gestao', 'participacao_pessoa_projeto', 'pessoa_cpf,projeto_id');

DROP TRIGGER IF EXISTS audit_participacao_pessoa_atividade ON participacao_pessoa_atividade;
CREATE TRIGGER audit_participacao_pessoa_atividade
    AFTER INSERT OR UPDATE OR DELETE ON participacao_pessoa_atividade
    FOR EACH ROW EXECUTE FUNCTION audit_log_capture_v1('gestao', 'participacao_pessoa_atividade', 'pessoa_cpf,atividade_id');

DROP TRIGGER IF EXISTS audit_responsabilidade ON responsabilidade;
CREATE TRIGGER audit_responsabilidade
    AFTER INSERT OR UPDATE OR DELETE ON responsabilidade
    FOR EACH ROW EXECUTE FUNCTION audit_log_capture_v1('gestao', 'responsabilidade', 'educando_cpf,responsavel_cpf');

DROP FUNCTION IF EXISTS management_audit_capture_v2();
