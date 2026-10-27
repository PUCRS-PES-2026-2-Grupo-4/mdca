ALTER TABLE budgets ALTER COLUMN account_id SET NOT NULL;

ALTER TABLE budgets DROP CONSTRAINT IF EXISTS budgets_project_period_unique;

ALTER TABLE budgets DROP CONSTRAINT IF EXISTS budgets_period_check;

ALTER TABLE budgets DROP COLUMN IF EXISTS period;
