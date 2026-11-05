-- Dados de demonstração do financial-service (somente desenvolvimento).
--
-- project_id aponta para os projetos do seed do management-service
-- (services/management-service/src/management_service/db/fixtures/mock_data.sql):
--   1 Esporte e Cidadania, 2 Reforço Escolar, 3 Tecnologia para o Futuro, 4 Arte e Cultura.
--
-- As datas são relativas a CURRENT_DATE (últimos 6 meses + próximo mês), então
-- os dados continuam atuais. Idempotente: pode rodar de novo sem duplicar.

-- Categorias ------------------------------------------------------------------
INSERT INTO categories (id, name, kind) VALUES
    (1,  'Doações',    'receita'),
    (2,  'Patrocínio', 'receita'),
    (3,  'Editais',    'receita'),
    (4,  'Serviços',   'receita'),
    (5,  'Eventos',    'receita'),
    (6,  'Pessoal',    'despesa'),
    (7,  'Infra',      'despesa'),
    (8,  'Marketing',  'despesa'),
    (9,  'Operações',  'despesa'),
    (10, 'Material',   'despesa')
ON CONFLICT DO NOTHING;

-- Contas (cada conta pertence a um projeto) ------------------------------------
INSERT INTO accounts (id, project_id, name, number, bank, agency) VALUES
    (1, 1, 'Conta Corrente — Banco do Brasil', '12345-6', 'Banco do Brasil', '1234-5'),
    (2, 2, 'Conta PJ — Sicredi',               '98765-4', 'Sicredi',         '0101'),
    (3, 2, 'Caixa físico',                     '0',       'Caixa físico',    '0'),
    (4, 3, 'Poupança — Caixa',                 '55443-2', 'Caixa Econômica', '0420'),
    (5, 4, 'Conta Corrente — Itaú',            '33221-0', 'Itaú',            '7788')
ON CONFLICT DO NOTHING;

-- Parceiros -------------------------------------------------------------------
INSERT INTO partners (id, name) VALUES
    (1, 'Parceiro A'),
    (2, 'Igreja São José'),
    (3, 'Empresa Beta Ltda'),
    (4, 'Instituto Horizonte'),
    (5, 'Maria Oliveira (PF)')
ON CONFLICT DO NOTHING;

-- Orçamentos ------------------------------------------------------------------
INSERT INTO budgets (id, project_id, account_id, amount, period) VALUES
    (1, 1, 1,    18000.00, 'Mensal'),
    (2, 1, 1,   200000.00, 'Anual'),
    (3, 2, 2,    12000.00, 'Mensal'),
    (4, 3, 4,    15000.00, 'Mensal'),
    (5, 3, NULL, 90000.00, 'Semestral'),
    (6, 4, 5,     8000.00, 'Mensal')
ON CONFLICT DO NOTHING;

INSERT INTO budget_items (budget_id, category_id, notes, amount) VALUES
    (1, 6,  'Professores de educação física', 10000.00),
    (1, 10, 'Bolas, redes e uniformes',         3000.00),
    (1, 9,  'Transporte para jogos',            5000.00),
    (2, 6,  NULL,                             120000.00),
    (2, 7,  'Reforma da quadra',               50000.00),
    (2, 10, NULL,                              30000.00),
    (3, 6,  'Monitores',                        8000.00),
    (3, 10, 'Material escolar',                 2500.00),
    (3, 9,  'Lanche',                           1500.00),
    (4, 7,  'Computadores e internet',          9000.00),
    (4, 6,  'Instrutores',                      6000.00),
    (5, 7,  NULL,                              54000.00),
    (5, 6,  NULL,                              36000.00),
    (6, 10, 'Tintas, instrumentos',             3000.00),
    (6, 8,  'Divulgação da mostra',             2000.00),
    (6, 6,  'Oficineiros',                      3000.00)
ON CONFLICT DO NOTHING;

-- Lançamentos -----------------------------------------------------------------
-- m = meses relativos ao mês atual (0 = mês atual, -5 = cinco meses atrás, 1 = próximo)
-- d = dia do mês
INSERT INTO transactions (
    id, description, type, status, amount, date, category_id, account_id,
    partner_id, budget_id, notes, cancel_reason,
    recurrence_frequency, recurrence_end_mode, recurrence_end_value
)
SELECT
    v.id, v.description, v.type, v.status, v.amount,
    (date_trunc('month', CURRENT_DATE) + make_interval(months => v.m) + make_interval(days => v.d - 1))::date,
    v.category_id, v.account_id, v.partner_id, v.budget_id, v.notes, v.cancel_reason,
    v.freq, v.end_mode, v.end_value
FROM (VALUES
    -- Esporte e Cidadania (projeto 1, conta 1)
    (1,  'Doação mensal — Parceiro A',          'entrada',   'pago',      15000.00, -5,  5, 1, 1, 1,    NULL::bigint, NULL,                 NULL,                        'mensal', 'nunca', NULL),
    (2,  'Doação mensal — Parceiro A',          'entrada',   'pago',      15000.00, -4,  5, 1, 1, 1,    NULL,         NULL,                 NULL,                        NULL,     NULL,    NULL),
    (3,  'Doação mensal — Parceiro A',          'entrada',   'pago',      15000.00, -3,  5, 1, 1, 1,    NULL,         NULL,                 NULL,                        NULL,     NULL,    NULL),
    (4,  'Doação mensal — Parceiro A',          'entrada',   'pago',      15000.00, -2,  5, 1, 1, 1,    NULL,         NULL,                 NULL,                        NULL,     NULL,    NULL),
    (5,  'Doação mensal — Parceiro A',          'entrada',   'pago',      15000.00, -1,  5, 1, 1, 1,    NULL,         NULL,                 NULL,                        NULL,     NULL,    NULL),
    (6,  'Doação mensal — Parceiro A',          'entrada',   'pendente',  15000.00,  0, 25, 1, 1, 1,    NULL,         NULL,                 NULL,                        NULL,     NULL,    NULL),
    (7,  'Salário professores de educação física','saida',   'pago',       9500.00, -3, 28, 6, 1, NULL, 1,            NULL,                 NULL,                        'mensal', 'nunca', NULL),
    (8,  'Salário professores de educação física','saida',   'pago',       9500.00, -2, 28, 6, 1, NULL, 1,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (9,  'Salário professores de educação física','saida',   'pago',       9500.00, -1, 28, 6, 1, NULL, 1,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (10, 'Compra de bolas e redes',             'saida',     'pago',       2340.90, -2, 12, 10, 1, NULL, 1,           'NF-2891',            NULL,                        NULL,     NULL,    NULL),
    (11, 'Transporte para campeonato regional', 'saida',     'pago',       3800.00, -1, 17, 9, 1, NULL, 1,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (12, 'Uniformes da equipe sub-15',          'saida',     'cancelado',  4100.00, -1, 20, 10, 1, NULL, 1,           NULL,                 'Fornecedor não entregou no prazo.', NULL, NULL,   NULL),
    (13, 'Reforma da quadra (1ª etapa)',        'planejado', 'pendente',  25000.00,  1, 10, 7, 1, NULL, 2,            'Orçamento aprovado em assembleia', NULL,          NULL,     NULL,    NULL),
    (14, 'Patrocínio Empresa Beta',             'entrada',   'pago',      30000.00, -4, 15, 2, 1, 3,    NULL,         'Contrato anual',     NULL,                        NULL,     NULL,    NULL),

    -- Reforço Escolar (projeto 2, contas 2 e 3)
    (15, 'Edital Municipal de Educação',        'entrada',   'pago',      48000.00, -5, 10, 3, 2, 4,    NULL,         'Parcela 1/2',        NULL,                        NULL,     NULL,    NULL),
    (16, 'Edital Municipal de Educação',        'entrada',   'pendente',  48000.00,  0, 28, 3, 2, 4,    NULL,         'Parcela 2/2',        NULL,                        NULL,     NULL,    NULL),
    (17, 'Oferta da comunidade',                'entrada',   'pago',       1250.00, -3, 22, 1, 3, 2,    NULL,         NULL,                 NULL,                        NULL,     NULL,    NULL),
    (18, 'Oferta da comunidade',                'entrada',   'pago',        980.50, -1, 22, 1, 3, 2,    NULL,         NULL,                 NULL,                        NULL,     NULL,    NULL),
    (19, 'Bolsa monitores',                     'saida',     'pago',       7600.00, -4, 28, 6, 2, NULL, 3,            NULL,                 NULL,                        'mensal', 'ocorrencias', '12'),
    (20, 'Bolsa monitores',                     'saida',     'pago',       7600.00, -3, 28, 6, 2, NULL, 3,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (21, 'Bolsa monitores',                     'saida',     'pago',       7600.00, -2, 28, 6, 2, NULL, 3,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (22, 'Bolsa monitores',                     'saida',     'pago',       7600.00, -1, 28, 6, 2, NULL, 3,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (23, 'Material escolar — cadernos e lápis', 'saida',     'pago',       1890.00, -2,  8, 10, 2, NULL, 3,           'NF-1234',            NULL,                        NULL,     NULL,    NULL),
    (24, 'Lanche semanal',                      'saida',     'pago',        320.00, -1,  3, 9, 3, NULL, 3,            NULL,                 NULL,                        'semanal', 'data', to_char(CURRENT_DATE + 180, 'YYYY-MM-DD')),
    (25, 'Lanche semanal',                      'saida',     'pago',        335.00,  0,  1, 9, 3, NULL, 3,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (26, 'Doação Maria Oliveira',               'entrada',   'pago',        500.00, -2, 14, 1, 2, 5,    NULL,         'Pix',                NULL,                        NULL,     NULL,    NULL),

    -- Tecnologia para o Futuro (projeto 3, conta 4)
    (27, 'Patrocínio Instituto Horizonte',      'entrada',   'pago',      60000.00, -3,  2, 2, 4, 4,    NULL,         'contrato-pat.pdf',   NULL,                        NULL,     NULL,    NULL),
    (28, 'Compra de 10 notebooks',              'saida',     'pago',      32500.00, -2, 18, 7, 4, NULL, 4,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (29, 'Internet fibra',                      'saida',     'pago',        249.90, -3, 10, 7, 4, NULL, 4,            NULL,                 NULL,                        'mensal', 'nunca', NULL),
    (30, 'Internet fibra',                      'saida',     'pago',        249.90, -2, 10, 7, 4, NULL, 4,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (31, 'Internet fibra',                      'saida',     'pago',        249.90, -1, 10, 7, 4, NULL, 4,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (32, 'Internet fibra',                      'saida',     'pendente',    249.90,  0, 10, 7, 4, NULL, 4,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (33, 'Instrutores de programação',          'saida',     'pago',       5800.00, -1, 28, 6, 4, NULL, 4,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (34, 'Curso de robótica (serviço prestado)','entrada',   'pago',       4200.00, -1, 12, 4, 4, NULL, NULL,         NULL,                 NULL,                        NULL,     NULL,    NULL),
    (35, 'Kit de robótica',                     'planejado', 'pendente',  12000.00,  1, 15, 10, 4, NULL, 5,           NULL,                 NULL,                        NULL,     NULL,    NULL),

    -- Arte e Cultura (projeto 4, conta 5)
    (36, 'Doação Igreja São José',              'entrada',   'pago',       3000.00, -4, 20, 1, 5, 2,    NULL,         NULL,                 NULL,                        NULL,     NULL,    NULL),
    (37, 'Bilheteria da mostra de dança',       'entrada',   'pago',       5470.00, -2, 27, 5, 5, NULL, NULL,         NULL,                 NULL,                        NULL,     NULL,    NULL),
    (38, 'Tintas e telas',                      'saida',     'pago',        980.00, -3, 11, 10, 5, NULL, 6,           NULL,                 NULL,                        NULL,     NULL,    NULL),
    (39, 'Divulgação da mostra (redes sociais)','saida',     'pago',       1500.00, -2, 15, 8, 5, NULL, 6,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (40, 'Oficineiros de teatro',               'saida',     'pago',       2800.00, -1, 28, 6, 5, NULL, 6,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (41, 'Aluguel de som para apresentação',    'saida',     'pendente',    750.00,  0, 20, 9, 5, NULL, 6,            NULL,                 NULL,                        NULL,     NULL,    NULL),
    (42, 'Compra de instrumentos',              'saida',     'cancelado',  6200.00, -1,  9, 10, 5, NULL, 6,           NULL,                 'Duplicado por engano.',     NULL,     NULL,    NULL),
    (43, 'Festival de inverno',                 'planejado', 'pendente',   9000.00,  1, 20, 5, 5, NULL, NULL,         'Estimativa de custo', NULL,                       NULL,     NULL,    NULL),

    -- Entradas pagas no início do mês atual (dias 1-2 sempre já passaram)
    (44, 'Doação Igreja São José',              'entrada',   'pago',       2500.00,  0,  1, 1, 5, 2,    NULL,         NULL,                 NULL,                        NULL,     NULL,    NULL),
    (45, 'Patrocínio Empresa Beta — parcela',   'entrada',   'pago',       8000.00,  0,  2, 2, 1, 3,    NULL,         NULL,                 NULL,                        NULL,     NULL,    NULL)
) AS v(id, description, type, status, amount, m, d, category_id, account_id, partner_id, budget_id, notes, cancel_reason, freq, end_mode, end_value)
ON CONFLICT DO NOTHING;

-- Sequências (os ids foram dados explicitamente) ------------------------------
SELECT setval(pg_get_serial_sequence('categories',   'id'), COALESCE((SELECT MAX(id) FROM categories), 1));
SELECT setval(pg_get_serial_sequence('accounts',     'id'), COALESCE((SELECT MAX(id) FROM accounts), 1));
SELECT setval(pg_get_serial_sequence('partners',     'id'), COALESCE((SELECT MAX(id) FROM partners), 1));
SELECT setval(pg_get_serial_sequence('budgets',      'id'), COALESCE((SELECT MAX(id) FROM budgets), 1));
SELECT setval(pg_get_serial_sequence('transactions', 'id'), COALESCE((SELECT MAX(id) FROM transactions), 1));
