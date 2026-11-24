-- Management-only audit capture. The shared table and audit_log_capture_v1()
-- remain unchanged, including the financial-service's trigger binding.
-- Argument layout matches v1: (domain, entity_type, key columns).
-- app.entity_type + app.entity_id identify the only row allowed to consume
-- app.action, app.reason and app.description. Missing identity means plain CRUD.
CREATE OR REPLACE FUNCTION management_audit_capture_v2() RETURNS trigger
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
    v_description TEXT;
    v_person_name TEXT;
    v_related_name TEXT;
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        v_before := to_jsonb(OLD);
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        v_after := to_jsonb(NEW);
    END IF;
    IF TG_OP = 'UPDATE' AND (v_before - 'updated_at') = (v_after - 'updated_at') THEN
        RETURN NULL;
    END IF;

    v_row := COALESCE(v_after, v_before);
    SELECT string_agg(v_row ->> btrim(k.col), ':' ORDER BY k.ord)
      INTO v_id
      FROM unnest(string_to_array(COALESCE(NULLIF(TG_ARGV[2], ''), 'id'), ','))
           WITH ORDINALITY AS k(col, ord);

    -- Equal numeric IDs/CPFs on distinct tables do not share action or reason.
    -- Dependent writes (including FK cascades) keep their own CRUD action.
    v_owns := COALESCE(
        NULLIF(current_setting('app.entity_type', true), '') = TG_ARGV[1]
        AND NULLIF(current_setting('app.entity_id', true), '') = v_id,
        false
    );
    IF v_owns THEN
        v_action := NULLIF(btrim(current_setting('app.action', true)), '');
        v_reason := NULLIF(btrim(current_setting('app.reason', true)), '');
        v_description := NULLIF(btrim(current_setting('app.description', true)), '');
    END IF;
    v_action := COALESCE(v_action, CASE TG_OP
        WHEN 'INSERT' THEN 'criado'
        WHEN 'UPDATE' THEN 'editado'
        ELSE 'excluido'
    END);
    v_actor := NULLIF(current_setting('app.actor_id', true), '');

    -- Persist the label now, so deleting or renaming referenced entities later
    -- cannot change how this historical event is identified.
    IF v_description IS NULL THEN
        CASE TG_ARGV[1]
            WHEN 'pessoa', 'responsavel', 'financiador', 'projeto' THEN
                v_description := NULLIF(btrim(v_row ->> 'nome'), '');
            WHEN 'atividade' THEN
                v_description := NULLIF(btrim(v_row ->> 'titulo'), '');
            WHEN 'educando', 'funcionario' THEN
                SELECT NULLIF(btrim(p.nome), '') INTO v_description
                  FROM pessoa AS p
                 WHERE p.cpf = v_row ->> 'cpf';
            WHEN 'participacao_pessoa_projeto' THEN
                SELECT NULLIF(btrim(p.nome), '') INTO v_person_name
                  FROM pessoa AS p
                 WHERE p.cpf = v_row ->> 'pessoa_cpf';
                SELECT NULLIF(btrim(pr.nome), '') INTO v_related_name
                  FROM projeto AS pr
                 WHERE pr.id = (v_row ->> 'projeto_id')::integer;
                IF v_person_name IS NOT NULL OR v_related_name IS NOT NULL THEN
                    v_description :=
                        COALESCE(v_person_name, 'pessoa #' || (v_row ->> 'pessoa_cpf'))
                        || ' — ' ||
                        COALESCE(v_related_name, 'projeto #' || (v_row ->> 'projeto_id'));
                END IF;
            WHEN 'participacao_pessoa_atividade' THEN
                SELECT NULLIF(btrim(p.nome), '') INTO v_person_name
                  FROM pessoa AS p
                 WHERE p.cpf = v_row ->> 'pessoa_cpf';
                SELECT NULLIF(btrim(a.titulo), '') INTO v_related_name
                  FROM atividade AS a
                 WHERE a.id = (v_row ->> 'atividade_id')::integer;
                IF v_person_name IS NOT NULL OR v_related_name IS NOT NULL THEN
                    v_description :=
                        COALESCE(v_person_name, 'pessoa #' || (v_row ->> 'pessoa_cpf'))
                        || ' — ' ||
                        COALESCE(v_related_name, 'atividade #' || (v_row ->> 'atividade_id'));
                END IF;
            WHEN 'responsabilidade' THEN
                SELECT NULLIF(btrim(p.nome), '') INTO v_person_name
                  FROM pessoa AS p
                 WHERE p.cpf = v_row ->> 'educando_cpf';
                SELECT NULLIF(btrim(r.nome), '') INTO v_related_name
                  FROM responsavel AS r
                 WHERE r.cpf = v_row ->> 'responsavel_cpf';
                IF v_person_name IS NOT NULL OR v_related_name IS NOT NULL THEN
                    v_description :=
                        COALESCE(v_person_name, 'educando #' || (v_row ->> 'educando_cpf'))
                        || ' — ' ||
                        COALESCE(v_related_name, 'responsavel #' || (v_row ->> 'responsavel_cpf'));
                    IF NULLIF(btrim(v_row ->> 'vinculo'), '') IS NOT NULL THEN
                        v_description := v_description || ' (' || btrim(v_row ->> 'vinculo') || ')';
                    END IF;
                END IF;
            ELSE
                v_description := NULL;
        END CASE;
    END IF;
    -- Reference rows can already be gone during a cascading deletion. A key
    -- still identifies the event even when neither endpoint has a readable name.
    v_description := COALESCE(
        NULLIF(btrim(v_description), ''),
        TG_ARGV[1] || ' #' || COALESCE(NULLIF(v_id, ''), 'sem identificador')
    );

    INSERT INTO audit_log (
        domain, entity_type, entity_id, action,
        actor_id, actor_name, actor_email,
        description, reason, before, after, created_at
    ) VALUES (
        'gestao', TG_ARGV[1], v_id, v_action,
        v_actor::BIGINT,
        NULLIF(current_setting('app.actor_name', true), ''),
        NULLIF(current_setting('app.actor_email', true), ''),
        v_description, v_reason, v_before, v_after,
        clock_timestamp()
    );
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS audit_pessoa ON pessoa;
CREATE TRIGGER audit_pessoa
    AFTER INSERT OR UPDATE OR DELETE ON pessoa
    FOR EACH ROW EXECUTE FUNCTION management_audit_capture_v2('gestao', 'pessoa', 'cpf');

DROP TRIGGER IF EXISTS audit_funcionario ON funcionario;
CREATE TRIGGER audit_funcionario
    AFTER INSERT OR UPDATE OR DELETE ON funcionario
    FOR EACH ROW EXECUTE FUNCTION management_audit_capture_v2('gestao', 'funcionario', 'cpf');

DROP TRIGGER IF EXISTS audit_educando ON educando;
CREATE TRIGGER audit_educando
    AFTER INSERT OR UPDATE OR DELETE ON educando
    FOR EACH ROW EXECUTE FUNCTION management_audit_capture_v2('gestao', 'educando', 'cpf');

DROP TRIGGER IF EXISTS audit_responsavel ON responsavel;
CREATE TRIGGER audit_responsavel
    AFTER INSERT OR UPDATE OR DELETE ON responsavel
    FOR EACH ROW EXECUTE FUNCTION management_audit_capture_v2('gestao', 'responsavel', 'cpf');

DROP TRIGGER IF EXISTS audit_financiador ON financiador;
CREATE TRIGGER audit_financiador
    AFTER INSERT OR UPDATE OR DELETE ON financiador
    FOR EACH ROW EXECUTE FUNCTION management_audit_capture_v2('gestao', 'financiador', 'cnpj');

DROP TRIGGER IF EXISTS audit_projeto ON projeto;
CREATE TRIGGER audit_projeto
    AFTER INSERT OR UPDATE OR DELETE ON projeto
    FOR EACH ROW EXECUTE FUNCTION management_audit_capture_v2('gestao', 'projeto', 'id');

DROP TRIGGER IF EXISTS audit_atividade ON atividade;
CREATE TRIGGER audit_atividade
    AFTER INSERT OR UPDATE OR DELETE ON atividade
    FOR EACH ROW EXECUTE FUNCTION management_audit_capture_v2('gestao', 'atividade', 'id');

DROP TRIGGER IF EXISTS audit_participacao_pessoa_projeto ON participacao_pessoa_projeto;
CREATE TRIGGER audit_participacao_pessoa_projeto
    AFTER INSERT OR UPDATE OR DELETE ON participacao_pessoa_projeto
    FOR EACH ROW EXECUTE FUNCTION management_audit_capture_v2('gestao', 'participacao_pessoa_projeto', 'pessoa_cpf,projeto_id');

DROP TRIGGER IF EXISTS audit_participacao_pessoa_atividade ON participacao_pessoa_atividade;
CREATE TRIGGER audit_participacao_pessoa_atividade
    AFTER INSERT OR UPDATE OR DELETE ON participacao_pessoa_atividade
    FOR EACH ROW EXECUTE FUNCTION management_audit_capture_v2('gestao', 'participacao_pessoa_atividade', 'pessoa_cpf,atividade_id');

DROP TRIGGER IF EXISTS audit_responsabilidade ON responsabilidade;
CREATE TRIGGER audit_responsabilidade
    AFTER INSERT OR UPDATE OR DELETE ON responsabilidade
    FOR EACH ROW EXECUTE FUNCTION management_audit_capture_v2('gestao', 'responsabilidade', 'educando_cpf,responsavel_cpf');
