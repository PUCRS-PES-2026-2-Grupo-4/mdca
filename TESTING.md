# Teste da aplicação

Roteiro para testar o MDCA depois da instalação local ([INSTALL.md, seção 1](INSTALL.md#1-ambiente-local)). Ele percorre as funcionalidades principais dos dois módulos na ordem em que uma tela alimenta a outra: os cadastros da gestão aparecem no financeiro, e tudo o que muda aparece na auditoria.

O roteiro também é o script do vídeo de entrega, gravado em sequência com a instalação. Os tempos abaixo cabem em **20 minutos**, com folga.

| Parte | Documento | Tempo no vídeo |
|---|---|---|
| Clonar, subir e popular | [INSTALL.md, seção 1](INSTALL.md#1-ambiente-local) | 4:00 (o build leva de 3 a 10 min: corte ou acelere na edição) |
| [0. Preparação](#0-preparação) | Este | 1:00 |
| [1. Acesso](#1-acesso) | Este | 1:30 |
| [2. Módulo de gestão](#2-módulo-de-gestão) | Este | 4:30 |
| [3. Módulo financeiro](#3-módulo-financeiro) | Este | 6:00 |
| [4. Auditoria e saída](#4-auditoria-e-saída) | Este | 1:30 |
| **Total** | | **18:30** (folga de 1:30) |

| Módulo | Telas testadas | Serviços envolvidos |
|---|---|---|
| Acesso | Login, troca de módulo, tema, saída | `auth-service`, `frontend` |
| Gestão | Visão geral, Projetos, Educandos, Equipe, Atividades, Auditoria | `management-service` |
| Financeiro | Parceiros, Lançamentos (com anexo e recorrência), Pendências, Orçamento, Visão geral, Relatórios, Auditoria | `financial-service`, storage de anexos |

Cada passo traz o que fazer e o resultado **Esperado**. Os valores esperados valem para um banco recém-criado, com os passos feitos na ordem. Se algo não bater, veja [Problemas comuns](#6-problemas-comuns).

---

## 0. Preparação

⏱️ 1:00 · Terminal, na pasta do repositório, com a stack no ar (`make up`).

### 0.1 Conferir os serviços

```bash
curl http://localhost:8082/health; echo
curl http://localhost:8081/health; echo
curl http://localhost:8080/health; echo
```

**Esperado:** `{"status":"ok"}` no auth (8082) e no financeiro (8080), `{"status":"healthy",...}` na gestão (8081). Se algum falhar, espere alguns segundos (as migrações rodam na subida) e confira `make logs`.

### 0.2 Popular a gestão

```bash
make seed-management
```

**Esperado:** o log termina com `seed_applied`. A gestão passa a ter 4 projetos (Esporte e Cidadania, Reforço Escolar, Tecnologia para o Futuro, Arte e Cultura), educandos, equipe, financiadores e atividades de exemplo.

O seed roda **uma vez** por banco. Na segunda, falha com `duplicate key`.

### 0.3 Cadastrar as contas (caixas) dos projetos

Todo lançamento financeiro pertence a uma conta, e a conta pertence a um projeto. A aplicação ainda não tem tela para cadastrar contas, então elas entram direto no banco:

```bash
make db-shell
```

No `psql`, cole:

```sql
INSERT INTO accounts (project_id, name, number, bank, agency) VALUES
  (1, 'Caixa — Esporte e Cidadania',      '0001', 'Caixa interno', '0000'),
  (2, 'Caixa — Reforço Escolar',          '0002', 'Caixa interno', '0000'),
  (3, 'Caixa — Tecnologia para o Futuro', '0003', 'Caixa interno', '0000'),
  (4, 'Caixa — Arte e Cultura',           '0004', 'Caixa interno', '0000');
\q
```

**Esperado:** `INSERT 0 4`.

### 0.4 Separar os dados de teste

| Item | Valor |
|---|---|
| Aplicação | http://localhost:3000 |
| Login | `admin@example.com` / `change-me-admin` |
| Arquivo para anexo | Qualquer PDF, PNG ou JPG com até 5 MB (ex.: `comprovante.pdf`) |
| CPFs fictícios | `529.982.247-25` (educando), `111.444.777-35` (responsável), `123.456.789-09` (equipe) |

### Antes de gravar

- Ensaie o roteiro uma vez. Depois, zere o banco para os números do vídeo baterem com os deste guia: `make reset-database`, e repita 0.2 e 0.3.
- Navegador com zoom de 125% e terminal com fonte grande, para o texto ficar legível no vídeo.
- Deixe o arquivo de anexo numa pasta fácil de achar.

---

## 1. Acesso

⏱️ 1:30

| # | Passo | Esperado |
|---|---|---|
| 1.1 | Abra http://localhost:3000/financeiro/lancamentos sem estar logado. | O app redireciona para o login: telas internas exigem sessão. |
| 1.2 | Entre com `admin@example.com` e uma senha errada, escolha o módulo **Gestão de Projetos** e clique em **Acessar**. | Mensagem **Credenciais inválidas.** e nada é aberto. |
| 1.3 | Corrija a senha para `change-me-admin` e clique em **Acessar**. | Abre a **Visão geral** da gestão. O rodapé da barra lateral mostra `admin` e o e-mail. |
| 1.4 | No rodapé da barra lateral, clique no ícone de lua/sol. Depois, recarregue a página (F5). | O tema alterna entre claro e escuro e continua o mesmo depois de recarregar. |
| 1.5 | No rodapé, clique em **Ir para Financeiro** (ícone ⇄). Depois, clique de novo para voltar (**Ir para Projetos**). | Alterna entre os módulos sem pedir login. A cor da barra muda com o módulo (gestão em roxo, financeiro em verde). Fique na gestão. |

---

## 2. Módulo de gestão

⏱️ 4:30 · Cadastros da organização: projetos, educandos, equipe e atividades.

### 2.1 Visão geral

⏱️ 0:20

**Esperado:** os cards **Projetos ativos** (4), **Educandos** (3), **Equipe ativa** (4) e **Projetos concluídos** (0), e a lista de **Projetos em andamento** com os 4 projetos do seed.

### 2.2 Projetos

⏱️ 1:00

1. Abra **Projetos** e clique em **+ Novo Projeto**.
2. Clique em **Salvar** com o formulário vazio. **Esperado:** *Informe o nome do projeto.* e *Informe a data de início.*; nada é salvo.
3. Preencha e salve:

   | Campo | Valor |
   |---|---|
   | Nome do projeto | `Horta Comunitária` |
   | Tipo | `Projeto` |
   | Financiador | `Instituto Futuro Melhor` |
   | Data de início | data de hoje (`DD/MM/AAAA`) |
   | Data de fim | daqui a 6 meses |

   **Esperado:** aviso **Projeto criado.** e o projeto na lista, com 0 educandos.

4. Digite `Horta` em **Buscar por título**. **Esperado:** só o projeto novo aparece.
5. Clique no lápis da linha, mude a **Data de fim** para um mês depois e salve. **Esperado:** aviso **Projeto atualizado.** e a data nova na lista.

### 2.3 Educandos

⏱️ 1:15

1. Abra **Educandos** e clique em **+ Cadastrar**.
2. Preencha e salve:

   | Campo | Valor |
   |---|---|
   | Nome completo | `Joana Pereira` |
   | CPF | `529.982.247-25` |
   | Data de nascimento | `10/04/2014` |
   | Contato | `(51) 99999-0000` |
   | Status / Data de ingresso | deixe `Ativo` e a data de hoje |
   | Projetos | clique em `Horta Comunitária` |
   | Responsável | `Marta Pereira` |
   | CPF do responsável | `111.444.777-35` |
   | Parentesco | `Mãe` |

3. Digite `Joana` em **Buscar por nome**.

**Esperado:** Joana aparece sozinha na lista, com a idade calculada (**12 anos** em 2026), o projeto `Horta Comunitária`, a responsável e o status **Ativo**.

### 2.4 Equipe

⏱️ 0:45

1. Abra **Equipe** e clique em **+ Cadastrar**.
2. Nome `Paulo Mendes`, CPF `123.456.789-09`, e-mail `paulo@exemplo.com`, tipo **Voluntário** (as opções são CLT, PJ e Voluntário) e projeto `Horta Comunitária`. **Salvar**.

**Esperado:** aviso **Membro cadastrado.** e Paulo na lista como **Voluntário**.

### 2.5 Atividades

⏱️ 1:10

1. Abra **Atividades** e clique em **+ Nova Atividade**.
2. Título `Mutirão de plantio`, data e hora de amanhã às 09:00 (`DD/MM/AAAA HH:MM`), projeto `Horta Comunitária`. **Salvar**.
3. Clique na seta (›) da linha da atividade para mostrar os participantes e em **+ Adicionar participante**.

   **Esperado:** a lista **Educando do projeto** traz só os educandos ativos do projeto da atividade, ou seja, a Joana. É a ligação entre os cadastros: projeto → educando → atividade.

4. Escolha a Joana, clique em **Adicionar** e marque **Presente**.

**Esperado:** Joana no painel de participantes com **Presente** destacado, e a coluna **Presença** da atividade em **1/1**.

---

## 3. Módulo financeiro

⏱️ 6:00 · Clique em **Ir para Financeiro** no rodapé da barra lateral.

O financeiro usa os projetos da gestão: o `Horta Comunitária` da seção 2 já aparece nas listas. Os lançamentos abaixo usam o projeto **Esporte e Cidadania**, que tem conta cadastrada na seção 0.3.

### 3.1 Visão geral (antes)

⏱️ 0:10

**Esperado:** tudo zerado (**Resultado + R$ 0,00**, *Nenhum orçamento cadastrado.*). Os passos seguintes preenchem esta tela, que é conferida de novo na seção 3.6.

### 3.2 Parceiros

⏱️ 0:30

Abra **Parceiros**, clique em **+ Novo Parceiro**, informe o nome `Instituto Bom Futuro` e salve.

**Esperado:** aviso **Parceiro criado.** e o parceiro na lista, com **Total contribuído** de R$ 0,00.

### 3.3 Lançamentos

⏱️ 2:00

**Entrada paga, com categoria nova e anexo**

1. Abra **Lançamentos** e clique em **+ Novo lançamento**.
2. Preencha:

   | Campo | Valor |
   |---|---|
   | Tipo | **↑ Entrada** |
   | Descrição | `Doação — Instituto Bom Futuro` |
   | Valor | `5000,00` |
   | Data | data de hoje |
   | Categoria | **+ Cadastrar nova categoria** → digite `Doações` → **Cadastrar** |
   | Projeto | `Esporte e Cidadania` |
   | Conta / Caixa | `Caixa — Esporte e Cidadania` |
   | Status | `Pago` |
   | Doador / Parceiro | `Instituto Bom Futuro` |
   | Anexos | o arquivo da seção 0.4 |

3. **Salvar**. **Esperado:** aviso **Lançamento criado.**, o lançamento na lista do mês com o selo **Pago**, e os cards **Saldo do mês** e **Entradas pagas** em R$ 5.000,00.
4. Clique no lançamento. **Esperado:** **Detalhes do lançamento** com todos os campos e o anexo em **Anexos**. Clique em **Abrir**: o arquivo abre numa aba nova.

**Saída pendente e recorrente**

5. Clique em **+ Novo lançamento** e preencha:

   | Campo | Valor |
   |---|---|
   | Tipo | **↓ Saída** |
   | Descrição | `Transporte dos atletas` |
   | Valor | `800,00` |
   | Data | data de hoje |
   | Categoria | **+ Cadastrar nova categoria** → `Transporte` → **Cadastrar** |
   | Projeto | deixe o que vier (`Horta Comunitária`) por enquanto |
   | Conta / Caixa | `Caixa — Esporte e Cidadania` |
   | Status | `Pendente` |
   | Transação recorrente | ligado; Frequência `Mensal`; Termina `Após N ocorrências`; Ocorrências `3` |

6. **Salvar**. **Esperado:** o lançamento **não** é salvo e aparece *Não foi possível salvar: Conta 1 não pertence ao projeto 5.* O financeiro não aceita uma conta de outro projeto.
7. Troque o **Projeto** para `Esporte e Cidadania` e salve de novo. **Esperado:** aviso **Lançamento criado.**, a saída na lista com o selo **Pendente** e a marca de recorrente, e o card **Pendentes** em R$ 800,00.

### 3.4 Pendências

⏱️ 1:00

1. Abra **Pendências** (período padrão: **30 dias**).

   **Esperado:** cards **Saldo atual (pago)** + R$ 5.000,00, **A pagar** − R$ 800,00 e **Saldo projetado – 30d** + R$ 3.400,00 (a ocorrência de hoje e a do mês que vem). O gráfico **Projeção do saldo** desce nessas datas. Na lista, `Transporte dos atletas` aparece no grupo **Hoje**.

2. Clique em **Exportar .ics**. **Esperado:** baixa um arquivo de calendário com os vencimentos, que pode ser importado no Google Agenda ou no Outlook.
3. Clique em **Marcar como pago** na saída. **Esperado:** **Saldo atual (pago)** cai para + R$ 4.200,00, e a lista passa a mostrar a próxima ocorrência, com vencimento daqui a um mês.

### 3.5 Orçamento

⏱️ 0:45

1. Abra **Orçamento** e clique em **+ Novo orçamento**.
2. Projeto `Esporte e Cidadania`, valor `500`, período `Mensal`. **Salvar Orçamento**.

**Esperado:** aviso **Orçamento criado.** e o card do projeto com o selo **Atenção**: **Realizado** R$ 800, **Disponível** − R$ 300 (o gasto passou do orçamento fixo de R$ 500), e **Receitas** + R$ 5.000, **Despesas** − R$ 800 e **Saldo** + R$ 4.200.

### 3.6 Visão geral (depois)

⏱️ 0:30

Abra **Visão Geral**.

**Esperado:** o mês atual reflete tudo o que foi feito:

| Bloco | Valor |
|---|---|
| Resultado | + R$ 4.200,00 |
| Entradas / Saídas | R$ 5.000,00 / R$ 800,00 |
| Últimos lançamentos | as duas transações, e *1 lançamentos recorrentes ativos* |
| Próximos vencimentos | a próxima ocorrência do transporte |
| Orçamento | Esporte e Cidadania: R$ 800,00 de R$ 500,00 · 160% |
| Gastos por categoria / Fontes de receita | Transporte 100% / Doações 100% |
| Resultado por projeto | Esporte e Cidadania: receitas R$ 5.000,00, despesas R$ 800,00 |

### 3.7 Relatórios

⏱️ 1:00

O relatório é um assistente de três etapas.

1. Abra **Relatórios**. Em **Critérios**, troque **De** e **Até** para o primeiro e o último dia do mês atual (`dd/mm/aaaa`). A tela abre com um período fixo, que não é o mês atual. Deixe o status **Pago**, já marcado, e clique em **Próximo →**.
2. Em **Colunas**, desmarque **Tipo** e use a seta ↑ para subir **Valor**. **Próximo →**.
3. Em **Formato**, escolha **CSV**. **Esperado:** a prévia mostra *2 de 2 lançamentos · total R$ 5.800,00*, sem a coluna Tipo e com Valor na posição nova.
4. Clique em **⬇ Exportar**. **Esperado:** baixa um `.csv` igual à prévia. Repita com **.xlsx** para abrir no Excel ou no LibreOffice. PDF ainda não está disponível.

---

## 4. Auditoria e saída

⏱️ 1:30

| # | Passo | Esperado |
|---|---|---|
| 4.1 | No financeiro, abra **Auditoria**. | 4 registros: **Criado (3)** e **Pago (1)**, todos feitos por `admin`, com data e hora. |
| 4.2 | Clique em **Ver detalhes ›** no registro **Pago**. | **Detalhe do registro**, em **O que mudou**: o campo **Data** foi de hoje para daqui a um mês. A recorrência avançou para a próxima ocorrência; o pagamento virou um lançamento próprio (o outro **Criado** do transporte). |
| 4.3 | Clique em **Ir para Projetos**, abra **Auditoria** da gestão e busque `Horta`. | O projeto **Criado** e **Editado** (detalhe: *Data de término*), e as participações da Joana e do Paulo no projeto. |
| 4.4 | Clique em **Sair da conta**, no rodapé da barra lateral. | Volta para o login. |
| 4.5 | Use o botão **Voltar** do navegador. | O app não reabre a tela interna: mostra o login de novo. |

---

## 5. Testes automatizados (fora do vídeo)

Além do roteiro manual, cada serviço tem testes automatizados, que não precisam da stack no ar.

| Serviço | Requisitos | Comando |
|---|---|---|
| `auth-service` | Go 1.26 | `cd services/auth-service && go test ./...` |
| `financial-service` | Go 1.26 | `cd services/financial-service && go test ./...` |
| `management-service` | Python 3.11 + `uv` | `cd services/management-service && uv run pytest` |
| `frontend` | Node 24 (`npm install` na raiz) | `cd services/frontend && npm run test` |

---

## 6. Problemas comuns

| Sintoma | Causa | Correção |
|---|---|---|
| **Conta / Caixa** vazia no formulário de lançamento | Contas não cadastradas | Seção 0.3 |
| *Não foi possível salvar: Conta N não pertence ao projeto M.* | A conta escolhida é de outro projeto | Escolha a conta com o nome do projeto |
| Nenhum projeto na gestão nem no financeiro | O seed não rodou | `make seed-management` |
| `make seed-management` falha com `duplicate key` | O seed já rodou neste banco | Nada a fazer; para recomeçar do zero, `make reset-database` e a seção 0 inteira |
| Valores diferentes dos deste guia | Banco com dados de um ensaio anterior | `make reset-database` e a seção 0 inteira |
| Login falha com o admin padrão | O admin só é criado com a tabela de usuários vazia | `make reset-database` |
| Anexo recusado: *Tipo não aceito* ou *Arquivo maior que 5 MB* | Validação do upload | Use PDF, PNG ou JPG com até 5 MB |
| Anexo salvo, mas **Abrir** não carrega | Storage fora do ar | `make ps`; o console do storage fica em http://localhost:9001 |
| Relatório sai vazio | Período padrão da tela | Troque **De** e **Até** para o mês atual (seção 3.7) |
| Tela com *Não foi possível carregar…* | Um serviço caiu | `make logs` e procure o serviço da tela (gestão → `management-service`, financeiro → `financial-service`) |
