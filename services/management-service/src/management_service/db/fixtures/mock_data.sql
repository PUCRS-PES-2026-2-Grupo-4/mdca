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
    '111.111.111-11', '1985-03-15', 'Parda', 'Casado',
    'Carlos Eduardo Silva', 'Masculino',
    '(51) 3333-1001', '(51) 99999-1001',
    'carlos.silva@example.com', '1234567890',
    '2005-04-10', 'SSP/RS', '123.45678.90-1',
    '90000-001', 'Centro Histórico', '100',
    'José Silva', 'Maria Silva', 'Superior Completo',
    'Universidade Federal do Rio Grande do Sul', 'Administração'
),
(
    '222.222.222-22', '1990-07-22', 'Branca', 'Solteira',
    'Ana Paula Souza', 'Feminino',
    '(51) 3333-1002', '(51) 99999-1002',
    'ana.souza@example.com', '2345678901',
    '2008-08-20', 'SSP/RS', '234.56789.01-2',
    '90020-002', 'Cidade Baixa', '250',
    'João Souza', 'Lúcia Souza', 'Superior Completo',
    'PUCRS', 'Pedagogia'
),
(
    '333.333.333-33', '2008-01-10', 'Parda', 'Solteiro',
    'Lucas Henrique Santos', 'Masculino',
    NULL, '(51) 99999-1003',
    'lucas.santos@example.com', '3456789012',
    '2023-02-15', 'SSP/RS', NULL,
    '91540-003', 'Partenon', '450',
    'Marcos Santos', 'Juliana Santos', 'Ensino Fundamental Completo',
    'Escola Municipal Porto Alegre', NULL
),
(
    '444.444.444-44', '2009-05-18', 'Preta', 'Solteira',
    'Mariana Oliveira Costa', 'Feminino',
    NULL, '(51) 99999-1004',
    'mariana.costa@example.com', '4567890123',
    '2024-01-12', 'SSP/RS', NULL,
    '91530-004', 'Teresópolis', '780',
    'Paulo Costa', 'Renata Oliveira', 'Ensino Fundamental Completo',
    'Escola Estadual Farroupilha', NULL
),
(
    '555.555.555-55', '1982-11-30', 'Branca', 'Casado',
    'Roberto Almeida', 'Masculino',
    '(51) 3333-1005', '(51) 99999-1005',
    'roberto.almeida@example.com', '5678901234',
    '2003-12-05', 'SSP/RS', '345.67890.12-3',
    '91010-005', 'Azenha', '120',
    'Antônio Almeida', 'Fátima Almeida', 'Superior Completo',
    'Universidade Federal do Rio Grande do Sul', 'Educação Física'
),
(
    '666.666.666-66', '1978-09-12', 'Parda', 'Casada',
    'Fernanda Martins', 'Feminino',
    '(51) 3333-1006', '(51) 99999-1006',
    'fernanda.martins@example.com', '6789012345',
    '1999-10-18', 'SSP/RS', '456.78901.23-4',
    '91700-006', 'Restinga', '950',
    'Carlos Martins', 'Helena Martins', 'Pós-Graduação',
    'Universidade do Vale do Rio dos Sinos', 'Serviço Social'
),
(
    '777.777.777-77', '2007-03-25', 'Indígena', 'Solteiro',
    'Gabriel Rodrigues Lima', 'Masculino',
    NULL, '(51) 99999-1007',
    'gabriel.lima@example.com', '7890123456',
    '2022-04-01', 'SSP/RS', NULL,
    '91560-007', 'Lomba do Pinheiro', '320',
    'André Lima', 'Patrícia Rodrigues', 'Ensino Fundamental Completo',
    'Escola Municipal Monteiro Lobato', NULL
),
(
    '888.888.888-88', '1988-06-05', 'Parda', 'Divorciada',
    'Juliana Ferreira', 'Feminino',
    '(51) 3333-1008', '(51) 99999-1008',
    'juliana.ferreira@example.com', '8901234567',
    '2006-07-10', 'SSP/RS', '567.89012.34-5',
    '90040-008', 'Menino Deus', '640',
    'Pedro Ferreira', 'Sandra Ferreira', 'Superior Completo',
    'Centro Universitário Ritter dos Reis', 'Psicologia'
),
(
    '999.999.999-99', '2008-12-14', 'Branca', 'Solteira',
    'Beatriz Mendes Rocha', 'Feminino',
    NULL, '(51) 99999-1009',
    'beatriz.rocha@example.com', '9012345678',
    '2023-03-20', 'SSP/RS', NULL,
    '91780-009', 'Restinga', '110',
    'Ricardo Rocha', 'Cláudia Mendes', 'Ensino Fundamental Completo',
    'Escola Estadual Monteiro', NULL
),
(
    '123.456.789-00', '1995-02-28', 'Preta', 'Solteira',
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
    '111.111.111-11',
    'clt',
    '12.345.678/0001-01',
    '1234567/001'
),
(
    '222.222.222-22',
    'clt',
    '12.345.678/0001-01',
    '2345678/002'
),
(
    '555.555.555-55',
    'pj',
    '98.765.432/0001-02',
    '3456789/003'
),
(
    '666.666.666-66',
    'voluntario',
    '98.765.432/0001-02',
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
    '333.333.333-33',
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
    '444.444.444-44',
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
    '777.777.777-77',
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
    '999.999.999-99',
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
    '101.101.101-01',
    'Marcos Santos',
    '1122334455',
    'Motorista',
    'Assalariado',
    'Transportadora Sul Ltda.',
    '(51) 3333-2001',
    'Ensino Médio Completo'
),
(
    '202.202.202-02',
    'Juliana Santos',
    '2233445566',
    'Auxiliar de serviços gerais',
    'Assalariada',
    'Serviços Gerais Porto Alegre',
    '(51) 3333-2002',
    'Ensino Médio Completo'
),
(
    '303.303.303-03',
    'Paulo Costa',
    '3344556677',
    'Pedreiro',
    'Autônomo',
    'Trabalho autônomo',
    '(51) 3333-2003',
    'Ensino Fundamental Completo'
),
(
    '404.404.404-04',
    'Renata Oliveira',
    '4455667788',
    'Costureira',
    'Autônoma',
    'Ateliê Renata',
    '(51) 3333-2004',
    'Ensino Médio Completo'
),
(
    '505.505.505-05',
    'André Lima',
    '5566778899',
    'Eletricista',
    'Autônomo',
    'Trabalho autônomo',
    '(51) 3333-2005',
    'Ensino Médio Completo'
),
(
    '606.606.606-06',
    'Patrícia Rodrigues',
    '6677889900',
    'Cozinheira',
    'Assalariada',
    'Restaurante Comunitário',
    '(51) 3333-2006',
    'Ensino Fundamental Completo'
),
(
    '707.707.707-07',
    'Ricardo Rocha',
    '7788990011',
    'Comerciante',
    'Autônomo',
    'Comércio local',
    '(51) 3333-2007',
    'Ensino Médio Completo'
),
(
    '808.808.808-08',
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
    '11.222.333/0001-10',
    'Ricardo Mendes',
    '(51) 3222-3001',
    'Instituto Futuro Melhor',
    '90010-100',
    'Centro Histórico',
    '500'
),
(
    '22.333.444/0001-20',
    'Patrícia Almeida',
    '(51) 3222-3002',
    'Fundação Educação para Todos',
    '90020-200',
    'Cidade Baixa',
    '750'
),
(
    '33.444.555/0001-30',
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
    id, nome, data_inicio, data_fim, tipo, financiador_cnpj, total_participantes
) VALUES
(
    1,
    'Esporte e Cidadania',
    CURRENT_DATE - INTERVAL '60 days',
    CURRENT_DATE + INTERVAL '305 days',
    'Projeto',
    '11.222.333/0001-10',
    0
),
(
    2,
    'Reforço Escolar',
    CURRENT_DATE - INTERVAL '45 days',
    CURRENT_DATE + INTERVAL '290 days',
    'Programas',
    '22.333.444/0001-20',
    10
),
(
    3,
    'Tecnologia para o Futuro',
    CURRENT_DATE - INTERVAL '30 days',
    CURRENT_DATE + INTERVAL '300 days',
    'Projeto',
    '33.444.555/0001-30',
    5
),
(
    4,
    'Arte e Cultura',
    CURRENT_DATE - INTERVAL '50 days',
    CURRENT_DATE + INTERVAL '275 days',
    'Serviços públicos',
    '11.222.333/0001-10',
    28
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
('333.333.333-33', 1, TRUE),
('333.333.333-33', 3, TRUE),
('333.333.333-33', 5, TRUE),
('333.333.333-33', 6, FALSE),

-- Mariana
('444.444.444-44', 1, TRUE),
('444.444.444-44', 3, TRUE),
('444.444.444-44', 4, TRUE),
('444.444.444-44', 7, TRUE),

-- Gabriel
('777.777.777-77', 2, TRUE),
('777.777.777-77', 5, TRUE),
('777.777.777-77', 6, TRUE),
('777.777.777-77', 8, FALSE),

-- Beatriz
('999.999.999-99', 3, FALSE),
('999.999.999-99', 4, TRUE),
('999.999.999-99', 7, TRUE),
('999.999.999-99', 8, TRUE),

-- Funcionários
('111.111.111-11', 1, TRUE),
('222.222.222-22', 3, TRUE),
('555.555.555-55', 5, TRUE),
('666.666.666-66', 7, TRUE);


-- =========================================================
-- 9. PARTICIPAÇÃO PESSOA / PROJETO
-- =========================================================

INSERT INTO participacao_pessoa_projeto (
    pessoa_cpf, projeto_id
) VALUES
-- Educandos
('333.333.333-33', 1),
('333.333.333-33', 2),
('333.333.333-33', 3),

('444.444.444-44', 1),
('444.444.444-44', 2),
('444.444.444-44', 4),

('777.777.777-77', 1),
('777.777.777-77', 3),
('777.777.777-77', 4),

('999.999.999-99', 2),
('999.999.999-99', 4),

-- Funcionários
('111.111.111-11', 1),
('222.222.222-22', 2),
('555.555.555-55', 3),
('666.666.666-66', 4);


-- =========================================================
-- 10. RESPONSABILIDADES
-- =========================================================

INSERT INTO responsabilidade (
    educando_cpf, responsavel_cpf, vinculo
) VALUES
(
    '333.333.333-33',
    '101.101.101-01',
    'Pai'
),
(
    '333.333.333-33',
    '202.202.202-02',
    'Mãe'
),
(
    '444.444.444-44',
    '303.303.303-03',
    'Pai'
),
(
    '444.444.444-44',
    '404.404.404-04',
    'Mãe'
),
(
    '777.777.777-77',
    '505.505.505-05',
    'Pai'
),
(
    '777.777.777-77',
    '606.606.606-06',
    'Mãe'
),
(
    '999.999.999-99',
    '707.707.707-07',
    'Pai'
),
(
    '999.999.999-99',
    '808.808.808-08',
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