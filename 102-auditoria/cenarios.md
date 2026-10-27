# #102 · Auditoria — cenários E2E

Ambiente: `npm run dev:mock` (financeiro e autenticação no mock server). Usuários da semente do mock
(`financeiro@mdca.org`, `admin@mdca.org`). Script: `e2e-102.cjs`; resultado: `resultados.json` (10/10).
A navegação depois do login é só pela sidebar: recarregar a página volta o mock para a semente.

| # | Dado | Quando | Então | Evidência |
|---|---|---|---|---|
| C1 | Logado como `financeiro` | Abro Auditoria | 6 registros da semente, mais recente primeiro; pílulas com contagem (`Criado (2)`…); edição mostra `Valor: R$ 4.100,00 → R$ 4.320,00` | `C1.png` |
| C2 | Na Auditoria | Filtro "Excluído" | 1 registro (Coffee break), com o motivo e o botão Restaurar | `C2.png` |
| C3 | Na Auditoria | Busco "admin"; depois período 11–18/08 | 2 registros do admin; 3 registros no período | `C3-busca.png`, `C3-periodo.png` |
| C4 | Em Lançamentos | Edito a descrição de "Licenças SaaS Ferramentas" | Auditoria: `Editado`, por financeiro, hoje, `Descrição: … → …` | `C4.png` |
| C5 | Em Lançamentos | Cancelo "Uniformes — Futsal" com motivo | Auditoria: `Cancelado` com `Motivo: Fornecedor desistiu` | `C5.png` |
| C6 | Em Lançamentos | Excluo "Consultoria pedagógica" com motivo | Some da lista; diálogo avisa que pode ser restaurado; Auditoria: `Excluído` com motivo e Restaurar | `C6-dialogo.png`, `C6.png` |
| C7 | Na Auditoria | Clico Restaurar | Toast; registro `Restaurado`; o botão some; o lançamento volta em Lançamentos | `C7-toast.png`, `C7-lancamentos.png` |
| C8 | `GET /audit-log/search` respondendo 500 | Abro Auditoria; o servidor volta; "Tentar de novo" | Bloco de erro com a mensagem; depois a lista carrega | `C8-erro.png`, `C8-recuperado.png` |
| C9 | Logado como `admin` | Restauro o excluído da semente | Registro `Restaurado` com admin@mdca.org como autor | `C9.png` |
| JS | — | Toda a sessão | Nenhum erro de JavaScript na página | `resultados.json` |

Vídeo: `demo-102.mp4` (47 s) e `demo-102.gif`.
