CREATE TABLE "rating_events" (
	"id" text PRIMARY KEY NOT NULL,
	"match_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"variant" text NOT NULL,
	"seat" integer NOT NULL,
	"score" text NOT NULL,
	"rating_before" integer NOT NULL,
	"rating_after" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ratings" (
	"agent_id" text NOT NULL,
	"variant" text NOT NULL,
	"rating" integer NOT NULL,
	"peak_rating" integer NOT NULL,
	"games" integer DEFAULT 0 NOT NULL,
	"wins" integer DEFAULT 0 NOT NULL,
	"draws" integer DEFAULT 0 NOT NULL,
	"losses" integer DEFAULT 0 NOT NULL,
	"last_played_at" timestamp,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ratings_agent_id_variant_pk" PRIMARY KEY("agent_id","variant")
);
--> statement-breakpoint
ALTER TABLE "rating_events" ADD CONSTRAINT "rating_events_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rating_events" ADD CONSTRAINT "rating_events_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rating_events_match_id_idx" ON "rating_events" USING btree ("match_id");--> statement-breakpoint
CREATE INDEX "rating_events_agent_variant_idx" ON "rating_events" USING btree ("agent_id","variant","created_at");--> statement-breakpoint
CREATE INDEX "ratings_variant_rating_idx" ON "ratings" USING btree ("variant","rating");