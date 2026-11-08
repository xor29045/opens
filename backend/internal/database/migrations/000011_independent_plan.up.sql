-- Plans are per kind of account (ADR-028): a house never sees the independent plan.
ALTER TABLE subscription_plans ADD COLUMN for_independent boolean NOT NULL DEFAULT false;

INSERT INTO subscription_plans (code, name, amount_cents, currency, interval_days, trial_days, grace_days, max_active_profiles, for_independent)
VALUES ('independent-weekly', 'Indépendante — hebdomadaire', 3000, 'EUR', 7, 0, 3, 1, true);
