-- The column comes back empty; former links are not restored.
ALTER TABLE users ADD COLUMN telegram_id bigint UNIQUE;
