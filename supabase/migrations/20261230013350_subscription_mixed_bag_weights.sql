alter table public.coffee_subscriptions
  drop constraint if exists coffee_subscriptions_weight_grams_check,
  add constraint coffee_subscriptions_weight_grams_check
    check (weight_grams in (150, 300, 400, 450, 550, 600, 700, 800, 850, 950, 1100, 1200, 1350, 1600));
