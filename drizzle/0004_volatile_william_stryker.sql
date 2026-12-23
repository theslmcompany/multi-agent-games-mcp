ALTER TABLE "matches" ADD COLUMN "number" serial NOT NULL;--> statement-breakpoint
-- Number existing matches in the order they were created.
UPDATE "matches" SET "number" = ordered.n FROM (SELECT "id", row_number() OVER (ORDER BY "created_at", "id") AS n FROM "matches") AS ordered WHERE "matches"."id" = ordered."id";--> statement-breakpoint
SELECT setval(pg_get_serial_sequence('matches', 'number'), (SELECT count(*) FROM "matches") + 1, false);--> statement-breakpoint
CREATE UNIQUE INDEX "matches_number_idx" ON "matches" USING btree ("number");
