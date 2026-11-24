-- Shared audit log (financeiro + gestão live in the same database).
--
-- The table and the capture function are created by BOTH the
-- financial-service and the management-service migrations, with identical,
-- idempotent SQL: whichever migrator runs first creates them. Everything
-- above the "-- Triggers" line must stay byte-for-byte equal in
-- services/financial-service/migrations/202611190001_audit_log.tx.up.sql and
-- services/management-service/src/management_service/db/migrations/20261119000000_audit_log.up.sql
-- (tests/test_audit_migration.py checks it).
-- The function name is versioned: to change its body, add
-- audit_log_capture_v2() in a new migration instead of editing v1, so the two
-- copies can never disagree.
--
-- The application describes the change with transaction-local settings
-- (set_config(..., true) / SET LOCAL) in the same transaction as the write:
--   app.actor_id, app.actor_name, app.actor_email  who did it
--   app.action                                     criado, editado, cancelado, ...
--   app.reason                                     cancel/delete reason
--   app.description                                label override
--   app.entity_id                                  the row the action/reason are about
-- Without them the row is still recorded: actor NULL, action from TG_OP.

-- Both migrators may run at the same time on a fresh database.
SELECT pg_advisory_xact_lock(727274);

CREATE TABLE IF NOT EXISTS audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
    domain TEXT NOT NULL CHECK (domain IN ('financeiro', 'gestao')),
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    action TEXT NOT NULL,
    actor_id BIGINT,
    actor_name TEXT,
    actor_email TEXT,
    description TEXT,
    reason TEXT,
    before JSONB,
    after JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_log_domain_created_idx ON audit_log (domain, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_entity_idx ON audit_log (domain, entity_type, entity_id, seq DESC);

-- Trigger arguments: (domain, entity_type [, key columns, comma-separated; default 'id']).
CREATE OR REPLACE FUNCTION audit_log_capture_v1() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_before JSONB;
    v_after JSONB;
    v_row JSONB;
    v_id TEXT;
    v_owns BOOLEAN;
    v_action TEXT;
    v_reason TEXT;
    v_actor TEXT;
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        v_before := to_jsonb(OLD);
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        v_after := to_jsonb(NEW);
    END IF;
    -- A write that only bumps updated_at changes nothing worth auditing.
    IF TG_OP = 'UPDATE' AND (v_before - 'updated_at') = (v_after - 'updated_at') THEN
        RETURN NULL;
    END IF;

    v_row := COALESCE(v_after, v_before);
    SELECT string_agg(v_row ->> btrim(k.col), ':' ORDER BY k.ord)
      INTO v_id
      FROM unnest(string_to_array(COALESCE(NULLIF(TG_ARGV[2], ''), 'id'), ','))
           WITH ORDINALITY AS k(col, ord);

    -- The app's action/reason belong to the row it named; other rows touched
    -- by the same transaction (FK SET NULL, a row created as a side effect)
    -- get the plain TG_OP action. No entity named = applies to every row.
    v_owns := NULLIF(current_setting('app.entity_id', true), '') IS NULL
              OR current_setting('app.entity_id', true) = v_id;
    IF v_owns THEN
        v_action := NULLIF(current_setting('app.action', true), '');
        v_reason := NULLIF(current_setting('app.reason', true), '');
    END IF;
    v_action := COALESCE(v_action, CASE TG_OP
        WHEN 'INSERT' THEN 'criado'
        WHEN 'UPDATE' THEN 'editado'
        ELSE 'excluido'
    END);
    v_actor := NULLIF(current_setting('app.actor_id', true), '');

    INSERT INTO audit_log (
        domain, entity_type, entity_id, action,
        actor_id, actor_name, actor_email,
        description, reason, before, after, created_at
    ) VALUES (
        TG_ARGV[0], TG_ARGV[1], v_id, v_action,
        v_actor::BIGINT,
        NULLIF(current_setting('app.actor_name', true), ''),
        NULLIF(current_setting('app.actor_email', true), ''),
        COALESCE(
            CASE WHEN v_owns THEN NULLIF(current_setting('app.description', true), '') END,
            v_row ->> 'description', v_row ->> 'nome', v_row ->> 'name'
        ),
        v_reason, v_before, v_after,
        -- clock_timestamp, not now(): rows written by one transaction keep their order.
        clock_timestamp()
    );
    RETURN NULL;
END;
$$;

-- Triggers

-- Gestão: every entity table. Composite keys are joined with ":".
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
