UPDATE subscription_plans
SET code = 'establishment-monthly', name = 'Établissement — mensuel', amount_cents = 50000, interval_days = 30, updated_at = now()
WHERE code = 'establishment-weekly';
