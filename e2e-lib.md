# Como os roteiros E2E funcionam

Cada `INT-NN/e2e.js` é uma função `async (page) => { … }` executada pelo Playwright (via MCP) num
Chromium de verdade, contra `npm run dev:mock` na porta 5199 (e `npm run dev`, sem mock, na 5198).
O `e2e-lib.js` roda uma vez antes e deixa os utilitários em `page.__e2e` (o INT-11 foi escrito
antes dessa biblioteca e traz os utilitários no próprio arquivo).

Para cada cenário o roteiro: marca o capítulo na gravação, executa os passos, confere o resultado
com asserções sobre o texto renderizado e sobre as requisições, escreve uma legenda no rodapé da
página com o que foi verificado e tira a captura `Cn.png`. Um cenário que falha gera `Cn-FALHOU.png`
e aparece como `ok: false` no resultado.

Erros são forçados pelo controle do mock server (`window.__mdcaMock.falhar`), nunca por dado mágico.
