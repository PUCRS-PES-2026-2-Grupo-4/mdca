# INT-10 · Data de hoje pela API e fim das pontes de mock — cenários E2E

Issue: #152 · Ambiente: `npm run dev:mock` (porta 5199), data do mock 25/08/2026; o relógio da
máquina que roda os testes está em outubro de 2026. O C6 usa `npm run dev` (porta 5198), sem mock
e sem backend.

`HOJE_MOCK` era uma constante importada direto do mock por três telas. Agora Lançamentos e Visão
Geral perguntam a data ao backend (`GET /today`) antes da primeira busca, e nada em páginas,
componentes ou services importa de `src/mocks`.

| # | Cenário | Dado | Quando | Então |
|---|---------|------|--------|-------|
| C1 | A data vem do backend, antes da busca | relógio do navegador em outubro/2026 | abro Lançamentos | sai `GET /api/financeiro/today` e, **depois** dela, `GET …/transactions/search?month=2026-08`; o seletor mostra "Agosto 2026" (e não outubro); 15 lançamentos |
| C2 | A Visão Geral usa a mesma data | depois de C1 | vou à Visão Geral pela barra lateral | "A partir de 25/08/2026" no saldo projetado; sai `…/pages/visao-geral?month=2026-08`; `/today` **não** é pedida de novo (está em cache, como as outras referências) |
| C3 | Novo lançamento sugere a data de hoje | Lançamentos em agosto | abro "+ Novo lançamento"; depois avanço para setembro e abro de novo | a data vem preenchida com 25/08/2026; em setembro, com 01/09/2026 (início do mês aberto) |
| C4 | Mudar a data do servidor muda as telas | relógio do mock em 10/09/2026 (`__mdcaMock.definirHoje`) | abro Lançamentos e depois a Visão Geral | Lançamentos abre em "Setembro 2026" e busca `month=2026-09`; o novo lançamento sugere 10/09/2026; a Visão Geral mostra "A partir de 10/09/2026" — nenhuma tela ficou presa em agosto |
| C5 | **Erro:** `/today` falha na abertura | URL com `?__falha=GET /today 500` | abro Lançamentos | "Não foi possível carregar a data de hoje" com "Tentar de novo", nenhuma busca de lançamentos sai sem saber o mês; limpando a falha, a nova tentativa abre agosto com os 15 lançamentos |
| C6 | **Erro:** sem mock e sem backend | `npm run dev` (5198), nenhum serviço atrás do proxy | abro as quatro telas | nenhuma fica em branco nem em esqueleto eterno: Lançamentos e Visão Geral mostram "Não foi possível carregar a data de hoje"; Pendências e Orçamento, o estado de erro delas; todas com "Tentar de novo" |
| C7 | **Erro:** projetos fora do ar (achado da regressão) | `GET /projects` respondendo 500 | abro Orçamento e depois Pendências | as duas telas avisam "Não foi possível carregar os projetos…" com "Tentar de novo", em vez de só deixar "+ Novo orçamento" desabilitado e o filtro vazio; os cards e a lista continuam na tela; limpando a falha, a nova tentativa habilita o botão e traz os 5 projetos no filtro |

Verificações fora do navegador (saída em `verificacoes.txt`):

- `git grep -nE "HOJE_MOCK|mock-db|MOCK_|simularLatencia" services/frontend/src` não encontra nada;
- não existe nenhum `mock-db.ts` em `api/services/financeiro`;
- `VITE_API_MOCK=0 npm run build` gera um bundle sem `msw` e sem textos da semente;
- o ESLint recusa um import de `src/mocks` feito por uma página ou service.
