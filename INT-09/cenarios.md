# INT-09 · Exportar .ics das pendências — cenários E2E

Issue: #151 · Ambiente: `npm run dev:mock`, data do mock 25/08/2026. Cada cenário começa com o
banco na semente (a página é recarregada).

O botão "Exportar .ics" não fazia nada. Agora baixa `GET /transactions/pending/export.ics` com os
mesmos filtros da tela. O arquivo baixado em cada cenário fica guardado ao lado das capturas.

| # | Cenário | Dado | Quando | Então |
|---|---------|------|--------|-------|
| C1 | Exportar o padrão (30 dias) | Pendências, 7 itens | clico em "Exportar .ics" | sai `GET /api/financeiro/transactions/pending/export.ics?period=30d`; o botão fica em carregamento enquanto a requisição anda; o navegador baixa `pendencias-2026-08-25.ics`; o arquivo começa com `BEGIN:VCALENDAR` e tem 7 `VEVENT`, um por pendência da tela |
| C2 | O conteúdo é um calendário de verdade | arquivo de C1 | abro o arquivo | cada evento é de dia inteiro no vencimento (`DTSTART;VALUE=DATE:20260826` para a "Oficina de teatro"), com título "A pagar: … (R$ 1.800,00)" ou "A receber: …"; linhas terminam em CRLF e nenhuma passa de 75 caracteres |
| C3 | Trocar o período muda o arquivo | Período = Atrasadas (2 itens) | clico em "Exportar .ics" | sai `…/export.ics?period=atrasadas`; 2 `VEVENT`: a folha de 05/08 e a doação de 24/08 |
| C4 | Trocar o projeto muda o arquivo | Período = Todas, Projeto = Reforço Escolar (3 itens) | clico em "Exportar .ics" | sai `…/export.ics?period=todas&projectId=1`; 3 `VEVENT`, todos do Reforço Escolar |
| C5 | Nada para exportar | Período = Hoje (0 itens) | olho o botão | "Exportar .ics" fica desabilitado: não há o que exportar, e nenhuma requisição sai |
| C6 | **Erro:** export falha | `GET /transactions/pending/export.ics` respondendo 500 "banco de dados indisponível" | clico em "Exportar .ics" | toast de erro com a mensagem do backend; nenhum arquivo é baixado; o botão volta ao normal e a lista segue na tela |
