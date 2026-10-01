# Evidências — integração do financeiro

Branch órfã, **não é para merge**. Guarda as evidências dos testes E2E das tasks de integração
do financeiro (INT-00 a INT-11, issues #142 a #153): cenários, capturas de tela e gravações.

Cada pasta `INT-NN/` tem:

- `cenarios.md` — os cenários, escritos antes da implementação;
- `NN-<cenario>.png` — uma captura por cenário;
- `walkthrough.gif` / `walkthrough.webm` — gravação do roteiro completo.

Os testes rodam no navegador (Playwright) contra o mock server do frontend
(`npm run dev:mock`), com a data fixa de 25/08/2026.
