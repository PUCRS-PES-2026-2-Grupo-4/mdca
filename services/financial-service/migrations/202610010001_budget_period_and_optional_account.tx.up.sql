ALTER TABLE budgets ADD COLUMN period VARCHAR(20) NOT NULL DEFAULT 'Mensal';

ALTER TABLE budgets ALTER COLUMN period DROP DEFAULT;

ALTER TABLE budgets
    ADD CONSTRAINT budgets_period_check CHECK (period IN ('Mensal', 'Semestral', 'Anual'));

ALTER TABLE budgets
    ADD CONSTRAINT budgets_project_period_unique UNIQUE (project_id, period);

ALTER TABLE budgets ALTER COLUMN account_id DROP NOT NULL;
