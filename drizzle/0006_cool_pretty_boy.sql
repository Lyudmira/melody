CREATE TABLE "points_balances" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"purchased_points" integer DEFAULT 0 NOT NULL,
	"gifted_points" integer DEFAULT 0 NOT NULL,
	"gifted_points_expire_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "points_balances_purchased_nonnegative" CHECK ("points_balances"."purchased_points" >= 0),
	CONSTRAINT "points_balances_gifted_nonnegative" CHECK ("points_balances"."gifted_points" >= 0)
);
--> statement-breakpoint
CREATE TABLE "points_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"points" integer NOT NULL,
	"points_type" text NOT NULL,
	"action" text NOT NULL,
	"description" text,
	"membership_id" uuid,
	"stripe_event_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "points_ledger_points_type_check" CHECK ("points_ledger"."points_type" in ('purchased', 'gifted')),
	CONSTRAINT "points_ledger_action_check" CHECK ("points_ledger"."action" in ('grant', 'use', 'expire', 'refund', 'adjustment'))
);
--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "stripe_customer_id" text;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "stripe_subscription_id" text;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "stripe_subscription_status" text;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "current_period_end" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "promo_codes" ADD COLUMN "kind" text DEFAULT 'membership_extension' NOT NULL;--> statement-breakpoint
ALTER TABLE "promo_codes" ADD COLUMN "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "points_balances" ADD CONSTRAINT "points_balances_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "points_ledger" ADD CONSTRAINT "points_ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "points_ledger" ADD CONSTRAINT "points_ledger_membership_id_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "points_ledger_user_created_idx" ON "points_ledger" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "points_ledger_membership_idx" ON "points_ledger" USING btree ("membership_id");--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_stripe_subscription_id_unique" ON "memberships" USING btree ("stripe_subscription_id") WHERE "memberships"."stripe_subscription_id" is not null;--> statement-breakpoint
CREATE INDEX "memberships_stripe_customer_id_idx" ON "memberships" USING btree ("stripe_customer_id");--> statement-breakpoint
ALTER TABLE "promo_codes" ADD CONSTRAINT "promo_codes_kind_check" CHECK ("promo_codes"."kind" in ('membership_extension', 'subscription_grant', 'points_grant'));