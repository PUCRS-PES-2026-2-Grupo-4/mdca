-- =========================================================
-- EXAMPLE DATA CREATION!!!
-- =========================================================

-- =========================================================
-- 1. PESSOAS
-- =========================================================

INSERT INTO pessoa (
    cpf, nascimento, raca, estado_civil, nome, sexo,
    telefone_fixo, celular, email, identidade_rg,
    identidade_emissao, identidade_orgao, pis,
    endereco_cep, endereco_bairro, endereco_numero,
    nome_pai, nome_mae, escolaridade_nivel,
    escolaridade_instituicao, escolaridade_curso
) VALUES
(
    '11111111111', '1985-03-15', 'Parda', 'Casado',
    'Carlos Eduardo Silva', 'Masculino',
    '(51) 3333-1001', '(51) 99999-1001',
    'carlos.silva@example.com', '1234567890',
    '2005-04-10', 'SSP/RS', '123.45678.90-1',
    '90000-001', 'Centro Histórico', '100',
    'José Silva', 'Maria Silva', 'Superior Completo',
    'Universidade Federal do Rio Grande do Sul', 'Administração'
),
(
    '22222222222', '1990-07-22', 'Branca', 'Solteira',
    'Ana Paula Souza', 'Feminino',
    '(51) 3333-1002', '(51) 99999-1002',
    'ana.souza@example.com', '2345678901',
    '2008-08-20', 'SSP/RS', '234.56789.01-2',
    '90020-002', 'Cidade Baixa', '250',
    'João Souza', 'Lúcia Souza', 'Superior Completo',
    'PUCRS', 'Pedagogia'
),
(
    '33333333333', '2008-01-10', 'Parda', 'Solteiro',
    'Lucas Henrique Santos', 'Masculino',
    NULL, '(51) 99999-1003',
    'lucas.santos@example.com', '3456789012',
    '2023-02-15', 'SSP/RS', NULL,
    '91540-003', 'Partenon', '450',
    'Marcos Santos', 'Juliana Santos', 'Ensino Fundamental Completo',
    'Escola Municipal Porto Alegre', NULL
),
(
    '44444444444', '2009-05-18', 'Preta', 'Solteira',
    'Mariana Oliveira Costa', 'Feminino',
    NULL, '(51) 99999-1004',
    'mariana.costa@example.com', '4567890123',
    '2024-01-12', 'SSP/RS', NULL,
    '91530-004', 'Teresópolis', '780',
    'Paulo Costa', 'Renata Oliveira', 'Ensino Fundamental Completo',
    'Escola Estadual Farroupilha', NULL
),
(
    '55555555555', '1982-11-30', 'Branca', 'Casado',
    'Roberto Almeida', 'Masculino',
    '(51) 3333-1005', '(51) 99999-1005',
    'roberto.almeida@example.com', '5678901234',
    '2003-12-05', 'SSP/RS', '345.67890.12-3',
    '91010-005', 'Azenha', '120',
    'Antônio Almeida', 'Fátima Almeida', 'Superior Completo',
    'Universidade Federal do Rio Grande do Sul', 'Educação Física'
),
(
    '66666666666', '1978-09-12', 'Parda', 'Casada',
    'Fernanda Martins', 'Feminino',
    '(51) 3333-1006', '(51) 99999-1006',
    'fernanda.martins@example.com', '6789012345',
    '1999-10-18', 'SSP/RS', '456.78901.23-4',
    '91700-006', 'Restinga', '950',
    'Carlos Martins', 'Helena Martins', 'Pós-Graduação',
    'Universidade do Vale do Rio dos Sinos', 'Serviço Social'
),
(
    '77777777777', '2007-03-25', 'Indígena', 'Solteiro',
    'Gabriel Rodrigues Lima', 'Masculino',
    NULL, '(51) 99999-1007',
    'gabriel.lima@example.com', '7890123456',
    '2022-04-01', 'SSP/RS', NULL,
    '91560-007', 'Lomba do Pinheiro', '320',
    'André Lima', 'Patrícia Rodrigues', 'Ensino Fundamental Completo',
    'Escola Municipal Monteiro Lobato', NULL
),
(
    '88888888888', '1988-06-05', 'Parda', 'Divorciada',
    'Juliana Ferreira', 'Feminino',
    '(51) 3333-1008', '(51) 99999-1008',
    'juliana.ferreira@example.com', '8901234567',
    '2006-07-10', 'SSP/RS', '567.89012.34-5',
    '90040-008', 'Menino Deus', '640',
    'Pedro Ferreira', 'Sandra Ferreira', 'Superior Completo',
    'Centro Universitário Ritter dos Reis', 'Psicologia'
),
(
    '99999999999', '2008-12-14', 'Branca', 'Solteira',
    'Beatriz Mendes Rocha', 'Feminino',
    NULL, '(51) 99999-1009',
    'beatriz.rocha@example.com', '9012345678',
    '2023-03-20', 'SSP/RS', NULL,
    '91780-009', 'Restinga', '110',
    'Ricardo Rocha', 'Cláudia Mendes', 'Ensino Fundamental Completo',
    'Escola Estadual Monteiro', NULL
),
(
    '12345678900', '1995-02-28', 'Preta', 'Solteira',
    'Camila Barbosa', 'Feminino',
    '(51) 3333-1010', '(51) 99999-1010',
    'camila.barbosa@example.com', '0123456789',
    '2013-05-15', 'SSP/RS', '678.90123.45-6',
    '90050-010', 'Bom Fim', '210',
    'Luiz Barbosa', 'Márcia Barbosa', 'Superior Completo',
    'UFRGS', 'Pedagogia'
);


-- =========================================================
-- 2. FUNCIONÁRIOS
-- =========================================================

INSERT INTO funcionario (
    cpf, tipo, cnpj, ctps
) VALUES
(
    '11111111111',
    'clt',
    '12345678000101',
    '1234567/001'
),
(
    '22222222222',
    'clt',
    '12345678000101',
    '2345678/002'
),
(
    '55555555555',
    'pj',
    '98765432000102',
    '3456789/003'
),
(
    '66666666666',
    'voluntario',
    '98765432000102',
    '4567890/004'
);


-- =========================================================
-- 3. EDUCANDOS
-- =========================================================

INSERT INTO educando (
    cpf, status, data_ingresso, observacoes,
    situacao_socioeconomica, num_pessoas_familia,
    renda_familiar, programa_transferencia, tipo_moradia,
    motivo_ingresso
) VALUES
(
    '33333333333',
    'ativo',
    CURRENT_DATE - INTERVAL '8 months',
    'Participa das atividades no contraturno escolar.',
    'Baixa renda',
    4,
    1800.00,
    'Bolsa Família',
    'Alugada',
    'Interesse em atividades esportivas e educacionais'
),
(
    '44444444444',
    'ativo',
    CURRENT_DATE - INTERVAL '7 months',
    'Acompanhamento pedagógico mensal.',
    'Baixa renda',
    5,
    2200.00,
    'Bolsa Família',
    'Própria',
    'Busca por reforço escolar e atividades culturais'
),
(
    '77777777777',
    'ativo',
    CURRENT_DATE - INTERVAL '6 months',
    'Encaminhado pela rede de assistência social.',
    'Vulnerabilidade social',
    6,
    1600.00,
    'Bolsa Família',
    'Cedida',
    'Interesse em tecnologia e formação profissional'
),
(
    '99999999999',
    'inativo',
    CURRENT_DATE - INTERVAL '5 months',
    'Afastada temporariamente por mudança de endereço.',
    'Baixa renda',
    3,
    1950.00,
    'Auxílio Brasil',
    'Alugada',
    'Participação em atividades de arte e cultura'
);


-- =========================================================
-- 4. RESPONSÁVEIS
-- =========================================================

INSERT INTO responsavel (
    cpf, nome, rg, profissao, tipo_trabalho,
    local_trabalho, telefone_trabalho, escolaridade
) VALUES
(
    '10110110101',
    'Marcos Santos',
    '1122334455',
    'Motorista',
    'Assalariado',
    'Transportadora Sul Ltda.',
    '(51) 3333-2001',
    'Ensino Médio Completo'
),
(
    '20220220202',
    'Juliana Santos',
    '2233445566',
    'Auxiliar de serviços gerais',
    'Assalariada',
    'Serviços Gerais Porto Alegre',
    '(51) 3333-2002',
    'Ensino Médio Completo'
),
(
    '30330330303',
    'Paulo Costa',
    '3344556677',
    'Pedreiro',
    'Autônomo',
    'Trabalho autônomo',
    '(51) 3333-2003',
    'Ensino Fundamental Completo'
),
(
    '40440440404',
    'Renata Oliveira',
    '4455667788',
    'Costureira',
    'Autônoma',
    'Ateliê Renata',
    '(51) 3333-2004',
    'Ensino Médio Completo'
),
(
    '50550550505',
    'André Lima',
    '5566778899',
    'Eletricista',
    'Autônomo',
    'Trabalho autônomo',
    '(51) 3333-2005',
    'Ensino Médio Completo'
),
(
    '60660660606',
    'Patrícia Rodrigues',
    '6677889900',
    'Cozinheira',
    'Assalariada',
    'Restaurante Comunitário',
    '(51) 3333-2006',
    'Ensino Fundamental Completo'
),
(
    '70770770707',
    'Ricardo Rocha',
    '7788990011',
    'Comerciante',
    'Autônomo',
    'Comércio local',
    '(51) 3333-2007',
    'Ensino Médio Completo'
),
(
    '80880880808',
    'Cláudia Mendes',
    '8899001122',
    'Auxiliar administrativa',
    'Assalariada',
    'Empresa Comercial Rocha',
    '(51) 3333-2008',
    'Superior Incompleto'
);


-- =========================================================
-- 5. FINANCIADORES
-- =========================================================

INSERT INTO financiador (
    cnpj, representante, telefone, nome,
    endereco_cep, endereco_bairro, endereco_numero
) VALUES
(
    '11222333000110',
    'Ricardo Mendes',
    '(51) 3222-3001',
    'Instituto Futuro Melhor',
    '90010-100',
    'Centro Histórico',
    '500'
),
(
    '22333444000120',
    'Patrícia Almeida',
    '(51) 3222-3002',
    'Fundação Educação para Todos',
    '90020-200',
    'Cidade Baixa',
    '750'
),
(
    '33444555000130',
    'Marcelo Ferreira',
    '(51) 3222-3003',
    'Empresa Social RS',
    '90500-300',
    'Moinhos de Vento',
    '1200'
);


-- =========================================================
-- 6. PROJETOS
-- =========================================================

INSERT INTO projeto (
    id, nome, data_inicio, data_fim, tipo, financiador_cnpj
) VALUES
(
    1,
    'Esporte e Cidadania',
    CURRENT_DATE - INTERVAL '60 days',
    CURRENT_DATE + INTERVAL '305 days',
    'Projeto',
    '11222333000110'
),
(
    2,
    'Reforço Escolar',
    CURRENT_DATE - INTERVAL '45 days',
    CURRENT_DATE + INTERVAL '290 days',
    'Programas',
    '22333444000120'
),
(
    3,
    'Tecnologia para o Futuro',
    CURRENT_DATE - INTERVAL '30 days',
    CURRENT_DATE + INTERVAL '300 days',
    'Projeto',
    '33444555000130'
),
(
    4,
    'Arte e Cultura',
    CURRENT_DATE - INTERVAL '50 days',
    CURRENT_DATE + INTERVAL '275 days',
    'Serviços públicos',
    '11222333000110'
);


-- =========================================================
-- 7. ATIVIDADES
-- =========================================================

INSERT INTO atividade (
    id, titulo, data_hora, projeto_id
) VALUES
(
    1,
    'Treino de Futebol',
    CURRENT_DATE + INTERVAL '2 days 14 hours',
    1
),
(
    2,
    'Oficina de Vôlei',
    CURRENT_DATE + INTERVAL '4 days 14 hours',
    1
),
(
    3,
    'Aula de Matemática',
    CURRENT_DATE + INTERVAL '3 days 9 hours',
    2
),
(
    4,
    'Aula de Português',
    CURRENT_DATE + INTERVAL '5 days 9 hours',
    2
),
(
    5,
    'Introdução à Programação',
    CURRENT_DATE + INTERVAL '7 days 10 hours',
    3
),
(
    6,
    'Oficina de Robótica',
    CURRENT_DATE + INTERVAL '14 days 10 hours',
    3
),
(
    7,
    'Oficina de Teatro',
    CURRENT_DATE + INTERVAL '9 days 15 hours',
    4
),
(
    8,
    'Oficina de Música',
    CURRENT_DATE + INTERVAL '16 days 15 hours',
    4
);


-- =========================================================
-- 8. PARTICIPAÇÃO PESSOA / ATIVIDADE
-- =========================================================

INSERT INTO participacao_pessoa_atividade (
    pessoa_cpf, atividade_id, presenca
) VALUES
-- Lucas
('33333333333', 1, TRUE),
('33333333333', 3, TRUE),
('33333333333', 5, TRUE),
('33333333333', 6, FALSE),

-- Mariana
('44444444444', 1, TRUE),
('44444444444', 3, TRUE),
('44444444444', 4, TRUE),
('44444444444', 7, TRUE),

-- Gabriel
('77777777777', 2, TRUE),
('77777777777', 5, TRUE),
('77777777777', 6, TRUE),
('77777777777', 8, FALSE),

-- Beatriz
('99999999999', 3, FALSE),
('99999999999', 4, TRUE),
('99999999999', 7, TRUE),
('99999999999', 8, TRUE),

-- Funcionários
('11111111111', 1, TRUE),
('22222222222', 3, TRUE),
('55555555555', 5, TRUE),
('66666666666', 7, TRUE);


-- =========================================================
-- 9. PARTICIPAÇÃO PESSOA / PROJETO
-- =========================================================

INSERT INTO participacao_pessoa_projeto (
    pessoa_cpf, projeto_id
) VALUES
-- Educandos
('33333333333', 1),
('33333333333', 2),
('33333333333', 3),

('44444444444', 1),
('44444444444', 2),
('44444444444', 4),

('77777777777', 1),
('77777777777', 3),
('77777777777', 4),

('99999999999', 2),
('99999999999', 4),

-- Funcionários
('11111111111', 1),
('22222222222', 2),
('55555555555', 3),
('66666666666', 4);


-- =========================================================
-- 10. RESPONSABILIDADES
-- =========================================================

INSERT INTO responsabilidade (
    educando_cpf, responsavel_cpf, vinculo
) VALUES
(
    '33333333333',
    '10110110101',
    'Pai'
),
(
    '33333333333',
    '20220220202',
    'Mãe'
),
(
    '44444444444',
    '30330330303',
    'Pai'
),
(
    '44444444444',
    '40440440404',
    'Mãe'
),
(
    '77777777777',
    '50550550505',
    'Pai'
),
(
    '77777777777',
    '60660660606',
    'Mãe'
),
(
    '99999999999',
    '70770770707',
    'Pai'
),
(
    '99999999999',
    '80880880808',
    'Mãe'
);


-- =========================================================
-- 11. AJUSTE DAS SEQUÊNCIAS
-- =========================================================
-- Necessário porque projeto e atividade receberam IDs
-- explicitamente.

SELECT setval(
    pg_get_serial_sequence('projeto', 'id'),
    COALESCE((SELECT MAX(id) FROM projeto), 1)
);

SELECT setval(
    pg_get_serial_sequence('atividade', 'id'),
    COALESCE((SELECT MAX(id) FROM atividade), 1)
);