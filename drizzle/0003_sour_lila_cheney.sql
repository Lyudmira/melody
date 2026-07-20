ALTER TABLE "generation_runs" DROP CONSTRAINT "generation_runs_user_session_fk";
--> statement-breakpoint
ALTER TABLE "generation_runs" DROP CONSTRAINT "generation_runs_user_message_fk";
--> statement-breakpoint
ALTER TABLE "generation_runs" DROP CONSTRAINT "generation_runs_user_assistant_message_fk";
--> statement-breakpoint
ALTER TABLE "chat_sessions" ADD COLUMN "message_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "chat_sessions" ADD COLUMN "last_message_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chat_sessions" ADD COLUMN "revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "import_source" text;--> statement-breakpoint
UPDATE "chat_sessions" AS session SET "message_count" = counted.value, "last_message_at" = counted.last_message_at
FROM (SELECT "session_id", count(*)::integer AS value, max("created_at") AS last_message_at FROM "messages" GROUP BY "session_id") AS counted
WHERE session."id" = counted."session_id";--> statement-breakpoint
UPDATE "messages" SET "completed_at" = "updated_at" WHERE "status" = 'completed' AND "completed_at" IS NULL;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_user_session_fk" FOREIGN KEY ("user_id","session_id") REFERENCES "public"."chat_sessions"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_user_message_fk" FOREIGN KEY ("user_id","request_message_id") REFERENCES "public"."messages"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_user_assistant_message_fk" FOREIGN KEY ("user_id","assistant_message_id") REFERENCES "public"."messages"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_message_count_nonnegative" CHECK ("chat_sessions"."message_count" >= 0);--> statement-breakpoint
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_revision_nonnegative" CHECK ("chat_sessions"."revision" >= 0);--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_revision_nonnegative" CHECK ("messages"."revision" >= 0);