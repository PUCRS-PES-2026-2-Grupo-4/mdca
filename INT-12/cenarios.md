# INT-12 · Autenticação — cenários E2E

Ambiente: `npm run dev:auth` (autenticação no auth-service de verdade, pelo proxy `/api/auth`; financeiro no mock server). Auth-service rodando local com `ACCESS_TOKEN_EXPIRES=30`. Usuários de teste: um `finance`, um `management` e o `admin` criado pela migração.

| # | Dado | Quando | Então |
|---|---|---|---|
| C1 | Ninguém logado | Abro `/financeiro/lancamentos` | Caio em `/login?redirect=…` e nenhuma requisição ao financeiro é feita |
| C2 | Tela de login | Entro com a senha errada | `POST /api/auth/login` → 401, "Credenciais inválidas." no formulário, continuo no login |
| C3 | Vim do C1 | Entro com o usuário `finance`, módulo Financeira | Login 200, volto para `/financeiro/lancamentos`, as requisições levam `Authorization: Bearer`, a sidebar mostra quem está logado |
| C4 | Logado | Recarrego a página | Continuo logado (`GET /api/auth/me` 200) |
| C5 | Logado, access token vencido | Navego para outra tela | Financeiro responde 401 → `POST /api/auth/refresh` 200 → a requisição é repetida e a tela carrega, sem voltar ao login |
| C6 | Logado como `finance` | Abro `/gestao/visao-geral` pela URL; e no login escolho Projetos | Sou levado de volta ao Financeiro; a sidebar não tem "Ir para Projetos"; no login, mensagem de que não tenho acesso ao módulo |
| C7 | Tela de login | Entro como `admin` | Entro nos dois módulos e a troca de módulo aparece na sidebar |
| C8 | Logado | Clico em "Sair da conta" | `POST /api/auth/logout` 200, sessão apagada, vou para `/login`; "Voltar" do navegador não reabre a tela; o refresh token antigo passa a dar 401 |
| C9 | Logado, refresh token invalidado no servidor e access token vencido | Navego | Refresh 401 → sessão encerrada → `/login` com aviso |
| C10 | Auth-service parado | Tento entrar | "Não foi possível falar com o servidor." no formulário, sem tela em branco |
| C11 | `npm run dev:mock`, sem backend nenhum | Entro com um usuário da semente do mock | Login funciona e as telas abrem (é o que o deploy usa hoje) |
