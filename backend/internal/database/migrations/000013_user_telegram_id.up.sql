-- Telegram sign-in (ADR-030): the account is linked by the Telegram user id, never by its username.
ALTER TABLE users ADD COLUMN telegram_id bigint UNIQUE;
