ALTER TABLE "attachments" DROP CONSTRAINT "attachments_sha256_format";--> statement-breakpoint
ALTER TABLE "attachments" ALTER COLUMN "storage_provider" SET DEFAULT 's3';--> statement-breakpoint
ALTER TABLE "attachments" ALTER COLUMN "sha256" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "attachments" ADD COLUMN "storage_bucket" text;--> statement-breakpoint
ALTER TABLE "attachments" ADD COLUMN "upload_status" text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "attachments" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "object_deletion_jobs" ADD COLUMN "storage_bucket" text;--> statement-breakpoint
ALTER TABLE "object_deletion_jobs" ADD COLUMN "lease_token" uuid;--> statement-breakpoint
ALTER TABLE "object_deletion_jobs" ADD COLUMN "lease_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "object_deletion_jobs" ADD COLUMN "lease_expires_at" timestamp with time zone;--> statement-breakpoint
UPDATE "object_deletion_jobs" SET "status" = 'failed', "available_at" = now(), "lease_expires_at" = NULL, "last_error" = COALESCE("last_error", 'Lease invalidated by fencing migration') WHERE "status" = 'leased';--> statement-breakpoint
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_message_ordinal_unique" UNIQUE("message_id","ordinal");--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_upload_status_check" CHECK ("attachments"."upload_status" in ('pending', 'uploaded', 'verified', 'failed', 'deleting', 'deleted'));--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_sha256_format" CHECK ("attachments"."sha256" is null or "attachments"."sha256" ~ '^[0-9a-f]{64}$');--> statement-breakpoint
ALTER TABLE "object_deletion_jobs" ADD CONSTRAINT "object_deletion_jobs_lease_version_nonnegative" CHECK ("object_deletion_jobs"."lease_version" >= 0);--> statement-breakpoint
ALTER TABLE "object_deletion_jobs" ADD CONSTRAINT "object_deletion_jobs_lease_fields_check" CHECK (("object_deletion_jobs"."status" = 'leased' and "object_deletion_jobs"."storage_bucket" is not null and "object_deletion_jobs"."lease_token" is not null and "object_deletion_jobs"."lease_expires_at" is not null) or ("object_deletion_jobs"."status" <> 'leased' and "object_deletion_jobs"."lease_token" is null and "object_deletion_jobs"."lease_expires_at" is null));