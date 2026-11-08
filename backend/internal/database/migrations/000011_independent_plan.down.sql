-- Fails if an independent subscribed to the plan (ON DELETE RESTRICT): cancel those first.
DELETE FROM subscription_plans WHERE code = 'independent-weekly';
ALTER TABLE subscription_plans DROP COLUMN for_independent;
