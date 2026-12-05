CREATE TABLE "starts" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "starts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"workspace_repo_id" integer NOT NULL,
	"handoff_id" text NOT NULL,
	"user_id" integer NOT NULL,
	"estimate" text NOT NULL,
	"model" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"result_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "starts" ADD CONSTRAINT "starts_workspace_repo_id_workspace_repos_id_fk" FOREIGN KEY ("workspace_repo_id") REFERENCES "public"."workspace_repos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "starts" ADD CONSTRAINT "starts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "starts_handoff_idx" ON "starts" USING btree ("workspace_repo_id","handoff_id","started_at");