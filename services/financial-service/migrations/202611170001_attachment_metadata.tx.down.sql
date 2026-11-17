ALTER TABLE attachments
    DROP CONSTRAINT IF EXISTS attachments_object_key_unique,
    DROP COLUMN IF EXISTS size_bytes,
    DROP COLUMN IF EXISTS content_type,
    DROP COLUMN IF EXISTS object_key,
    ADD COLUMN url TEXT NOT NULL DEFAULT '';

ALTER TABLE attachments ALTER COLUMN url DROP DEFAULT;
