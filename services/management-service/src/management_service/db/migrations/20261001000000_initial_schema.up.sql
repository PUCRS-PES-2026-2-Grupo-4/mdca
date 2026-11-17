-- ==========================================
-- TABELAS PRINCIPAIS E HERANÇAS
-- ==========================================

CREATE TABLE IF NOT EXISTS pessoa (
    cpf VARCHAR(14) PRIMARY KEY,
    nascimento DATE,
    raca VARCHAR(50),
    estado_civil VARCHAR(50),
    nome VARCHAR(100),
    sexo VARCHAR(20),
    telefone_fixo VARCHAR(20),
    celular VARCHAR(20),
    email VARCHAR(100),
    identidade_rg VARCHAR(20),
    identidade_emissao DATE,
    identidade_orgao VARCHAR(20),
    pis VARCHAR(20),
    endereco_cep VARCHAR(10),
    endereco_bairro VARCHAR(100),
    endereco_numero VARCHAR(10),
    nome_pai VARCHAR(100),
    nome_mae VARCHAR(100),
    escolaridade_nivel VARCHAR(50),
    escolaridade_instituicao VARCHAR(100),
    escolaridade_curso VARCHAR(100)
);

CREATE TABLE IF NOT EXISTS funcionario (
    cpf VARCHAR(14) PRIMARY KEY,
    cnpj VARCHAR(18),
    ctps VARCHAR(30),
    FOREIGN KEY (cpf) REFERENCES pessoa(cpf)
);

CREATE TABLE IF NOT EXISTS educando (
    cpf VARCHAR(14) PRIMARY KEY,
    situacao_socioeconomica VARCHAR(40),
    num_pessoas_familia INT,
    renda_familiar DECIMAL(10,2),
    programa_transferencia VARCHAR(100),
    tipo_moradia VARCHAR(50),
    motivo_ingresso VARCHAR(255),
    FOREIGN KEY (cpf) REFERENCES pessoa(cpf)
);

CREATE TABLE IF NOT EXISTS educando_doenca_cronica (
    id SERIAL PRIMARY KEY,
    educando_cpf VARCHAR(14),
    nome_doenca VARCHAR(100),
    medicamento_continuo VARCHAR(255),
    observacoes TEXT,
    FOREIGN KEY (educando_cpf) REFERENCES educando(cpf)
);

CREATE TABLE IF NOT EXISTS responsavel (
    cpf VARCHAR(14) PRIMARY KEY,
    nome VARCHAR(100),
    rg VARCHAR(20),
    profissao VARCHAR(100),
    tipo_trabalho VARCHAR(100),
    local_trabalho VARCHAR(100),
    telefone_trabalho VARCHAR(20),
    escolaridade VARCHAR(100)
);

-- ==========================================
-- ENTIDADES DE PROJETO E ATIVIDADES
-- ==========================================

CREATE TABLE IF NOT EXISTS financiador (
    cnpj VARCHAR(18) PRIMARY KEY,
    representante VARCHAR(100),
    telefone VARCHAR(20),
    nome VARCHAR(100),
    endereco_cep VARCHAR(10),
    endereco_bairro VARCHAR(100),
    endereco_numero VARCHAR(10)
);

CREATE TABLE IF NOT EXISTS projeto (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(100),
    data_inicio DATE,
    data_fim DATE,
    tipo VARCHAR(50),
    financiador_cnpj VARCHAR(18),
    FOREIGN KEY (financiador_cnpj) REFERENCES financiador(cnpj)
);

CREATE TABLE IF NOT EXISTS atividade (
    id SERIAL PRIMARY KEY,
    titulo VARCHAR(100),
    data_hora TIMESTAMP,
    projeto_id INT,
    FOREIGN KEY (projeto_id) REFERENCES projeto(id)
);

-- ==========================================
-- TABELAS DE RELACIONAMENTO
-- ==========================================

CREATE TABLE IF NOT EXISTS participacao_pessoa_atividade (
    pessoa_cpf VARCHAR(14),
    atividade_id INT,
    presenca BOOLEAN,
    PRIMARY KEY (pessoa_cpf, atividade_id),
    FOREIGN KEY (pessoa_cpf) REFERENCES pessoa(cpf),
    FOREIGN KEY (atividade_id) REFERENCES atividade(id)
);

CREATE TABLE IF NOT EXISTS participacao_pessoa_projeto (
    pessoa_cpf VARCHAR(14),
    projeto_id INT,
    PRIMARY KEY (pessoa_cpf, projeto_id),
    FOREIGN KEY (pessoa_cpf) REFERENCES pessoa(cpf),
    FOREIGN KEY (projeto_id) REFERENCES projeto(id)
);

CREATE TABLE IF NOT EXISTS responsabilidade (
    educando_cpf VARCHAR(14),
    responsavel_cpf VARCHAR(14),
    vinculo VARCHAR(50),
    PRIMARY KEY (educando_cpf, responsavel_cpf),
    FOREIGN KEY (educando_cpf) REFERENCES educando(cpf),
    FOREIGN KEY (responsavel_cpf) REFERENCES responsavel(cpf)
);
