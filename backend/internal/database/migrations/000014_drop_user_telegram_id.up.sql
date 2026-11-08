-- Telegram sign-in was abandoned (ADR-031): the links are erased.
ALTER TABLE users DROP COLUMN telegram_id;
