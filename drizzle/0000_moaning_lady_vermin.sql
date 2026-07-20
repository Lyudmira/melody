CREATE TABLE "attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"storage_provider" text NOT NULL,
	"storage_key" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"byte_size" bigint NOT NULL,
	"sha256" text NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attachments_user_id_id_unique" UNIQUE("user_id","id"),
	CONSTRAINT "attachments_storage_object_unique" UNIQUE("storage_provider","storage_key"),
	CONSTRAINT "attachments_byte_size_nonnegative" CHECK ("attachments"."byte_size" >= 0),
	CONSTRAINT "attachments_sha256_format" CHECK ("attachments"."sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"actor_user_id" uuid,
	"event_type" text NOT NULL,
	"subject_type" text,
	"subject_id" text,
	"request_id" text,
	"ip_address" text,
	"user_agent" text,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_accounts" (
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"provider" text NOT NULL,
	"provider_account_id" text NOT NULL,
	"refresh_token" text,
	"access_token" text,
	"expires_at" integer,
	"token_type" text,
	"scope" text,
	"id_token" text,
	"session_state" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_accounts_provider_provider_account_id_pk" PRIMARY KEY("provider","provider_account_id")
);
--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"session_token" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"folder_id" uuid,
	"parent_session_id" uuid,
	"forked_from_message_id" uuid,
	"title" text NOT NULL,
	"avatar" text,
	"system_prompt" text,
	"pinned" boolean DEFAULT false NOT NULL,
	"favorite" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chat_sessions_user_id_id_unique" UNIQUE("user_id","id"),
	CONSTRAINT "chat_sessions_not_self_parent" CHECK ("chat_sessions"."parent_session_id" is null or "chat_sessions"."parent_session_id" <> "chat_sessions"."id")
);
--> statement-breakpoint
CREATE TABLE "concept_forms" (
	"user_id" uuid NOT NULL,
	"concept_id" uuid NOT NULL,
	"form" text NOT NULL,
	"first_shown_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_shown_at" timestamp with time zone DEFAULT now() NOT NULL,
	"exposure_count" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "concept_forms_user_id_concept_id_form_pk" PRIMARY KEY("user_id","concept_id","form"),
	CONSTRAINT "concept_forms_form_nonempty" CHECK (length(trim("concept_forms"."form")) > 0),
	CONSTRAINT "concept_forms_exposure_count_positive" CHECK ("concept_forms"."exposure_count" > 0)
);
--> statement-breakpoint
CREATE TABLE "concept_states" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"language" text NOT NULL,
	"canonical_key" text NOT NULL,
	"display_name" text NOT NULL,
	"exposure_count" integer DEFAULT 0 NOT NULL,
	"last_result" text,
	"last_shown_at" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "concept_states_user_id_id_unique" UNIQUE("user_id","id"),
	CONSTRAINT "concept_states_user_language_key_unique" UNIQUE("user_id","language","canonical_key"),
	CONSTRAINT "concept_states_exposure_count_nonnegative" CHECK ("concept_states"."exposure_count" >= 0),
	CONSTRAINT "concept_states_last_result_check" CHECK ("concept_states"."last_result" is null or "concept_states"."last_result" in ('read', 'skip-fast', 'skip-slow'))
);
--> statement-breakpoint
CREATE TABLE "folders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "folders_user_id_id_unique" UNIQUE("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "generation_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "generation_events_run_sequence_unique" UNIQUE("run_id","sequence"),
	CONSTRAINT "generation_events_sequence_nonnegative" CHECK ("generation_events"."sequence" >= 0)
);
--> statement-breakpoint
CREATE TABLE "generation_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"job_type" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"lease_owner" text,
	"lease_token" uuid,
	"lease_version" integer DEFAULT 0 NOT NULL,
	"lease_expires_at" timestamp with time zone,
	"last_error" text,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "generation_jobs_id_lease_version_unique" UNIQUE("id","lease_version"),
	CONSTRAINT "generation_jobs_attempt_count_nonnegative" CHECK ("generation_jobs"."attempt_count" >= 0),
	CONSTRAINT "generation_jobs_max_attempts_positive" CHECK ("generation_jobs"."max_attempts" > 0),
	CONSTRAINT "generation_jobs_attempt_limit" CHECK ("generation_jobs"."attempt_count" <= "generation_jobs"."max_attempts"),
	CONSTRAINT "generation_jobs_lease_version_nonnegative" CHECK ("generation_jobs"."lease_version" >= 0),
	CONSTRAINT "generation_jobs_status_check" CHECK ("generation_jobs"."status" in ('pending', 'leased', 'completed', 'failed', 'cancelled')),
	CONSTRAINT "generation_jobs_lease_fields_check" CHECK (("generation_jobs"."status" = 'leased') = ("generation_jobs"."lease_owner" is not null and "generation_jobs"."lease_token" is not null and "generation_jobs"."lease_expires_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "generation_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"session_id" uuid,
	"request_message_id" uuid,
	"assistant_message_id" uuid,
	"client_request_id" text NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"stage" text DEFAULT 'queued' NOT NULL,
	"checkpoint_version" integer DEFAULT 0 NOT NULL,
	"source_content" text,
	"html_content" text,
	"preamble_content" text,
	"title_candidate" text,
	"cancel_requested_at" timestamp with time zone,
	"lease_owner" text,
	"lease_token" uuid,
	"lease_version" integer DEFAULT 0 NOT NULL,
	"lease_expires_at" timestamp with time zone,
	"model" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"error" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "generation_runs_user_id_id_unique" UNIQUE("user_id","id"),
	CONSTRAINT "generation_runs_user_client_request_unique" UNIQUE("user_id","client_request_id"),
	CONSTRAINT "generation_runs_id_checkpoint_version_unique" UNIQUE("id","checkpoint_version"),
	CONSTRAINT "generation_runs_status_check" CHECK ("generation_runs"."status" in ('pending', 'running', 'completed', 'failed', 'cancelled')),
	CONSTRAINT "generation_runs_checkpoint_version_nonnegative" CHECK ("generation_runs"."checkpoint_version" >= 0),
	CONSTRAINT "generation_runs_lease_version_nonnegative" CHECK ("generation_runs"."lease_version" >= 0),
	CONSTRAINT "generation_runs_lease_fields_check" CHECK (("generation_runs"."lease_owner" is null and "generation_runs"."lease_token" is null and "generation_runs"."lease_expires_at" is null) or ("generation_runs"."lease_owner" is not null and "generation_runs"."lease_token" is not null and "generation_runs"."lease_expires_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "generation_stage_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"stage" text NOT NULL,
	"attempt" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"provider" text,
	"model" text,
	"input_tokens" integer,
	"output_tokens" integer,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"error" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "generation_stage_attempts_run_stage_attempt_unique" UNIQUE("run_id","stage","attempt"),
	CONSTRAINT "generation_stage_attempts_attempt_positive" CHECK ("generation_stage_attempts"."attempt" > 0),
	CONSTRAINT "generation_stage_attempts_token_counts" CHECK (coalesce("generation_stage_attempts"."input_tokens", 0) >= 0 and coalesce("generation_stage_attempts"."output_tokens", 0) >= 0),
	CONSTRAINT "generation_stage_attempts_status_check" CHECK ("generation_stage_attempts"."status" in ('pending', 'running', 'completed', 'failed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "learning_exposure_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"event_key" text NOT NULL,
	"event_type" text NOT NULL,
	"language" text NOT NULL,
	"normalized_word" text,
	"concept_id" uuid,
	"message_id" uuid,
	"count" integer DEFAULT 1 NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "learning_exposure_events_user_event_key_unique" UNIQUE("user_id","event_key"),
	CONSTRAINT "learning_exposure_events_event_key_nonempty" CHECK (length(trim("learning_exposure_events"."event_key")) > 0),
	CONSTRAINT "learning_exposure_events_count_positive" CHECK ("learning_exposure_events"."count" > 0),
	CONSTRAINT "learning_exposure_events_target_check" CHECK ("learning_exposure_events"."normalized_word" is not null or "learning_exposure_events"."concept_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "legacy_imports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"source_type" text NOT NULL,
	"source_object_key" text NOT NULL,
	"source_format" text NOT NULL,
	"source_sha256" text NOT NULL,
	"status" text DEFAULT 'uploaded' NOT NULL,
	"warning_count" integer DEFAULT 0 NOT NULL,
	"summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "legacy_imports_user_sha256_unique" UNIQUE("user_id","source_sha256"),
	CONSTRAINT "legacy_imports_sha256_format" CHECK ("legacy_imports"."source_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "legacy_imports_warning_count_nonnegative" CHECK ("legacy_imports"."warning_count" >= 0),
	CONSTRAINT "legacy_imports_status_check" CHECK ("legacy_imports"."status" in ('uploaded', 'validating', 'importing', 'completed', 'completed_with_warnings', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"source" text NOT NULL,
	"source_reference" text,
	"status" text DEFAULT 'active' NOT NULL,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "memberships_source_check" CHECK ("memberships"."source" in ('admin', 'promo', 'manual', 'legacy', 'billing')),
	CONSTRAINT "memberships_status_check" CHECK ("memberships"."status" in ('pending', 'active', 'expired', 'cancelled')),
	CONSTRAINT "memberships_date_order" CHECK ("memberships"."ends_at" is null or "memberships"."ends_at" > "memberships"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "message_attachments" (
	"user_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"attachment_id" uuid NOT NULL,
	"ordinal" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "message_attachments_message_id_attachment_id_pk" PRIMARY KEY("message_id","attachment_id"),
	CONSTRAINT "message_attachments_ordinal_nonnegative" CHECK ("message_attachments"."ordinal" >= 0)
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"parent_id" uuid,
	"ordinal" integer NOT NULL,
	"role" text NOT NULL,
	"status" text DEFAULT 'completed' NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"source_content" text,
	"preamble" text,
	"from_model" text,
	"client_request_id" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messages_user_id_id_unique" UNIQUE("user_id","id"),
	CONSTRAINT "messages_session_ordinal_unique" UNIQUE("session_id","ordinal"),
	CONSTRAINT "messages_ordinal_nonnegative" CHECK ("messages"."ordinal" >= 0),
	CONSTRAINT "messages_role_check" CHECK ("messages"."role" in ('system', 'user', 'assistant', 'tool')),
	CONSTRAINT "messages_status_check" CHECK ("messages"."status" in ('pending', 'streaming', 'completed', 'failed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "object_deletion_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"attachment_id" uuid,
	"storage_provider" text NOT NULL,
	"storage_key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "object_deletion_jobs_storage_object_unique" UNIQUE("storage_provider","storage_key"),
	CONSTRAINT "object_deletion_jobs_attempt_nonnegative" CHECK ("object_deletion_jobs"."attempt_count" >= 0),
	CONSTRAINT "object_deletion_jobs_status_check" CHECK ("object_deletion_jobs"."status" in ('pending', 'leased', 'completed', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "promo_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code_hash" text NOT NULL,
	"duration_days" integer NOT NULL,
	"max_redemptions" integer DEFAULT 1 NOT NULL,
	"redemption_count" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone,
	"disabled_at" timestamp with time zone,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promo_codes_code_hash_unique" UNIQUE("code_hash"),
	CONSTRAINT "promo_codes_hash_format" CHECK ("promo_codes"."code_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "promo_codes_duration_positive" CHECK ("promo_codes"."duration_days" > 0),
	CONSTRAINT "promo_codes_max_redemptions_positive" CHECK ("promo_codes"."max_redemptions" > 0),
	CONSTRAINT "promo_codes_redemption_count_valid" CHECK ("promo_codes"."redemption_count" >= 0 and "promo_codes"."redemption_count" <= "promo_codes"."max_redemptions")
);
--> statement-breakpoint
CREATE TABLE "promo_redemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"promo_code_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"membership_id" uuid,
	"redeemed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promo_redemptions_code_user_unique" UNIQUE("promo_code_id","user_id"),
	CONSTRAINT "promo_redemptions_membership_unique" UNIQUE("membership_id")
);
--> statement-breakpoint
CREATE TABLE "quota_daily" (
	"user_id" uuid NOT NULL,
	"quota_date" date NOT NULL,
	"accepted_count" integer DEFAULT 0 NOT NULL,
	"reserved_count" integer DEFAULT 0 NOT NULL,
	"token_count" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quota_daily_user_id_quota_date_pk" PRIMARY KEY("user_id","quota_date"),
	CONSTRAINT "quota_daily_accepted_nonnegative" CHECK ("quota_daily"."accepted_count" >= 0),
	CONSTRAINT "quota_daily_reserved_nonnegative" CHECK ("quota_daily"."reserved_count" >= 0),
	CONSTRAINT "quota_daily_tokens_nonnegative" CHECK ("quota_daily"."token_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "quota_global_daily" (
	"quota_date" date PRIMARY KEY NOT NULL,
	"accepted_count" integer DEFAULT 0 NOT NULL,
	"reserved_count" integer DEFAULT 0 NOT NULL,
	"token_count" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quota_global_daily_accepted_nonnegative" CHECK ("quota_global_daily"."accepted_count" >= 0),
	CONSTRAINT "quota_global_daily_reserved_nonnegative" CHECK ("quota_global_daily"."reserved_count" >= 0),
	CONSTRAINT "quota_global_daily_tokens_nonnegative" CHECK ("quota_global_daily"."token_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "usage_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"request_key" text NOT NULL,
	"quota_date" date NOT NULL,
	"units" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'reserved' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"committed_at" timestamp with time zone,
	"released_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usage_reservations_user_request_unique" UNIQUE("user_id","request_key"),
	CONSTRAINT "usage_reservations_units_positive" CHECK ("usage_reservations"."units" > 0),
	CONSTRAINT "usage_reservations_status_check" CHECK ("usage_reservations"."status" in ('reserved', 'committed', 'released', 'expired'))
);
--> statement-breakpoint
CREATE TABLE "user_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_settings_version_nonnegative" CHECK ("user_settings"."version" >= 0)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text,
	"email" text,
	"email_verified" timestamp with time zone,
	"image" text,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification_tokens" (
	"identifier" text NOT NULL,
	"token" text NOT NULL,
	"expires" timestamp with time zone NOT NULL,
	CONSTRAINT "verification_tokens_identifier_token_pk" PRIMARY KEY("identifier","token"),
	CONSTRAINT "verification_tokens_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "word_states" (
	"user_id" uuid NOT NULL,
	"language" text NOT NULL,
	"normalized_word" text NOT NULL,
	"display_word" text NOT NULL,
	"reading_exposure_count" integer DEFAULT 0 NOT NULL,
	"production_exposure_count" integer DEFAULT 0 NOT NULL,
	"last_reading_at" timestamp with time zone,
	"last_production_at" timestamp with time zone,
	"false_friend" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "word_states_user_id_language_normalized_word_pk" PRIMARY KEY("user_id","language","normalized_word"),
	CONSTRAINT "word_states_language_nonempty" CHECK (length(trim("word_states"."language")) > 0),
	CONSTRAINT "word_states_normalized_word_nonempty" CHECK (length(trim("word_states"."normalized_word")) > 0),
	CONSTRAINT "word_states_reading_count_nonnegative" CHECK ("word_states"."reading_exposure_count" >= 0),
	CONSTRAINT "word_states_production_count_nonnegative" CHECK ("word_states"."production_exposure_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_accounts" ADD CONSTRAINT "auth_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_user_folder_fk" FOREIGN KEY ("user_id","folder_id") REFERENCES "public"."folders"("user_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_user_parent_fk" FOREIGN KEY ("user_id","parent_session_id") REFERENCES "public"."chat_sessions"("user_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_user_forked_message_fk" FOREIGN KEY ("user_id","forked_from_message_id") REFERENCES "public"."messages"("user_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concept_forms" ADD CONSTRAINT "concept_forms_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concept_forms" ADD CONSTRAINT "concept_forms_user_concept_fk" FOREIGN KEY ("user_id","concept_id") REFERENCES "public"."concept_states"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concept_states" ADD CONSTRAINT "concept_states_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "folders" ADD CONSTRAINT "folders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_events" ADD CONSTRAINT "generation_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_events" ADD CONSTRAINT "generation_events_user_run_fk" FOREIGN KEY ("user_id","run_id") REFERENCES "public"."generation_runs"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD CONSTRAINT "generation_jobs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD CONSTRAINT "generation_jobs_user_run_fk" FOREIGN KEY ("user_id","run_id") REFERENCES "public"."generation_runs"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_user_session_fk" FOREIGN KEY ("user_id","session_id") REFERENCES "public"."chat_sessions"("user_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_user_message_fk" FOREIGN KEY ("user_id","request_message_id") REFERENCES "public"."messages"("user_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_user_assistant_message_fk" FOREIGN KEY ("user_id","assistant_message_id") REFERENCES "public"."messages"("user_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_stage_attempts" ADD CONSTRAINT "generation_stage_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_stage_attempts" ADD CONSTRAINT "generation_stage_attempts_user_run_fk" FOREIGN KEY ("user_id","run_id") REFERENCES "public"."generation_runs"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_exposure_events" ADD CONSTRAINT "learning_exposure_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_exposure_events" ADD CONSTRAINT "learning_exposure_events_user_concept_fk" FOREIGN KEY ("user_id","concept_id") REFERENCES "public"."concept_states"("user_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_exposure_events" ADD CONSTRAINT "learning_exposure_events_user_message_fk" FOREIGN KEY ("user_id","message_id") REFERENCES "public"."messages"("user_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_imports" ADD CONSTRAINT "legacy_imports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_user_message_fk" FOREIGN KEY ("user_id","message_id") REFERENCES "public"."messages"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_user_attachment_fk" FOREIGN KEY ("user_id","attachment_id") REFERENCES "public"."attachments"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_user_session_fk" FOREIGN KEY ("user_id","session_id") REFERENCES "public"."chat_sessions"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_user_parent_fk" FOREIGN KEY ("user_id","parent_id") REFERENCES "public"."messages"("user_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object_deletion_jobs" ADD CONSTRAINT "object_deletion_jobs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "object_deletion_jobs" ADD CONSTRAINT "object_deletion_jobs_attachment_id_attachments_id_fk" FOREIGN KEY ("attachment_id") REFERENCES "public"."attachments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promo_codes" ADD CONSTRAINT "promo_codes_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promo_redemptions" ADD CONSTRAINT "promo_redemptions_promo_code_id_promo_codes_id_fk" FOREIGN KEY ("promo_code_id") REFERENCES "public"."promo_codes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promo_redemptions" ADD CONSTRAINT "promo_redemptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promo_redemptions" ADD CONSTRAINT "promo_redemptions_membership_id_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quota_daily" ADD CONSTRAINT "quota_daily_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_reservations" ADD CONSTRAINT "usage_reservations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_reservations" ADD CONSTRAINT "usage_reservations_quota_daily_fk" FOREIGN KEY ("user_id","quota_date") REFERENCES "public"."quota_daily"("user_id","quota_date") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "word_states" ADD CONSTRAINT "word_states_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attachments_user_created_idx" ON "attachments" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_events_user_created_idx" ON "audit_events" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_events_actor_created_idx" ON "audit_events" USING btree ("actor_user_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_events_type_created_idx" ON "audit_events" USING btree ("event_type","created_at");--> statement-breakpoint
CREATE INDEX "auth_accounts_user_id_idx" ON "auth_accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_id_idx" ON "auth_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_expires_idx" ON "auth_sessions" USING btree ("expires");--> statement-breakpoint
CREATE INDEX "chat_sessions_user_updated_idx" ON "chat_sessions" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "chat_sessions_user_folder_idx" ON "chat_sessions" USING btree ("user_id","folder_id");--> statement-breakpoint
CREATE INDEX "concept_forms_concept_idx" ON "concept_forms" USING btree ("concept_id");--> statement-breakpoint
CREATE INDEX "concept_states_user_language_idx" ON "concept_states" USING btree ("user_id","language");--> statement-breakpoint
CREATE INDEX "folders_user_sort_idx" ON "folders" USING btree ("user_id","sort_order");--> statement-breakpoint
CREATE INDEX "generation_events_run_created_idx" ON "generation_events" USING btree ("run_id","created_at");--> statement-breakpoint
CREATE INDEX "generation_jobs_dispatch_idx" ON "generation_jobs" USING btree ("status","available_at","priority");--> statement-breakpoint
CREATE INDEX "generation_jobs_lease_expiry_idx" ON "generation_jobs" USING btree ("lease_expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "generation_runs_user_assistant_message_unique" ON "generation_runs" USING btree ("user_id","assistant_message_id") WHERE "generation_runs"."assistant_message_id" is not null;--> statement-breakpoint
CREATE INDEX "generation_runs_user_created_idx" ON "generation_runs" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "generation_stage_attempts_run_idx" ON "generation_stage_attempts" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "learning_exposure_events_user_occurred_idx" ON "learning_exposure_events" USING btree ("user_id","occurred_at");--> statement-breakpoint
CREATE INDEX "legacy_imports_user_created_idx" ON "legacy_imports" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_source_reference_unique" ON "memberships" USING btree ("source","source_reference") WHERE "memberships"."source_reference" is not null;--> statement-breakpoint
CREATE INDEX "memberships_user_status_end_idx" ON "memberships" USING btree ("user_id","status","ends_at");--> statement-breakpoint
CREATE INDEX "message_attachments_attachment_idx" ON "message_attachments" USING btree ("attachment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "messages_user_client_request_unique" ON "messages" USING btree ("user_id","client_request_id") WHERE "messages"."client_request_id" is not null;--> statement-breakpoint
CREATE INDEX "messages_session_created_idx" ON "messages" USING btree ("session_id","created_at");--> statement-breakpoint
CREATE INDEX "object_deletion_jobs_dispatch_idx" ON "object_deletion_jobs" USING btree ("status","available_at");--> statement-breakpoint
CREATE INDEX "promo_redemptions_user_idx" ON "promo_redemptions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "usage_reservations_expiry_idx" ON "usage_reservations" USING btree ("status","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_unique" ON "users" USING btree (lower("email")) WHERE "users"."email" is not null;--> statement-breakpoint
CREATE INDEX "verification_tokens_expires_idx" ON "verification_tokens" USING btree ("expires");--> statement-breakpoint
CREATE INDEX "word_states_user_language_idx" ON "word_states" USING btree ("user_id","language");