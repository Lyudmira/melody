ALTER TABLE "question_run_stages" ADD COLUMN "input_tokens" integer;--> statement-breakpoint
ALTER TABLE "question_run_stages" ADD COLUMN "output_tokens" integer;--> statement-breakpoint
ALTER TABLE "question_run_stages" ADD COLUMN "points_cost" integer;--> statement-breakpoint
ALTER TABLE "question_run_stages" ADD COLUMN "free_points_used" integer;--> statement-breakpoint
ALTER TABLE "question_run_stages" ADD COLUMN "balance_points_used" integer;--> statement-breakpoint
ALTER TABLE "question_run_stages" ADD COLUMN "settled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quota_daily" ADD COLUMN "points_used" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "question_run_stages" ADD CONSTRAINT "question_run_stages_usage_nonnegative" CHECK (coalesce("question_run_stages"."input_tokens", 0) >= 0 and coalesce("question_run_stages"."output_tokens", 0) >= 0 and coalesce("question_run_stages"."points_cost", 0) >= 0 and coalesce("question_run_stages"."free_points_used", 0) >= 0 and coalesce("question_run_stages"."balance_points_used", 0) >= 0);--> statement-breakpoint
ALTER TABLE "quota_daily" ADD CONSTRAINT "quota_daily_points_nonnegative" CHECK ("quota_daily"."points_used" >= 0);