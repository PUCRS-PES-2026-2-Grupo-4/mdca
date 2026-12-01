# Teste da aplicação

Este guia percorre as principais funcionalidades do MDCA depois da instalação ([INSTALL.md, seção 1](INSTALL.md#1-ambiente-local-de-desenvolvimento)), na ordem em que uma organização social as usaria no dia a dia:

1. cadastrar um projeto e as pessoas envolvidas nele;
2. registrar o dinheiro que entra e sai desse projeto e acompanhar o que ainda vai vencer;
3. conferir que o sistema guardou quem fez cada alteração.

Cada passo diz o que fazer e o que aparece na tela (**Esperado**). Os valores valem para um banco que começa só com os dados de exemplo da seção 0.2, com os passos feitos na ordem.

## Sumário

0. **[Preparação](#0-preparação):** subir os dados de exemplo.
1. **[Acesso](#1-acesso):** login, tema e troca entre os dois módulos.
2. **[Gestão](#2-módulo-de-gestão):** projeto, financiadores, educanda, voluntário e uma atividade com presença.
3. **[Financeiro](#3-módulo-financeiro):** conta, parceiro, uma doação com comprovante, uma despesa mensal paga pelas pendências, orçamento, painel e relatório.
4. **[Auditoria](#4-auditoria):** o histórico de quem fez o quê.
5. **[Testes automatizados](#5-testes-automatizados)** de cada serviço.
6. **[Problemas comuns](#6-problemas-comuns).**

---

## 0. Preparação

Os comandos desta seção rodam no terminal, na pasta do repositório, com a aplicação no ar (`make up`).

### 0.1 Conferir os serviços

```bash
curl http://localhost:8082/health; echo
curl http://localhost:8081/health; echo
curl http://localhost:8080/health; echo
```

**Esperado:** `{"status":"ok"}` no auth (8082) e no financeiro (8080), e `{"status":"healthy",...}` na gestão (8081). Se algum falhar, espere alguns segundos (as migrações rodam na subida) e confira `make logs`.

### 0.2 Começar de um banco limpo com os dados de exemplo

```bash
make reset-database
make seed-management
make seed-financial
```

O primeiro comando apaga todos os dados e recria as tabelas. O segundo carrega os dados de exemplo da gestão, e o terceiro, os do financeiro, que usam os projetos da gestão (por isso vêm nessa ordem).

**Esperado:**

- O `make seed-management` termina com `seed_applied`. A gestão passa a ter 4 projetos (Esporte e Cidadania, Reforço Escolar, Tecnologia para o Futuro, Arte e Cultura), educandos, equipe, financiadores e atividades.
- O `make seed-financial` termina com `seed_financeiro_aplicado`. O financeiro passa a ter contas, categorias, parceiros, lançamentos e orçamentos nesses 4 projetos, com datas relativas ao dia em que o comando roda.

### 0.3 Dados usados no roteiro

| Item | Valor |
|---|---|
| Aplicação | http://localhost:3000 |
| Login | `admin@example.com` / `change-me-admin` |
| Arquivo para anexo | Qualquer PDF, PNG ou JPG com até 5 MB (ex.: `comprovante.pdf`) |
| CPFs fictícios | `529.982.247-25` (educanda), `111.444.777-35` (responsável), `123.456.789-09` (voluntário) |

---

## 1. Acesso

O MDCA tem dois módulos, **Gestão de Projetos** e **Gestão Financeira**, com um único login. Só usuários logados abrem as telas internas.

| # | Passo | Esperado |
|---|---|---|
| 1.1 | Abra http://localhost:3000/financeiro/lancamentos sem estar logado. | O app leva para o login: as telas internas exigem sessão. |
| 1.2 | Entre com `admin@example.com` / `change-me-admin`, escolha o módulo **Gestão de Projetos** e clique em **Acessar**. | Abre a **Visão geral** da gestão. O rodapé da barra lateral mostra `admin` e o e-mail. |
| 1.3 | No rodapé da barra lateral, clique no ícone de lua/sol. | O tema alterna entre claro e escuro, e a escolha fica salva para a próxima vez. |
| 1.4 | No rodapé, clique em **Ir para Financeiro** (ícone ⇄) e depois em **Ir para Projetos**. | Troca de módulo sem pedir login de novo. A cor da barra mostra o módulo: roxo na gestão, verde no financeiro. Continue na gestão. |

---

## 2. Módulo de gestão

A gestão organiza os projetos sociais e as pessoas ligadas a eles: quem financia, quem é atendido (educandos), quem trabalha (equipe) e o que acontece em cada projeto (atividades, com presença).

### 2.1 Visão geral

O painel resume a organização num olhar.

**Esperado:** os cards **Projetos ativos** (4), **Educandos** (3), **Equipe ativa** (4) e **Projetos concluídos** (0), e a lista de **Projetos em andamento** com os 4 projetos de exemplo.

### 2.2 Projetos

Todo o resto do sistema gira em torno do projeto: as pessoas, as atividades e o dinheiro são sempre de um projeto.

1. Abra **Projetos**, clique em **+ Novo Projeto**, preencha e salve:

   | Campo | Valor |
   |---|---|
   | Nome do projeto | `Horta Comunitária` |
   | Tipo | `Projeto` |
   | Financiador | `Instituto Futuro Melhor` |
   | Data de início | data de hoje (`DD/MM/AAAA`) |
   | Data de fim | daqui a 6 meses |

   **Esperado:** aviso **Projeto criado.** e o projeto na lista, com 0 educandos.

2. Digite `Horta` em **Buscar por título**. **Esperado:** só o projeto novo aparece.
3. Clique no lápis da linha, mude a **Data de fim** para um mês depois e salve. **Esperado:** aviso **Projeto atualizado.** e a data nova na lista.

### 2.3 Financiadores

Os financiadores são as instituições que bancam os projetos. A tela mostra, para cada um, os contatos e os projetos que ele financia.

1. Abra **Financiadores**. **Esperado:** os 3 financiadores de exemplo (Empresa Social RS, Fundação Educação para Todos e Instituto Futuro Melhor), com CNPJ, representante, telefone e a quantidade de projetos. **Instituto Futuro Melhor** aparece com 3 projetos: os 2 de exemplo e a `Horta Comunitária`.
2. Clique na seta (›) da linha do **Instituto Futuro Melhor**. **Esperado:** a linha abre com **Contato**, **Endereço** e **Projetos financiados**, que inclui `Horta Comunitária`.

### 2.4 Educandos

Os educandos são as crianças e os adolescentes atendidos. O cadastro guarda o responsável, os projetos de que participam e, opcionalmente, dados pessoais, documentos e a situação socioeconômica da família.

1. Abra **Educandos**, clique em **+ Cadastrar**, preencha e salve:

   | Campo | Valor |
   |---|---|
   | Nome completo | `Joana Pereira` |
   | CPF | `529.982.247-25` |
   | Data de nascimento | `10/04/2014` |
   | Contato | `(51) 99999-0000` |
   | Status / Data de ingresso | deixe `Ativo` e a data de hoje |
   | Projetos | clique em `Horta Comunitária` |
   | Responsável → Nome | `Marta Pereira` |
   | Responsável → CPF | `111.444.777-35` |
   | Responsável → Parentesco | `Mãe` |

   As seções recolhidas do formulário (*Mais dados do responsável*, *Situação socioeconômica*, *Dados pessoais*, *Documentos*, *Endereço e telefone fixo* e *Escolaridade*) são opcionais e podem ficar fechadas.

   **Esperado:** aviso **Educando cadastrado.**

2. Digite `Joana` em **Buscar por nome**. **Esperado:** Joana aparece sozinha na lista, com a idade calculada a partir da data de nascimento, o projeto, a responsável e o status **Ativo**.
3. Clique na seta (›) da linha da Joana. **Esperado:** a linha abre com todos os dados do cadastro, em seções (**Cadastro**, **Responsável**, **Situação socioeconômica**, **Dados pessoais**, **Contato e endereço**, **Documentos** e **Escolaridade**). Os campos não preenchidos aparecem como —.

### 2.5 Equipe

A equipe reúne quem trabalha nos projetos, com o tipo de vínculo: CLT, PJ ou voluntário.

1. Abra **Equipe**, clique em **+ Cadastrar** e preencha: nome `Paulo Mendes`, CPF `123.456.789-09`, e-mail `paulo@exemplo.com`, tipo **Voluntário** e projeto `Horta Comunitária`. **Salvar**.

**Esperado:** aviso **Membro cadastrado.** e Paulo na lista como **Voluntário**.

### 2.6 Atividades

As atividades são os encontros de cada projeto. A chamada usa os educandos daquele projeto, o que liga os cadastros: projeto → educando → atividade.

1. Abra **Atividades**, clique em **+ Nova Atividade** e preencha: título `Mutirão de plantio`, data e hora de amanhã às 09:00 (`DD/MM/AAAA HH:MM`) e projeto `Horta Comunitária`. **Salvar**. **Esperado:** aviso **Atividade criada.** e a atividade na lista, com **Presença** 0/0.
2. Clique na seta (›) da linha da atividade e em **+ Adicionar participante**. **Esperado:** a lista **Educando do projeto** traz só os educandos ativos da Horta, ou seja, a Joana.
3. Escolha a Joana, clique em **Adicionar** e marque **Presente**. **Esperado:** **Presente** destacado no painel e a coluna **Presença** da atividade em **1/1**.

---

## 3. Módulo financeiro

O financeiro controla o dinheiro de cada projeto: em que conta ele está, de onde vem, para onde vai, o que ainda falta pagar ou receber e quanto do orçamento já foi gasto.

Clique em **Ir para Financeiro** no rodapé da barra lateral.

Os dados de exemplo já trazem movimento nos 4 projetos de exemplo. Os passos abaixo usam a **Horta Comunitária**, criada na seção 2, que começa sem nenhum lançamento: os valores esperados são lidos com o filtro ou na linha desse projeto.

### 3.1 Visão geral (antes)

O painel do mês reúne resultado, últimos lançamentos, vencimentos, orçamentos e gráficos por categoria e por projeto.

**Esperado:** a tela já mostra o mês com os dados de exemplo, incluindo *7 lançamentos recorrentes ativos* e os orçamentos dos 4 projetos de exemplo. A `Horta Comunitária` ainda não aparece em **Resultado por projeto**. A tela é conferida de novo na seção 3.7.

### 3.2 Contas

Todo dinheiro fica numa conta, que pode ser um banco ou um caixa em espécie, e cada conta é de um projeto.

1. Abra **Contas**. **Esperado:** as 6 contas de exemplo, cada uma com o seu projeto.
2. Clique em **+ Nova conta**, preencha e salve:

   | Campo | Valor |
   |---|---|
   | Projeto | `Horta Comunitária` |
   | Nome da conta | `Caixa — Horta Comunitária` |
   | Banco | `Caixa interno` |
   | Agência | `0000` |
   | Número | `0001` |

   **Esperado:** aviso **Conta criada.** e a conta na lista (agora 7).

### 3.3 Parceiros

Parceiros são os doadores e patrocinadores. A tela soma quanto cada um já contribuiu e em quais projetos.

1. Abra **Parceiros**. **Esperado:** os 6 parceiros de exemplo, com o total contribuído de cada um.
2. Clique em **+ Novo Parceiro**, informe o nome `Instituto Bom Futuro` e salve. **Esperado:** aviso **Parceiro criado.** e o parceiro na lista, com **Total contribuído** de R$ 0,00.

### 3.4 Lançamentos

Cada entrada ou saída de dinheiro é um lançamento, com categoria, projeto, conta, parceiro e comprovantes. Uma despesa que se repete todo mês é cadastrada uma vez, como recorrente.

**Doação paga, com comprovante**

1. Abra **Lançamentos**, clique em **+ Novo lançamento** e preencha:

   | Campo | Valor |
   |---|---|
   | Tipo | **↑ Entrada** |
   | Descrição | `Doação — Instituto Bom Futuro` |
   | Valor | `5000,00` |
   | Data | data de hoje |
   | Categoria | `Doações` |
   | Projeto | `Horta Comunitária` |
   | Conta / Caixa | `Caixa — Horta Comunitária` |
   | Status | `Pago` |
   | Doador / Parceiro | `Instituto Bom Futuro` |
   | Anexos | o arquivo da seção 0.3 |

   O campo **Conta / Caixa** só oferece as contas do projeto escolhido: troque o projeto para ver a lista mudar, e volte para a Horta.

2. **Salvar**. **Esperado:** aviso **Lançamento criado.**
3. Nos filtros acima da lista, abra **Projeto** e marque `Horta Comunitária`. **Esperado:** a lista mostra só o lançamento novo, com o selo **Pago**, e os cards **Saldo filtrado** e **Entradas pagas** em R$ 5.000,00. Mantenha o filtro.
4. Clique no lançamento. **Esperado:** **Detalhes do lançamento** com todos os campos e o comprovante em **Anexos**. Clique em **Abrir**: o arquivo abre numa aba nova.

**Despesa mensal, com categoria nova**

5. Clique em **+ Novo lançamento** e preencha:

   | Campo | Valor |
   |---|---|
   | Tipo | **↓ Saída** |
   | Descrição | `Adubo e mudas` |
   | Valor | `800,00` |
   | Data | data de hoje |
   | Categoria | **+ Cadastrar nova categoria** → `Insumos da horta` → **Cadastrar** |
   | Projeto / Conta | `Horta Comunitária` / `Caixa — Horta Comunitária` |
   | Status | `Pendente` |
   | Transação recorrente | ligado; Frequência `Mensal`; Termina `Após N ocorrências`; Ocorrências `3` |

6. **Salvar**. **Esperado:** aviso **Lançamento criado.**, a saída na lista com o selo **Pendente** e a marca de recorrente, e o card **A pagar** em R$ 800,00.

### 3.5 Pendências

Pendências é a agenda do dinheiro: o que está atrasado, o que vence hoje e nos próximos dias, e como o saldo deve ficar depois disso.

1. Abra **Pendências** (período padrão: **30 dias**) e, em **Projeto**, escolha `Horta Comunitária`.

   **Esperado:** cards **Saldo atual (pago)** + R$ 5.000,00, **A receber** R$ 0,00 e **A pagar** − R$ 800,00. **Saldo projetado – 30d** desconta do saldo as saídas dos próximos 30 dias: + R$ 4.200,00, ou + R$ 3.400,00 se a ocorrência do mês seguinte também cair nesse prazo. Na lista, `Adubo e mudas` aparece no grupo **Hoje**.

   Com **Todos os projetos**, a tela mostra também as pendências dos dados de exemplo, inclusive atrasadas.

2. Clique em **Exportar .ics**. **Esperado:** baixa um arquivo de calendário com os vencimentos, para importar no Google Agenda ou no Outlook.
3. Clique em **Marcar como pago** em `Adubo e mudas`. **Esperado:** aviso **Pagamento registrado.**, **Saldo atual (pago)** em + R$ 4.200,00 e **A pagar** em R$ 0,00.
4. Em **Período**, escolha **Todas**. **Esperado:** a próxima ocorrência de `Adubo e mudas`, com vencimento daqui a um mês: a despesa recorrente paga passa sozinha para o vencimento seguinte.

### 3.6 Orçamento

O orçamento define quanto cada projeto pode gastar no mês, no semestre ou no ano, e avisa quando o gasto passa do limite.

1. Abra **Orçamento**. **Esperado:** os orçamentos dos 4 projetos de exemplo; o de Esporte e Cidadania com o selo **Atenção**, porque o gasto do mês passou do limite.
2. Clique em **+ Novo orçamento**: projeto `Horta Comunitária`, valor `500`, período `Mensal`. **Salvar Orçamento**.

**Esperado:** aviso **Orçamento criado.** e o card da `Horta Comunitária` com o selo **Atenção**: *Orçamento fixo: R$ 500,00 · Mensal*, **Realizado** R$ 800,00 e **Disponível** -R$ 300,00. Abaixo, **Receitas** +R$ 5.000,00, **Despesas** -R$ 800,00 e **Saldo** +R$ 4.200,00.

### 3.7 Visão geral (depois)

Abra **Visão Geral**.

**Esperado:** os lançamentos da Horta entram nos blocos do mês, somados aos dados de exemplo:

| Bloco | Valor |
|---|---|
| Últimos lançamentos | `Adubo e mudas` e `Doação — Instituto Bom Futuro` no topo, e *8 lançamentos recorrentes ativos* (eram 7) |
| Próximos vencimentos | inclui a próxima ocorrência de `Adubo e mudas` |
| Orçamento | `Horta Comunitária`: R$ 800,00 de R$ 500,00 · 160% |
| Gastos por categoria | inclui `Insumos da horta` com R$ 800,00 |
| Resultado por projeto | linha `Horta Comunitária`: receitas R$ 5.000,00, despesas R$ 800,00, saldo + R$ 4.200,00 |

Os totais do mês (Resultado, Entradas, Saídas) somam também os dados de exemplo e mudam com o dia do teste.

### 3.8 Relatórios

O relatório exporta os lançamentos para planilha, com os critérios e as colunas escolhidos, para prestar contas aos financiadores.

1. Abra **Relatórios**. Em **Critérios**, **De** e **Até** já vêm com o mês atual, e o status **Pago** marcado. Em **Projetos**, marque `Horta Comunitária` e clique em **Próximo →**.
2. Em **Colunas**, desmarque **Tipo** e use a seta ↑ para subir **Valor**. **Próximo →**.
3. Em **Formato**, deixe **CSV**. **Esperado:** a prévia mostra *2 de 2 lançamentos · entradas R$ 5.000,00 · saídas R$ 800,00*, sem a coluna Tipo e com Valor logo depois de Descrição.
4. Clique em **⬇ Exportar**. **Esperado:** baixa um `.csv` com as duas linhas, a saída com valor negativo (`-800,00`) e, no fim, os totais por categoria e por projeto (saldo `4200,00`). O formato **.xlsx** abre no Excel ou no LibreOffice.

---

## 4. Auditoria

Toda alteração fica registrada com quem fez, quando e o que mudou, nos dois módulos.

| # | Passo | Esperado |
|---|---|---|
| 4.1 | No financeiro, abra **Auditoria**. | 52 registros, todos feitos por `admin`: **Criado (49)**, **Pago (2)** e **Cancelado (1)**. São os 48 dos dados de exemplo mais os 4 deste roteiro, que aparecem no topo. |
| 4.2 | Clique em **Ver detalhes ›** no registro **Pago** de `Adubo e mudas`, o primeiro da lista. | Em **O que mudou**, a **Data** passou de hoje para daqui a um mês: a despesa avançou para o próximo vencimento. O pagamento de hoje virou um lançamento à parte (o outro registro **Criado** de `Adubo e mudas`). |
| 4.3 | Clique em **Ir para Projetos**, abra **Auditoria** da gestão e busque `Horta`. | O projeto **Criado** e **Editado** (detalhe: *Data de término*), e as participações da Joana e do Paulo no projeto. |
| 4.4 | Clique em **Sair da conta**, no rodapé da barra lateral. | Volta para o login. |

---

## 5. Testes automatizados

Cada serviço tem testes automatizados, que não precisam da aplicação rodando.

| Serviço | Requisitos | Comando |
|---|---|---|
| `auth-service` | Go 1.26 | `cd services/auth-service && go test ./...` |
| `financial-service` | Go 1.26 | `cd services/financial-service && go test ./...` |
| `management-service` | Python 3.11 + `uv` | `cd services/management-service && uv run --extra dev pytest` |
| `frontend` | Node 24 (`npm install` na raiz) | `cd services/frontend && npm run test` |

---

## 6. Problemas comuns

| Sintoma | Causa | Correção |
|---|---|---|
| **Conta / Caixa** vazia no formulário de lançamento | O projeto escolhido não tem conta | Cadastre uma conta para o projeto na tela **Contas** (seção 3.2) |
| Nenhum projeto na gestão nem no financeiro | Os dados de exemplo não foram carregados | Seção 0.2 |
| `make seed-management` falha com `duplicate key`, ou `make seed-financial` recusa com *O financeiro já tem dados.* | Os dados de exemplo já foram carregados neste banco | Para recomeçar do zero, repita a seção 0.2 inteira |
| `make seed-financial` recusa: *Os projetos de exemplo da gestão não existem.* | Rodou antes do `make seed-management` | Rode `make seed-management` e depois `make seed-financial` |
| Valores diferentes dos deste guia | O banco já tinha dados antes do roteiro | Repita a seção 0.2 e faça os passos na ordem |
| Login falha com o admin padrão | O admin só é criado com a tabela de usuários vazia | `make reset-database` |
| *Este CPF já está cadastrado para…* ao cadastrar educando ou equipe | O CPF já é de outra pessoa | Confira o CPF digitado |
| Anexo recusado: *Tipo não aceito* ou *Arquivo maior que 5 MB* | Validação do upload | Use PDF, PNG ou JPG com até 5 MB |
| Anexo salvo, mas **Abrir** não carrega | Storage fora do ar | `make ps`; o console do storage fica em http://localhost:9001 |
| Tela com *Não foi possível carregar…* | Um serviço caiu | `make logs` e procure o serviço da tela (gestão → `management-service`, financeiro → `financial-service`) |
