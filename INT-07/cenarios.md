# INT-07 · Lookups: categorias, contas, parceiros e projetos — cenários E2E

Issue: #149 · Ambiente: `npm run dev:mock`, data do mock 25/08/2026, banco na semente.

As listas fixas do código (`CATEGORIAS_*`, `PROJETOS`, `CONTAS`, `PARCEIROS`, `PROJETOS_DO_FORM`,
`MOCK_PROJETOS` e os `<option>` do formulário de orçamento) saem. Filtros e selects passam a vir de
`GET /categories`, `/accounts`, `/partners` e `/projects`, e as telas passam a trabalhar com ids.

| # | Cenário | Dado | Quando | Então |
|---|---------|------|--------|-------|
| C1 | As quatro rotas alimentam Lançamentos | app recém-aberto em Lançamentos | a tela carrega | saem `GET /api/financeiro/categories`, `/projects`, `/accounts` e `/partners`; indo a outra tela e voltando, nenhuma é pedida de novo (ficam em cache) |
| C2 | Categorias seguem o tipo | filtro sem tipo | abro o menu Categoria; depois marco Tipo = Entrada | 10 categorias sem filtro de tipo; só as 5 de receita (Doações, Patrocínio, Editais, Serviços, Eventos) com Entrada |
| C3 | Filtro de projeto por id | agosto/2026 | marco Projeto = Reforço Escolar | 4 lançamentos, entradas pagas R$ 48.000,00, pendentes R$ 5.600,00, chip "Reforço Escolar" |
| C4 | Visão Geral abre Lançamentos filtrado por id | Visão Geral de agosto | clico em "Infra" em Gastos por categoria | a URL vira `/financeiro/lancamentos?mes=2026-08&categoriaId=7`, o chip mostra "Infra" e a lista tem 2 lançamentos |
| C5 | Formulário usa as referências da API | formulário de novo lançamento | abro o formulário e troco o tipo para Saída | Projeto com 5 opções, Conta com 4, Parceiro com 5; ao ir para Saída a categoria vira "Pessoal" (a primeira de despesa) |
| C6 | Criar com ids resolve os nomes | formulário aberto | salvo uma Saída paga de R$ 500,00 em Marketing · Inclusão Digital · Poupança — Caixa, parceiro Igreja São José | a linha nova mostra "Marketing · Inclusão Digital · Poupança — Caixa" e as saídas pagas vão a R$ 46.390,00 |
| C7 | Pendências: filtro de projeto volta a funcionar | Pendências, período Todas | escolho Projeto = Saúde em Movimento | só "Oficina de teatro — Materiais" (na `main` qualquer projeto dava lista vazia, por comparar o nome com um slug) |
| C8 | Orçamento lista os projetos da API | Orçamento | abro "+ Novo orçamento" | o select tem os 5 projetos (incluindo "Geral", que não existia na lista fixa) |
| C9 | **Erro:** categorias fora do ar | `GET /categories` respondendo 500 | abro Lançamentos | o menu Categoria fica desabilitado (Projeto segue funcionando), aparece a mensagem de erro com "Tentar de novo", "+ Novo lançamento" fica desabilitado e a lista continua aparecendo; ao limpar a falha e tentar de novo, tudo volta |
