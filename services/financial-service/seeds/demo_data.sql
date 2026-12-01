-- Dados de exemplo do financeiro, para demonstração e testes manuais.
--
-- Uso: `make seed-financial`, depois do `make seed-management` (os lançamentos
-- usam os projetos 1 a 4 da gestão). Roda uma vez por banco: para recomeçar,
-- `make reset-database`, `make seed-management` e `make seed-financial`.
--
-- As datas são relativas ao dia em que o seed roda, e nenhum lançamento é
-- anterior ao início do seu projeto (o seed da gestão começa os projetos entre
-- 30 e 60 dias atrás). Cada projeto tem lançamentos no mês corrente, então a
-- Visão Geral e o Orçamento do mês nunca ficam vazios.
--
-- Os dados seguem o que a API grava:
-- - uma série recorrente tem os meses já pagos (com os campos de recorrência,
--   como o pagamento copia) e um único pendente no próximo vencimento;
-- - o pagamento e o cancelamento de exemplo são feitos com os mesmos UPDATEs da
--   API, para a Auditoria mostrar as ações "pago" e "cancelado";
-- - a auditoria registra o admin padrão como autor.

\set ON_ERROR_STOP on

BEGIN;

-- Recusa rodar sem os projetos da gestão ou em cima de dados que já existem.
DO $$
BEGIN
    IF (SELECT count(*) FROM projeto WHERE id BETWEEN 1 AND 4) < 4 THEN
        RAISE EXCEPTION 'Os projetos de exemplo da gestão não existem. Rode make seed-management antes.';
    END IF;
    IF EXISTS (SELECT 1 FROM transactions) OR EXISTS (SELECT 1 FROM accounts) THEN
        RAISE EXCEPTION 'O financeiro já tem dados. Para recomeçar: make reset-database, make seed-management e make seed-financial.';
    END IF;
END $$;

-- Autor dos registros de auditoria: o admin padrão, como se fosse pela tela.
SELECT set_config('app.actor_id', COALESCE((SELECT id::text FROM users ORDER BY id LIMIT 1), ''), true),
       set_config('app.actor_name', COALESCE((SELECT username FROM users ORDER BY id LIMIT 1), 'admin'), true),
       set_config('app.actor_email', COALESCE((SELECT email FROM users ORDER BY id LIMIT 1), 'admin@example.com'), true);

-- Contas: cada uma é de um projeto (1 Esporte e Cidadania, 2 Reforço Escolar,
-- 3 Tecnologia para o Futuro, 4 Arte e Cultura).
INSERT INTO accounts (project_id, name, bank, agency, number) VALUES
    (1, 'Conta Corrente — Banrisul', 'Banrisul', '0870', '06.123456.0-8'),
    (1, 'Caixa da quadra', 'Caixa interno', '0000', '0101'),
    (2, 'Conta Corrente — Banco do Brasil', 'Banco do Brasil', '3456-7', '12345-6'),
    (3, 'Conta PJ — Sicredi', 'Sicredi', '0101', '55555-0'),
    (4, 'Conta Corrente — Caixa', 'Caixa Econômica Federal', '0456', '00078901-2'),
    (4, 'Caixa do ateliê', 'Caixa interno', '0000', '0401');

INSERT INTO categories (name, kind) VALUES
    ('Repasse de financiador', 'receita'),
    ('Doações', 'receita'),
    ('Patrocínio', 'receita'),
    ('Eventos beneficentes', 'receita'),
    ('Pessoal', 'despesa'),
    ('Material pedagógico', 'despesa'),
    ('Material de arte', 'despesa'),
    ('Equipamentos', 'despesa'),
    ('Alimentação', 'despesa'),
    ('Transporte', 'despesa'),
    ('Infraestrutura', 'despesa'),
    ('Serviços', 'despesa');

-- Os três financiadores da gestão e apoiadores locais.
INSERT INTO partners (name) VALUES
    ('Instituto Futuro Melhor'),
    ('Fundação Educação para Todos'),
    ('Empresa Social RS'),
    ('Supermercado Bom Preço'),
    ('Paróquia São José'),
    ('Maria Souza');

-- Lançamentos. A data vem de (base, dias):
--   'd'   hoje + dias (negativo = no passado);
--   'm'   início do mês corrente + dias, no máximo hoje (o mês sempre tem dados);
--   'p'   início do mês seguinte + dias (próximo vencimento das recorrentes).
INSERT INTO transactions (
    account_id, status, amount, date, type, description, notes, category_id, partner_id,
    recurrence_frequency, recurrence_end_mode, recurrence_end_value, cancel_reason
)
SELECT
    a.id,
    v.status,
    v.amount,
    CASE v.base
        WHEN 'd' THEN CURRENT_DATE + v.dias
        WHEN 'm' THEN LEAST(CURRENT_DATE, date_trunc('month', CURRENT_DATE)::date + v.dias)
        ELSE (date_trunc('month', CURRENT_DATE) + INTERVAL '1 month')::date + v.dias
    END,
    v.type,
    v.description,
    v.notes,
    c.id,
    p.id,
    v.frequency,
    v.end_mode,
    v.end_value,
    NULL
FROM (VALUES
    -- Esporte e Cidadania (início: 60 dias atrás)
    ('Conta Corrente — Banrisul', 'pago', 15000.00, 'd', -58, 'entrada', 'Repasse — Instituto Futuro Melhor', 'Primeira parcela do convênio anual.', 'Repasse de financiador', 'Instituto Futuro Melhor', NULL, NULL, NULL),
    ('Conta Corrente — Banrisul', 'pago', 1350.00, 'd', -50, 'saida', 'Bolas, coletes e cones', '', 'Equipamentos', NULL, NULL, NULL, NULL),
    ('Conta Corrente — Banrisul', 'pago', 2200.00, 'd', -31, 'saida', 'Salário — instrutor de futsal', '', 'Pessoal', NULL, 'mensal', 'nunca', NULL),
    ('Conta Corrente — Banrisul', 'pago', 1000.00, 'd', -29, 'entrada', 'Patrocínio mensal — Supermercado Bom Preço', '', 'Patrocínio', 'Supermercado Bom Preço', 'mensal', 'nunca', NULL),
    ('Caixa da quadra', 'pago', 480.00, 'd', -20, 'saida', 'Van para o amistoso em Canoas', '', 'Transporte', NULL, NULL, NULL, NULL),
    ('Caixa da quadra', 'pago', 2150.00, 'd', -12, 'entrada', 'Rifa beneficente do time', 'Venda de 430 números.', 'Eventos beneficentes', NULL, NULL, NULL, NULL),
    ('Conta Corrente — Banrisul', 'pago', 7500.00, 'm', 0, 'entrada', 'Repasse — Instituto Futuro Melhor (2ª parcela)', '', 'Repasse de financiador', 'Instituto Futuro Melhor', NULL, NULL, NULL),
    ('Conta Corrente — Banrisul', 'pago', 1000.00, 'm', 2, 'entrada', 'Patrocínio mensal — Supermercado Bom Preço', '', 'Patrocínio', 'Supermercado Bom Preço', 'mensal', 'nunca', NULL),
    ('Conta Corrente — Banrisul', 'pago', 2200.00, 'm', 4, 'saida', 'Salário — instrutor de futsal', '', 'Pessoal', NULL, 'mensal', 'nunca', NULL),
    ('Caixa da quadra', 'pago', 320.00, 'm', 1, 'saida', 'Lanche dos atletas', '', 'Alimentação', NULL, NULL, NULL, NULL),
    ('Conta Corrente — Banrisul', 'pendente', 2200.00, 'p', 4, 'saida', 'Salário — instrutor de futsal', '', 'Pessoal', NULL, 'mensal', 'nunca', NULL),
    ('Conta Corrente — Banrisul', 'pendente', 1000.00, 'p', 2, 'entrada', 'Patrocínio mensal — Supermercado Bom Preço', '', 'Patrocínio', 'Supermercado Bom Preço', 'mensal', 'nunca', NULL),
    ('Conta Corrente — Banrisul', 'pendente', 380.00, 'd', -5, 'saida', 'Conta de energia da quadra', 'Venceu: falta pagar.', 'Infraestrutura', NULL, NULL, NULL, NULL),
    ('Caixa da quadra', 'pendente', 250.00, 'd', 0, 'saida', 'Lanche do treino de sábado', '', 'Alimentação', NULL, NULL, NULL, NULL),
    ('Conta Corrente — Banrisul', 'pendente', 1200.00, 'd', 20, 'planejado', 'Inscrição no campeonato municipal', '', 'Serviços', NULL, NULL, NULL, NULL),
    ('Conta Corrente — Banrisul', 'pendente', 1800.00, 'd', 25, 'planejado', 'Uniformes do time', 'Orçamento de 30 kits.', 'Equipamentos', NULL, NULL, NULL, NULL),

    -- Reforço Escolar (início: 45 dias atrás)
    ('Conta Corrente — Banco do Brasil', 'pago', 12000.00, 'd', -43, 'entrada', 'Repasse — Fundação Educação para Todos', '', 'Repasse de financiador', 'Fundação Educação para Todos', NULL, NULL, NULL),
    ('Conta Corrente — Banco do Brasil', 'pago', 860.00, 'd', -40, 'saida', 'Cadernos, lápis e apostilas', '', 'Material pedagógico', NULL, NULL, NULL, NULL),
    ('Conta Corrente — Banco do Brasil', 'pago', 2400.00, 'd', -30, 'saida', 'Salário — professora de reforço', '', 'Pessoal', NULL, 'mensal', 'nunca', NULL),
    ('Conta Corrente — Banco do Brasil', 'pago', 300.00, 'd', -28, 'entrada', 'Doação mensal — Maria Souza', '', 'Doações', 'Maria Souza', 'mensal', 'nunca', NULL),
    ('Conta Corrente — Banco do Brasil', 'pago', 260.00, 'd', -10, 'saida', 'Lanche da turma da tarde', '', 'Alimentação', NULL, NULL, NULL, NULL),
    ('Conta Corrente — Banco do Brasil', 'pago', 540.00, 'm', 0, 'saida', 'Livros de leitura para a biblioteca', '', 'Material pedagógico', NULL, NULL, NULL, NULL),
    ('Conta Corrente — Banco do Brasil', 'pago', 300.00, 'm', 3, 'entrada', 'Doação mensal — Maria Souza', '', 'Doações', 'Maria Souza', 'mensal', 'nunca', NULL),
    ('Conta Corrente — Banco do Brasil', 'pago', 2400.00, 'm', 4, 'saida', 'Salário — professora de reforço', '', 'Pessoal', NULL, 'mensal', 'nunca', NULL),
    ('Conta Corrente — Banco do Brasil', 'pendente', 2400.00, 'p', 4, 'saida', 'Salário — professora de reforço', '', 'Pessoal', NULL, 'mensal', 'nunca', NULL),
    ('Conta Corrente — Banco do Brasil', 'pendente', 300.00, 'p', 3, 'entrada', 'Doação mensal — Maria Souza', '', 'Doações', 'Maria Souza', 'mensal', 'nunca', NULL),
    ('Conta Corrente — Banco do Brasil', 'pendente', 6000.00, 'd', -3, 'entrada', 'Repasse — Fundação Educação para Todos (2ª parcela)', 'Atrasado: cobrar a fundação.', 'Repasse de financiador', 'Fundação Educação para Todos', NULL, NULL, NULL),

    -- Tecnologia para o Futuro (início: 30 dias atrás)
    ('Conta PJ — Sicredi', 'pago', 20000.00, 'd', -29, 'entrada', 'Repasse — Empresa Social RS', '', 'Repasse de financiador', 'Empresa Social RS', NULL, NULL, NULL),
    ('Conta PJ — Sicredi', 'pago', 9600.00, 'd', -25, 'saida', 'Notebooks para o laboratório (8 un.)', '', 'Equipamentos', NULL, NULL, NULL, NULL),
    ('Conta PJ — Sicredi', 'pago', 1500.00, 'd', -27, 'saida', 'Aluguel da sala do laboratório', '', 'Infraestrutura', NULL, 'mensal', 'nunca', NULL),
    ('Conta PJ — Sicredi', 'pago', 780.00, 'd', -8, 'saida', 'Licenças de cursos online', '', 'Serviços', NULL, NULL, NULL, NULL),
    ('Conta PJ — Sicredi', 'pago', 1500.00, 'm', 0, 'saida', 'Aluguel da sala do laboratório', '', 'Infraestrutura', NULL, 'mensal', 'nunca', NULL),
    ('Conta PJ — Sicredi', 'pendente', 1500.00, 'p', 0, 'saida', 'Aluguel da sala do laboratório', '', 'Infraestrutura', NULL, 'mensal', 'nunca', NULL),
    ('Conta PJ — Sicredi', 'pendente', 900.00, 'd', 12, 'saida', 'Manutenção dos computadores', '', 'Serviços', NULL, NULL, NULL, NULL),
    ('Conta PJ — Sicredi', 'pendente', 5000.00, 'd', 15, 'entrada', 'Repasse — Empresa Social RS (2ª parcela)', '', 'Repasse de financiador', 'Empresa Social RS', NULL, NULL, NULL),

    -- Arte e Cultura (início: 50 dias atrás)
    ('Conta Corrente — Caixa', 'pago', 10000.00, 'd', -48, 'entrada', 'Repasse — Instituto Futuro Melhor', '', 'Repasse de financiador', 'Instituto Futuro Melhor', NULL, NULL, NULL),
    ('Conta Corrente — Caixa', 'pago', 1240.00, 'd', -35, 'saida', 'Tintas, pincéis e telas', '', 'Material de arte', NULL, NULL, NULL, NULL),
    ('Caixa do ateliê', 'pago', 800.00, 'd', -14, 'entrada', 'Doação — Paróquia São José', 'Arrecadada na quermesse.', 'Doações', 'Paróquia São José', NULL, NULL, NULL),
    ('Caixa do ateliê', 'pago', 3200.00, 'm', 1, 'entrada', 'Ingressos da apresentação de dança', '', 'Eventos beneficentes', NULL, NULL, NULL, NULL),
    ('Conta Corrente — Caixa', 'pago', 1100.00, 'm', 2, 'saida', 'Figurinos da apresentação', '', 'Material de arte', NULL, NULL, NULL, NULL),
    ('Conta Corrente — Caixa', 'pendente', 620.00, 'd', 3, 'saida', 'Argila e esmalte para cerâmica', '', 'Material de arte', NULL, NULL, NULL, NULL),
    ('Conta Corrente — Caixa', 'pendente', 2500.00, 'd', 35, 'planejado', 'Exposição de fim de ano', 'Aluguel do espaço e impressão do catálogo.', 'Serviços', NULL, NULL, NULL, NULL),
    ('Conta Corrente — Caixa', 'pendente', 450.00, 'd', 6, 'saida', 'Oficina de música — cachê do convidado', '', 'Pessoal', NULL, 'mensal', 'ocorrencias', '3')
) AS v(conta, status, amount, base, dias, type, description, notes, categoria, parceiro, frequency, end_mode, end_value)
JOIN accounts a ON a.name = v.conta
JOIN categories c ON c.name = v.categoria
LEFT JOIN partners p ON p.name = v.parceiro;

-- Pagamento pela tela de Pendências, como a API faz (POST /transactions/{id}/payment):
-- cria o lançamento pago a partir do pendente e avança o pendente para o próximo
-- vencimento. A Auditoria registra "pago" no pendente e "criado" no novo.
INSERT INTO transactions (
    account_id, status, amount, date, type, description, notes, category_id, partner_id,
    recurrence_frequency, recurrence_end_mode, recurrence_end_value
)
SELECT a.id, 'pendente', 150.00, date_trunc('month', CURRENT_DATE)::date, 'saida',
       'Internet do laboratório', '', c.id, NULL, 'mensal', 'nunca', NULL
FROM accounts a, categories c
WHERE a.name = 'Conta PJ — Sicredi' AND c.name = 'Infraestrutura';

SELECT set_config('app.action', 'pago', true),
       set_config('app.entity_id', (SELECT id::text FROM transactions WHERE description = 'Internet do laboratório'), true);

INSERT INTO transactions (
    account_id, status, amount, date, type, description, notes, category_id, partner_id,
    recurrence_frequency, recurrence_end_mode, recurrence_end_value
)
SELECT account_id, 'pago', amount, CURRENT_DATE, type, description, notes, category_id, partner_id,
       recurrence_frequency, recurrence_end_mode, recurrence_end_value
FROM transactions WHERE description = 'Internet do laboratório' AND status = 'pendente';

UPDATE transactions
SET date = (date + INTERVAL '1 month')::date, updated_at = now()
WHERE description = 'Internet do laboratório' AND status = 'pendente';

-- Cancelamento com motivo, como a API faz (POST /transactions/{id}/cancellation).
INSERT INTO transactions (
    account_id, status, amount, date, type, description, notes, category_id
)
SELECT a.id, 'pendente', 900.00, CURRENT_DATE + 10, 'saida',
       'Oficina de cerâmica — material', '', c.id
FROM accounts a, categories c
WHERE a.name = 'Conta Corrente — Caixa' AND c.name = 'Material de arte';

SELECT set_config('app.action', 'cancelado', true),
       set_config('app.reason', 'Oficina adiada para o próximo semestre.', true),
       set_config('app.entity_id', (SELECT id::text FROM transactions WHERE description = 'Oficina de cerâmica — material'), true);

UPDATE transactions
SET status = 'cancelado', cancel_reason = 'Oficina adiada para o próximo semestre.', updated_at = now()
WHERE description = 'Oficina de cerâmica — material';

SELECT set_config('app.action', '', true),
       set_config('app.reason', '', true),
       set_config('app.entity_id', '', true);

-- Orçamentos: um por projeto, com períodos diferentes. O de Esporte e Cidadania
-- passa do limite no mês (selo Atenção na tela de Orçamento).
INSERT INTO budgets (project_id, period, amount) VALUES
    (1, 'Mensal', 2400.00),
    (2, 'Mensal', 4000.00),
    (3, 'Semestral', 25000.00),
    (4, 'Anual', 30000.00);

COMMIT;

\echo 'seed_financeiro_aplicado'
