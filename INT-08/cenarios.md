# INT-08 · Anexos: upload e remoção — cenários E2E

Issue: #150 · Ambiente: `npm run dev:mock`, data do mock 25/08/2026, banco na semente.
Arquivos de teste em `INT-08/arquivos/` (dois PDFs pequenos e um `.txt`).

Até aqui o formulário só guardava o nome do arquivo. Agora o arquivo sobe por
`POST /transactions/{id}/attachments` (multipart, campo `file`) e sai por
`DELETE /transactions/{id}/attachments/{attachmentId}`. Ao editar, anexar e remover valem na hora;
ao criar, os arquivos sobem logo depois que o lançamento existe.

| # | Cenário | Dado | Quando | Então |
|---|---------|------|--------|-------|
| C1 | Anexar ao editar | edição de "Servidores AWS — Agosto" (sem anexos) | escolho `nota.pdf` | sai `POST /api/financeiro/transactions/87/attachments`; o item aparece com link; fechando e reabrindo o lançamento, `nota.pdf` continua lá |
| C2 | Remover anexo existente | edição de "Contrato Dev — Sprint 14", que tem `NF-2891.pdf` | clico no ✕ do anexo | sai a requisição para `/transactions/91/attachments/1`; o item some; reabrindo, não volta |
| C3 | Anexo abre o arquivo enviado | `nota.pdf` anexado no C1 | abro o link do anexo | o conteúdo servido é o do arquivo que subiu |
| C4 | Criar com anexo | formulário de novo lançamento | preencho, escolho `comprovante.pdf` e salvo | o lançamento é criado e em seguida sai o `POST …/attachments` para o id novo; ao editar o lançamento, `comprovante.pdf` está anexado |
| C5 | **Erro:** tipo de arquivo recusado | edição de um lançamento | escolho `anotacoes.txt` | o backend responde 400; o item fica marcado com "Tipo de arquivo não aceito. Envie PDF, PNG ou JPG."; o ✕ tira o item e o formulário segue utilizável |
| C6 | **Erro:** upload falha ao editar | `POST …/attachments` respondendo 500 | escolho `nota.pdf` | o item fica em erro com a mensagem do backend, "Salvar" continua funcionando e o lançamento é salvo sem o arquivo |
| C7 | **Erro:** criar com upload falhando | `POST …/attachments` respondendo 500 | crio um lançamento com `comprovante.pdf` | o lançamento é criado mesmo assim (16 → 17 itens) e um aviso diz que 1 anexo não foi enviado e como anexar de novo |
