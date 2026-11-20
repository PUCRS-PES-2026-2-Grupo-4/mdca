# #187 · Auditoria com backend real — cenários E2E

**Sem mock.** O frontend é o build de produção (`vite preview`, `VITE_API_MOCK` vazio) falando com o
auth-service, o financial-service e o management-service de verdade, pelo proxy do próprio frontend,
num Postgres novo. Tudo sobe com `docker compose` (projeto isolado `mdca-audit-e2e`, portas próprias).
Script: `e2e-auditoria.cjs` (Playwright, Chrome headless, vídeo da sessão inteira).

A lista da Auditoria é compacta (resumo: motivo ou campos alterados); **clicar num registro abre o detalhe** com autor, data, lançamento, motivo e a tabela *Campo · Antes · Depois*. O backend devolve `changes` em toda ação (criado `— → valor`, excluído `valor → —`, cancelar/reativar/pagar mostram o status).

Dados criados no começo, pela API: a usuária `ana.financeiro@mdca.test` (papel `finance`, senha gerada
na hora, fora do repositório), um financiador e um projeto na gestão, uma conta do projeto e as
categorias de despesa "Serviços" e "Licenças". O admin é o da migração do auth-service (`admin@example.com`).

| # | Dado | Quando | Então | Evidência |
|---|---|---|---|---|
| C1 | Banco novo, logado como admin | Abro Auditoria | Nenhum registro; a busca é `GET /api/financeiro/audit-log/search` → 200; não há mock server na página | `C1.png` |
| C2 | Em Lançamentos | Crio "Licenças SaaS Ferramentas", saída pendente de R$ 4.320,00, categoria Serviços | Auditoria: 1 registro `Criado`, autor admin@example.com, resumo "8 campos"; **clico no registro** e o detalhe mostra cada campo como `— → valor` (Descrição, Tipo, Status, Valor, Data, Categoria, Projeto, Conta) | `C2.png`, `C2-detalhe.png` |
| C3 | Em Lançamentos | Edito o valor para R$ 4.500,00 e a categoria para Licenças | A lista fica compacta (`Editado` · "Valor, Categoria"); o detalhe mostra **Campo / Antes / Depois**: `Valor R$ 4.320,00 → R$ 4.500,00`, `Categoria Serviços → Licenças` (pelo nome) | `C3.png`, `C3-detalhe.png` |
| C4 | Em Lançamentos | Cancelo com o motivo "Fornecedor reajustou o contrato" | `Cancelado` com o motivo; detalhe: motivo e `Status Pendente → Cancelado` | `C4.png`, `C4-detalhe.png` |
| C5 | Em Lançamentos | Reativo o cancelado | `Reativado`; detalhe: `Status Cancelado → Pendente` | `C5.png`, `C5-detalhe.png` |
| C6 | Em Pendências | Marco "Licenças SaaS Ferramentas" como pago | `Pago` no pendente (#1), com detalhe `Status Pendente → Pago`, e `Criado` no lançamento gerado (#2) | `C6.png`, `C6-detalhe.png` |
| C7 | Em Lançamentos | Crio e excluo "Coffee break — duplicado" com motivo | O diálogo não promete restaurar; some da lista; `Excluído` com o motivo; detalhe com cada campo `valor → —` (ex.: `Valor R$ 180,00 → —`) e **sem** botão Restaurar (o backend ainda exclui de vez) | `C7-dialogo.png`, `C7.png`, `C7-detalhe.png` |
| C8 | Na Auditoria | Pílulas; filtro Excluído; busca `licencas` (sem acento); período a partir de 2030 | Contagens `Criado (3)`, `Editado (1)`, `Cancelado (1)`, `Reativado (1)`, `Excluído (1)`, `Pago (1)`; 1 excluído; 6 registros de "Licenças SaaS"; nenhum no período | `C8-acao.png`, `C8-busca.png`, `C8-periodo.png` |
| C9 | Logada como Ana (`finance`) | Edito a descrição do lançamento pago; abro o detalhe **pelo teclado** (Enter) e fecho com Esc | `Editado` com ana.financeiro@mdca.test como autora; detalhe `Descrição Licenças SaaS Ferramentas → Licenças SaaS — Ferramentas de gestão` | `C9.png`, `C9-detalhe.png` |
| C10 | — | `GET /audit-log/search?domain=gestao` | As 2 escritas da gestão (financiador e projeto), `criado`, autor admin@example.com: o management-service grava no mesmo `audit_log` | `C10.png` |
| C11 | Na Auditoria | Derrubo o container do financial-service; depois subo e clico "Tentar de novo" | Bloco "Não foi possível carregar a auditoria"; depois a lista volta com os 9 registros | `C11-erro.png`, `C11-recuperado.png` |
| C12 | — | Leio o `audit_log` no Postgres | 11 linhas (9 financeiro + 2 gestão), todas com autor; motivo no cancelar e no excluir; antes/depois conforme a operação | `audit_log.txt` |
| JS | — | Toda a sessão | Nenhum erro de JavaScript e nenhuma mensagem do mock server (MSW) | `resultados.json` |

Vídeo: `demo-auditoria.mp4` (sessão inteira) e `demo-auditoria.gif`. Logs dos serviços: `logs/`.
