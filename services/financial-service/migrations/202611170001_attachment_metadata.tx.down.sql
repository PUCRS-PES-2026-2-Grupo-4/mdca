ALTER TABLE attachments
    DROP CONSTRAINT IF EXISTS attachments_object_key_unique,
    DROP COLUMN IF EXISTS size_bytes,
    DROP COLUMN IF EXISTS content_type,
    DROP COLUMN IF EXISTS file_name;

ALTER TABLE attachments RENAME COLUMN object_key TO url;
