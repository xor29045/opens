-- ADR-029: houses pay 100 EUR per week. The row is updated in place, so current
-- subscribers move to this price at their next invoice; open invoices keep their amount.
UPDATE subscription_plans
SET code = 'establishment-weekly', name = 'Établissement — hebdomadaire', amount_cents = 10000, interval_days = 7, updated_at = now()
WHERE code = 'establishment-monthly';
