-- Add 2-level hierarchy columns to job_categories
ALTER TABLE "job_categories"
  ADD COLUMN IF NOT EXISTS "parent_id" TEXT,
  ADD COLUMN IF NOT EXISTS "level" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "job_categories"
  ALTER COLUMN "code" TYPE VARCHAR(40),
  ALTER COLUMN "name" TYPE VARCHAR(60);

CREATE INDEX IF NOT EXISTS "job_categories_parent_id_sort_order_idx"
  ON "job_categories"("parent_id", "sort_order");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'job_categories_parent_id_fkey'
  ) THEN
    ALTER TABLE "job_categories"
      ADD CONSTRAINT "job_categories_parent_id_fkey"
      FOREIGN KEY ("parent_id") REFERENCES "job_categories"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
