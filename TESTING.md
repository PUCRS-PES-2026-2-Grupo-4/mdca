# Teste da aplicação

Este guia mostra como testar o MDCA depois de instalado ([INSTALL.md, seção 1](INSTALL.md#1-ambiente-local)). É o mesmo roteiro seguido no vídeo de entrega, logo depois da instalação.

A ideia é usar o sistema como uma organização usaria no dia a dia. Primeiro, cadastramos um projeto e as pessoas envolvidas nele. Depois, registramos o dinheiro que entra e sai desse projeto. No fim, conferimos que o sistema guardou quem fez cada coisa.

## O que vai acontecer

0. **[Preparação](#0-preparação):** conferir que os serviços estão no ar e carregar os dados de exemplo.
1. **[Acesso](#1-acesso):** tentar abrir uma tela sem login, errar a senha, entrar, trocar o tema e alternar entre os dois módulos.
2. **[Gestão](#2-módulo-de-gestão):** criar o projeto *Horta Comunitária*, cadastrar a educanda Joana e o voluntário Paulo, e marcar a presença da Joana no *Mutirão de plantio*.
3. **[Financeiro](#3-módulo-financeiro):** cadastrar o caixa do projeto e um parceiro, e registrar uma doação de R$ 5.000 com comprovante. Lançar uma despesa mensal de transporte e pagá-la pela tela de pendências. Criar um orçamento, ver tudo no painel e exportar um relatório.
4. **[Auditoria e saída](#4-auditoria-e-saída):** ver o histórico de quem fez o quê e sair do sistema.

No final há os [testes automatizados](#5-testes-automatizados) e uma lista de [problemas comuns](#6-problemas-comuns).

Cada passo diz o que fazer e o que deve aparecer na tela (**Esperado**). Os valores esperados valem quando o banco começa vazio e os passos são feitos na ordem.

---

## 0. Preparação

Tudo nesta seção é feito no terminal, na pasta do repositório, com a aplicação no ar (`make up`).

### 0.1 Conferir os serviços

```bash
curl http://localhost:8082/health; echo
curl http://localhost:8081/health; echo
curl http://localhost:8080/health; echo
```

**Esperado:** `{"status":"ok"}` no auth (8082) e no financeiro (8080), `{"status":"healthy",...}` na gestão (8081). Se algum falhar, espere alguns segundos (as migrações rodam na subida) e confira `make logs`.

### 0.2 Carregar os dados de exemplo

```bash
make seed-management
```

**Esperado:** a última linha mostra `seed_applied`. A gestão passa a ter 4 projetos (Esporte e Cidadania, Reforço Escolar, Tecnologia para o Futuro, Arte e Cultura), educandos, equipe, financiadores e atividades de exemplo.

Esse comando só pode ser rodado **uma vez** por banco. Se rodar de novo, ele falha com `duplicate key`, e está tudo bem: os dados já estão lá.

### 0.3 Ter à mão os dados de teste

| Item | Valor |
|---|---|
| Aplicação | http://localhost:3000 |
| Login | `admin@example.com` / `change-me-admin` |
| Arquivo para anexo | Qualquer PDF, PNG ou JPG com até 5 MB (ex.: `comprovante.pdf`) |
| CPFs fictícios | `529.982.247-25` (educando), `111.444.777-35` (responsável), `123.456.789-09` (equipe) |

### Antes de gravar

- Ensaie o roteiro uma vez. Depois, zere o banco para os números do vídeo baterem com os deste guia: `make reset-database`, e repita a seção 0.2.
- Navegador com zoom de 125% e terminal com fonte grande, para o texto ficar legível no vídeo.
- Deixe o arquivo de anexo numa pasta fácil de achar.

---

## 1. Acesso

Aqui mostramos que só entra quem tem login e como navegar entre os dois módulos do sistema.

| # | Passo | Esperado |
|---|---|---|
| 1.1 | Abra http://localhost:3000/financeiro/lancamentos sem estar logado. | O app redireciona para o login: telas internas exigem sessão. |
| 1.2 | Entre com `admin@example.com` e uma senha errada, escolha o módulo **Gestão de Projetos** e clique em **Acessar**. | Mensagem **Credenciais inválidas.** e nada é aberto. |
| 1.3 | Corrija a senha para `change-me-admin` e clique em **Acessar**. | Abre a **Visão geral** da gestão. O rodapé da barra lateral mostra `admin` e o e-mail. |
| 1.4 | No rodapé da barra lateral, clique no ícone de lua/sol. Depois, recarregue a página (F5). | O tema alterna entre claro e escuro e continua o mesmo depois de recarregar. |
| 1.5 | No rodapé, clique em **Ir para Financeiro** (ícone ⇄). Depois, clique de novo para voltar (**Ir para Projetos**). | Alterna entre os módulos sem pedir login. A cor da barra muda com o módulo (gestão em roxo, financeiro em verde). Fique na gestão. |

---

## 2. Módulo de gestão

Aqui ficam os cadastros da organização: projetos, educandos, equipe e atividades.

### 2.1 Visão geral

**Esperado:** os cards **Projetos ativos** (4), **Educandos** (3), **Equipe ativa** (4) e **Projetos concluídos** (0), e a lista de **Projetos em andamento** com os 4 projetos de exemplo.

### 2.2 Projetos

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

1. Abra **Equipe** e clique em **+ Cadastrar**.
2. Nome `Paulo Mendes`, CPF `123.456.789-09`, e-mail `paulo@exemplo.com`, tipo **Voluntário** (as opções são CLT, PJ e Voluntário) e projeto `Horta Comunitária`. **Salvar**.

**Esperado:** aviso **Membro cadastrado.** e Paulo na lista como **Voluntário**.

### 2.5 Atividades

1. Abra **Atividades** e clique em **+ Nova Atividade**.
2. Título `Mutirão de plantio`, data e hora de amanhã às 09:00 (`DD/MM/AAAA HH:MM`), projeto `Horta Comunitária`. **Salvar**.
3. Clique na seta (›) da linha da atividade para mostrar os participantes e em **+ Adicionar participante**.

   **Esperado:** a lista **Educando do projeto** traz só os educandos ativos do projeto da atividade, ou seja, a Joana. É a ligação entre os cadastros: projeto → educando → atividade.

4. Escolha a Joana, clique em **Adicionar** e marque **Presente**.

**Esperado:** Joana no painel de participantes com **Presente** destacado, e a coluna **Presença** da atividade em **1/1**.

---

## 3. Módulo financeiro

Clique em **Ir para Financeiro** no rodapé da barra lateral.

O financeiro usa os projetos da gestão: o `Horta Comunitária` da seção 2 já aparece nas listas. Os lançamentos abaixo usam o projeto **Esporte e Cidadania**, cujo caixa é cadastrado na seção 3.2.

### 3.1 Visão geral (antes)

**Esperado:** tudo zerado (**Resultado + R$ 0,00**, *Nenhum orçamento cadastrado.*). Os passos seguintes preenchem esta tela, que é conferida de novo na seção 3.7.

### 3.2 Contas

Todo dinheiro que entra ou sai fica numa conta (um banco ou um caixa), e cada conta é de um projeto. Numa instalação nova não há nenhuma, então este é o primeiro cadastro do financeiro.

1. Abra **Contas**. **Esperado:** *Nenhuma conta cadastrada. Cadastre uma para poder registrar lançamentos.*
2. Clique em **+ Nova conta** e depois em **Salvar** sem preencher nada. **Esperado:** cada campo obrigatório mostra o que falta (ex.: *Escolha o projeto da conta.*); nada é salvo.
3. Preencha e salve:

   | Campo | Valor |
   |---|---|
   | Projeto | `Esporte e Cidadania` |
   | Nome da conta | `Caixa — Esporte e Cidadania` |
   | Banco | `Caixa interno` |
   | Agência | `0000` |
   | Número | `0001` |

   **Esperado:** aviso **Conta criada.** e a conta na lista, com o projeto, o banco, a agência e o número.

### 3.3 Parceiros

Abra **Parceiros**, clique em **+ Novo Parceiro**, informe o nome `Instituto Bom Futuro` e salve.

**Esperado:** aviso **Parceiro criado.** e o parceiro na lista, com **Total contribuído** de R$ 0,00.

### 3.4 Lançamentos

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
   | Anexos | o arquivo da seção 0.3 |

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

6. **Salvar**. Deixamos o projeto errado de propósito, para ver a validação. **Esperado:** o lançamento **não** é salvo e aparece *Não foi possível salvar: Conta 1 não pertence ao projeto 5.* O sistema não deixa usar o caixa de um projeto em outro.
7. Troque o **Projeto** para `Esporte e Cidadania` e salve de novo. **Esperado:** aviso **Lançamento criado.**, a saída na lista com o selo **Pendente** e a marca de recorrente, e o card **Pendentes** em R$ 800,00.

### 3.5 Pendências

1. Abra **Pendências** (período padrão: **30 dias**).

   **Esperado:** cards **Saldo atual (pago)** + R$ 5.000,00, **A pagar** − R$ 800,00 e **Saldo projetado – 30d** + R$ 3.400,00 (a ocorrência de hoje e a do mês que vem). O gráfico **Projeção do saldo** desce nessas datas. Na lista, `Transporte dos atletas` aparece no grupo **Hoje**.

2. Clique em **Exportar .ics**. **Esperado:** baixa um arquivo de calendário com os vencimentos, que pode ser importado no Google Agenda ou no Outlook.
3. Clique em **Marcar como pago** na saída. **Esperado:** **Saldo atual (pago)** cai para + R$ 4.200,00, e a lista passa a mostrar a próxima ocorrência, com vencimento daqui a um mês.

### 3.6 Orçamento

1. Abra **Orçamento** e clique em **+ Novo orçamento**.
2. Projeto `Esporte e Cidadania`, valor `500`, período `Mensal`. **Salvar Orçamento**.

**Esperado:** aviso **Orçamento criado.** e o card do projeto com o selo **Atenção**: **Realizado** R$ 800, **Disponível** − R$ 300 (o gasto passou do orçamento fixo de R$ 500), e **Receitas** + R$ 5.000, **Despesas** − R$ 800 e **Saldo** + R$ 4.200.

### 3.7 Visão geral (depois)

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

### 3.8 Relatórios

O relatório é um assistente de três etapas.

1. Abra **Relatórios**. Em **Critérios**, troque **De** e **Até** para o primeiro e o último dia do mês atual (`dd/mm/aaaa`). A tela abre com um período fixo, que não é o mês atual. Deixe o status **Pago**, já marcado, e clique em **Próximo →**.
2. Em **Colunas**, desmarque **Tipo** e use a seta ↑ para subir **Valor**. **Próximo →**.
3. Em **Formato**, escolha **CSV**. **Esperado:** a prévia mostra *2 de 2 lançamentos · total R$ 5.800,00*, sem a coluna Tipo e com Valor na posição nova.
4. Clique em **⬇ Exportar**. **Esperado:** baixa um `.csv` igual à prévia. Repita com **.xlsx** para abrir no Excel ou no LibreOffice. PDF ainda não está disponível.

---

## 4. Auditoria e saída

Por fim, conferimos que o sistema registrou tudo o que fizemos, e saímos.

| # | Passo | Esperado |
|---|---|---|
| 4.1 | No financeiro, abra **Auditoria**. | 4 registros: **Criado (3)** e **Pago (1)**, todos feitos por `admin`, com data e hora. |
| 4.2 | Clique em **Ver detalhes ›** no registro **Pago**. | Em **O que mudou**, o campo **Data** passou de hoje para daqui a um mês: a despesa mensal avançou para o próximo vencimento. O pagamento de hoje ficou guardado como um lançamento separado (é o outro registro **Criado** do transporte). |
| 4.3 | Clique em **Ir para Projetos**, abra **Auditoria** da gestão e busque `Horta`. | O projeto **Criado** e **Editado** (detalhe: *Data de término*), e as participações da Joana e do Paulo no projeto. |
| 4.4 | Clique em **Sair da conta**, no rodapé da barra lateral. | Volta para o login. |
| 4.5 | Use o botão **Voltar** do navegador. | O app não reabre a tela interna: mostra o login de novo. |

---

## 5. Testes automatizados

Além do roteiro manual, cada serviço tem testes automatizados. Eles não precisam da aplicação rodando.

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
| **Conta / Caixa** vazia no formulário de lançamento | Nenhuma conta cadastrada | Cadastre na tela **Contas** (seção 3.2) |
| *Não foi possível salvar: Conta N não pertence ao projeto M.* | A conta escolhida é de outro projeto | Escolha a conta do mesmo projeto do lançamento |
| Nenhum projeto na gestão nem no financeiro | Os dados de exemplo não foram carregados | `make seed-management` |
| `make seed-management` falha com `duplicate key` | Os dados de exemplo já foram carregados neste banco | Nada a fazer; para recomeçar do zero, `make reset-database` e a seção 0 inteira |
| Valores diferentes dos deste guia | Banco com dados de um ensaio anterior | `make reset-database` e a seção 0 inteira |
| Login falha com o admin padrão | O admin só é criado com a tabela de usuários vazia | `make reset-database` |
| Anexo recusado: *Tipo não aceito* ou *Arquivo maior que 5 MB* | Validação do upload | Use PDF, PNG ou JPG com até 5 MB |
| Anexo salvo, mas **Abrir** não carrega | Storage fora do ar | `make ps`; o console do storage fica em http://localhost:9001 |
| Relatório sai vazio | Período padrão da tela | Troque **De** e **Até** para o mês atual (seção 3.8) |
| Tela com *Não foi possível carregar…* | Um serviço caiu | `make logs` e procure o serviço da tela (gestão → `management-service`, financeiro → `financial-service`) |
