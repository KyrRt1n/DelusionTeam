-- Data-only fix, no schema change.
-- 20261123201515_meal_plan_context_and_silpo_connection added "MealPlan"."updatedAt"
-- with DEFAULT CURRENT_TIMESTAMP, so every plan that already existed got the time of
-- that migration (and in the session time zone, while Prisma stores UTC). The UI shows
-- updatedAt as "prices at save time", so old plans showed the wrong date.
-- Reset those backfilled rows to createdAt. Rows are recognised as: created before that
-- migration started and stamped while it ran (CURRENT_TIMESTAMP -> timestamp uses the
-- session time zone, the same conversion as the original default). Plans changed later
-- (resize, replacement) have a later updatedAt and are left alone. No-op on a fresh DB.
UPDATE "MealPlan" AS mp
SET "updatedAt" = mp."createdAt"
FROM "_prisma_migrations" AS m
WHERE m."migration_name" = '20261123201515_meal_plan_context_and_silpo_connection'
  AND mp."createdAt" < (m."started_at" AT TIME ZONE 'UTC')
  AND mp."updatedAt" BETWEEN (m."started_at"::timestamp - INTERVAL '1 second')
                         AND (m."finished_at"::timestamp + INTERVAL '1 second');
