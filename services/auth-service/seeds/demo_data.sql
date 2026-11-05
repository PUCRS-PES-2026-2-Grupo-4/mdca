-- Usuários de demonstração do auth-service (somente desenvolvimento).
-- O usuário admin já é criado pelo auth-migrate (ADMIN_USERNAME/ADMIN_EMAIL/ADMIN_PASSWORD).
-- Senha dos usuários abaixo: senha123
-- Idempotente: pode rodar de novo sem duplicar.

INSERT INTO users (username, email, password_hash, roles, status) VALUES
    ('financeiro', 'financeiro@mdca.org.br', '$2a$10$xHLNMcO/fvEQ20ropnDQHOVMwCe1UzF6cTQWdUnLn2Fme.ggPJnR2', ARRAY['finance'],               'active'),
    ('gestao',     'gestao@mdca.org.br',     '$2a$10$xHLNMcO/fvEQ20ropnDQHOVMwCe1UzF6cTQWdUnLn2Fme.ggPJnR2', ARRAY['management'],            'active'),
    ('demo',       'demo@mdca.org.br',       '$2a$10$xHLNMcO/fvEQ20ropnDQHOVMwCe1UzF6cTQWdUnLn2Fme.ggPJnR2', ARRAY['finance', 'management'], 'active')
ON CONFLICT DO NOTHING;
