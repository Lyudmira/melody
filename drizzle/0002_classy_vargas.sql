CREATE TABLE "question_run_stages" (
	"run_id" uuid NOT NULL,
	"stage" text NOT NULL,
	"used_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "question_run_stages_run_id_stage_pk" PRIMARY KEY("run_id","stage"),
	CONSTRAINT "question_run_stages_stage_check" CHECK ("question_run_stages"."stage" in ('direct', 'html', 'preamble', 'source'))
);
--> statement-breakpoint
CREATE TABLE "question_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "question_runs_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "question_runs_token_hash_format" CHECK ("question_runs"."token_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "question_run_stages" ADD CONSTRAINT "question_run_stages_run_id_question_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."question_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_runs" ADD CONSTRAINT "question_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "question_runs_user_expiry_idx" ON "question_runs" USING btree ("user_id","expires_at");