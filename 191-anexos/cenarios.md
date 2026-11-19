# #191 · Anexos com arquivo no storage (PR #243) — cenários E2E

Ambiente: `docker compose -p mdca-pr243 up -d --build db storage auth-service management-service financial-service`
na branch do PR (`feature/191-anexos`), com `ATTACHMENT_CLEANUP_INTERVAL=5s`, semente do management
(`--profile seed run management-seed`) e login como `admin@example.com` (usuário da migração do auth-service).
Storage: RustFS 1.0.5 (S3) em `localhost:9000`. Sem frontend: o PR só muda o financial-service, então o roteiro
fala direto com a API e confere o banco (`psql`) e o bucket (pelas URLs assinadas).

Script: `e2e-191.py` (só biblioteca padrão do Python). Resultado: `resultados.json` (11/11) e `e2e-191.log`.
Rodada com o código original do PR: `resultados-antes-do-fix.json` / `e2e-191-antes-do-fix.log` (10/11, C11 falha).

| # | Dado | Quando | Então |
|---|---|---|---|
| C1 | Lançamento existente | `POST /transactions/{id}/attachments` com um PDF | 201; `url` assinada para `localhost:9000/attachments/transactions/{id}/<hex>.pdf`, `X-Amz-Expires=3600`; linha com `object_key`, `content_type=application/pdf`, `size_bytes` |
| C2 | C1 | `GET` na URL assinada | 200, bytes idênticos, `Content-Type: application/pdf`, `Content-Disposition: inline; filename="nota fiscal.pdf"` |
| C3 | C1 | `GET` sem assinatura / com assinatura adulterada | 403 nos dois: bucket privado |
| C4 | C1 | `GET /transactions/{id}` | o anexo vem com URL re-assinada (diferente da do upload) e baixável |
| C5 | Lançamento existente | Upload de PNG e JPG | 201; `content_type` detectado pelos bytes (`image/png`, `image/jpeg`); download OK |
| C6 | Lançamento existente | `.txt`, PDF de 5 MB + 10 bytes, campo `arquivo` em vez de `file` | 400 com as mensagens do mock; nenhuma linha nova |
| C7 | — | Upload para lançamento 999999 | 404 `Lançamento não encontrado.` |
| C8 | Anexo com arquivo | `DELETE /transactions/{id}/attachments/{aid}` | 204; linha some; trigger enfileira a chave; worker remove o objeto (URL antiga → 404) em poucos segundos |
| C9 | Anexo com arquivo | `DELETE FROM transactions` no banco (ON DELETE CASCADE) | trigger também enfileira; objeto removido do storage |
| C10 | Anexo do lançamento A | `DELETE` pelo lançamento B | 404; arquivo continua no storage após um ciclo do worker |
| C11 | Storage parado, 150 chaves na fila | 30 s de worker; depois o storage volta | nenhuma transação aberta > 15 s; tentativa registrada (commit); poucas tentativas por ciclo; com o storage de volta a fila drena |

C11 foi escrito depois da revisão do código, para cobrir o defeito encontrado: no código original o worker
segura uma transação aberta enquanto cada remoção espera o timeout de 10 s (28 s medidos e subindo; um lote de
100 levaria ~17 min) e não registra nenhuma tentativa. Corrigido em
`fix(financial-service): worker de anexos para o lote quando o storage falha`.
