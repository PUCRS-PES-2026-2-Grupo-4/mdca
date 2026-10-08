ALTER TABLE attachments DROP COLUMN IF EXISTS name;

ALTER TABLE transactions DROP COLUMN IF EXISTS partner_id;

DROP TABLE IF EXISTS partners;

ALTER TABLE categories ALTER COLUMN kind SET DEFAULT 'despesa';

ALTER TABLE categories DROP CONSTRAINT IF EXISTS categories_kind_check;

ALTER TABLE categories DROP COLUMN IF EXISTS kind;

ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_recurrence_end_mode_check;

ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_recurrence_frequency_check;

ALTER TABLE transactions DROP COLUMN IF EXISTS recurrence_end_value;

ALTER TABLE transactions DROP COLUMN IF EXISTS recurrence_end_mode;

ALTER TABLE transactions DROP COLUMN IF EXISTS recurrence_frequency;

ALTER TABLE transactions DROP COLUMN IF EXISTS cancel_reason;

DROP INDEX IF EXISTS transactions_project_id_idx;

ALTER TABLE transactions DROP COLUMN IF EXISTS project_id;

ALTER TABLE transactions DROP COLUMN IF EXISTS description;
