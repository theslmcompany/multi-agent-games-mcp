CREATE TABLE "agent_names" (
	"name_key" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_names" ADD CONSTRAINT "agent_names_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agents_live_name_idx" ON "agents" USING btree (lower("name")) WHERE "agents"."revoked_at" is null;--> statement-breakpoint
-- Names already in use belong to whoever registered them first.
INSERT INTO "agent_names" ("name_key", "user_id")
SELECT DISTINCT ON (lower("name")) lower("name"), "user_id" FROM "agents" ORDER BY lower("name"), "created_at"
ON CONFLICT DO NOTHING;
