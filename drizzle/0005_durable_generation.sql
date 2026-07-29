ALTER TABLE "generation_runs" ADD COLUMN "request_fingerprint" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "next_event_sequence" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "mode" text DEFAULT 'source_html' NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "source_provider" text;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "source_model" text;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "html_provider" text;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "html_model" text;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "preamble_provider" text;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "preamble_model" text;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "reasoning_effort" text;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "web_search" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "preamble_status" text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "attempt" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "configuration" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_request_fingerprint_format" CHECK ("generation_runs"."request_fingerprint" ~ '^[0-9a-f]{64}$' or "generation_runs"."request_fingerprint" = '');--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_next_event_sequence_positive" CHECK ("generation_runs"."next_event_sequence" > 0);--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_attempt_nonnegative" CHECK ("generation_runs"."attempt" >= 0);--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_mode_check" CHECK ("generation_runs"."mode" in ('direct_html', 'source_html'));--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_preamble_status_check" CHECK ("generation_runs"."preamble_status" in ('pending', 'running', 'completed', 'degraded'));