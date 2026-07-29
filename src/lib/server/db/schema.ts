import { sql } from 'drizzle-orm';
import {
  bigint,
  bigserial,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  type PgTableExtraConfigValue,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
};

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name'),
  email: text('email'),
  emailVerified: timestamp('email_verified', { withTimezone: true }),
  image: text('image'),
  isAdmin: boolean('is_admin').default(false).notNull(),
  disabledAt: timestamp('disabled_at', { withTimezone: true }),
  ...timestamps,
}, (table) => [
  uniqueIndex('users_email_unique').on(sql`lower(${table.email})`).where(sql`${table.email} is not null`),
]);

export const authAccounts = pgTable('auth_accounts', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  provider: text('provider').notNull(),
  providerAccountId: text('provider_account_id').notNull(),
  refresh_token: text('refresh_token'),
  access_token: text('access_token'),
  expires_at: integer('expires_at'),
  token_type: text('token_type'),
  scope: text('scope'),
  id_token: text('id_token'),
  session_state: text('session_state'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.provider, table.providerAccountId] }),
  index('auth_accounts_user_id_idx').on(table.userId),
]);

export const authSessions = pgTable('auth_sessions', {
  sessionToken: text('session_token').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expires: timestamp('expires', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('auth_sessions_user_id_idx').on(table.userId),
  index('auth_sessions_expires_idx').on(table.expires),
]);

export const verificationTokens = pgTable('verification_tokens', {
  identifier: text('identifier').notNull(),
  token: text('token').notNull(),
  expires: timestamp('expires', { withTimezone: true }).notNull(),
}, (table) => [
  primaryKey({ columns: [table.identifier, table.token] }),
  unique('verification_tokens_token_unique').on(table.token),
  index('verification_tokens_expires_idx').on(table.expires),
]);

export const userSettings = pgTable('user_settings', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  settings: jsonb('settings').$type<Record<string, unknown>>().default({}).notNull(),
  version: integer('version').default(0).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check('user_settings_version_nonnegative', sql`${table.version} >= 0`),
]);

export const folders = pgTable('folders', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  ...timestamps,
}, (table) => [
  unique('folders_user_id_id_unique').on(table.userId, table.id),
  index('folders_user_sort_idx').on(table.userId, table.sortOrder),
]);

export const chatSessions = pgTable('chat_sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  folderId: uuid('folder_id'),
  parentSessionId: uuid('parent_session_id'),
  forkedFromMessageId: uuid('forked_from_message_id'),
  title: text('title').notNull(),
  avatar: text('avatar'),
  systemPrompt: text('system_prompt'),
  pinned: boolean('pinned').default(false).notNull(),
  favorite: boolean('favorite').default(false).notNull(),
  messageCount: integer('message_count').default(0).notNull(),
  lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
  revision: integer('revision').default(0).notNull(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  ...timestamps,
}, (table): PgTableExtraConfigValue[] => [
  unique('chat_sessions_user_id_id_unique').on(table.userId, table.id),
  foreignKey({ columns: [table.userId, table.folderId], foreignColumns: [folders.userId, folders.id], name: 'chat_sessions_user_folder_fk' }).onDelete('restrict'),
  foreignKey({ columns: [table.userId, table.parentSessionId], foreignColumns: [table.userId, table.id], name: 'chat_sessions_user_parent_fk' }).onDelete('restrict'),
  foreignKey({ columns: [table.userId, table.forkedFromMessageId], foreignColumns: [messages.userId, messages.id], name: 'chat_sessions_user_forked_message_fk' }).onDelete('restrict'),
  check('chat_sessions_message_count_nonnegative', sql`${table.messageCount} >= 0`),
  check('chat_sessions_revision_nonnegative', sql`${table.revision} >= 0`),
  check('chat_sessions_not_self_parent', sql`${table.parentSessionId} is null or ${table.parentSessionId} <> ${table.id}`),
  index('chat_sessions_user_updated_idx').on(table.userId, table.updatedAt),
  index('chat_sessions_user_folder_idx').on(table.userId, table.folderId),
]);

export const messages = pgTable('messages', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  sessionId: uuid('session_id').notNull(),
  parentId: uuid('parent_id'),
  ordinal: integer('ordinal').notNull(),
  role: text('role').notNull(),
  status: text('status').default('completed').notNull(),
  content: text('content').default('').notNull(),
  sourceContent: text('source_content'),
  preamble: text('preamble'),
  fromModel: text('from_model'),
  clientRequestId: text('client_request_id'),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}).notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  revision: integer('revision').default(0).notNull(),
  importSource: text('import_source'),
  ...timestamps,
}, (table): PgTableExtraConfigValue[] => [
  unique('messages_user_id_id_unique').on(table.userId, table.id),
  unique('messages_session_ordinal_unique').on(table.sessionId, table.ordinal),
  uniqueIndex('messages_user_client_request_unique').on(table.userId, table.clientRequestId).where(sql`${table.clientRequestId} is not null`),
  foreignKey({ columns: [table.userId, table.sessionId], foreignColumns: [chatSessions.userId, chatSessions.id], name: 'messages_user_session_fk' }).onDelete('cascade'),
  foreignKey({ columns: [table.userId, table.parentId], foreignColumns: [table.userId, table.id], name: 'messages_user_parent_fk' }).onDelete('restrict'),
  check('messages_revision_nonnegative', sql`${table.revision} >= 0`),
  check('messages_ordinal_nonnegative', sql`${table.ordinal} >= 0`),
  check('messages_role_check', sql`${table.role} in ('system', 'user', 'assistant', 'tool')`),
  check('messages_status_check', sql`${table.status} in ('pending', 'streaming', 'completed', 'failed', 'cancelled')`),
  index('messages_session_created_idx').on(table.sessionId, table.createdAt),
]);

export const attachments = pgTable('attachments', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  storageProvider: text('storage_provider').default('s3').notNull(),
  storageBucket: text('storage_bucket'),
  storageKey: text('storage_key').notNull(),
  uploadStatus: text('upload_status').default('pending').notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  byteSize: bigint('byte_size', { mode: 'number' }).notNull(),
  sha256: text('sha256'),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  ...timestamps,
}, (table) => [
  unique('attachments_user_id_id_unique').on(table.userId, table.id),
  unique('attachments_storage_object_unique').on(table.storageProvider, table.storageKey),
  check('attachments_byte_size_nonnegative', sql`${table.byteSize} >= 0`),
  check('attachments_sha256_format', sql`${table.sha256} is null or ${table.sha256} ~ '^[0-9a-f]{64}$'`),
  check('attachments_upload_status_check', sql`${table.uploadStatus} in ('pending', 'uploaded', 'verified', 'failed', 'deleting', 'deleted')`),
  index('attachments_user_created_idx').on(table.userId, table.createdAt),
]);

export const messageAttachments = pgTable('message_attachments', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  messageId: uuid('message_id').notNull(),
  attachmentId: uuid('attachment_id').notNull(),
  ordinal: integer('ordinal').default(0).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.messageId, table.attachmentId] }),
  foreignKey({ columns: [table.userId, table.messageId], foreignColumns: [messages.userId, messages.id], name: 'message_attachments_user_message_fk' }).onDelete('cascade'),
  foreignKey({ columns: [table.userId, table.attachmentId], foreignColumns: [attachments.userId, attachments.id], name: 'message_attachments_user_attachment_fk' }).onDelete('cascade'),
  check('message_attachments_ordinal_nonnegative', sql`${table.ordinal} >= 0`),
  unique('message_attachments_message_ordinal_unique').on(table.messageId, table.ordinal),
  index('message_attachments_attachment_idx').on(table.attachmentId),
]);

export const objectDeletionJobs = pgTable('object_deletion_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  attachmentId: uuid('attachment_id').references(() => attachments.id, { onDelete: 'set null' }),
  storageProvider: text('storage_provider').notNull(),
  storageBucket: text('storage_bucket'),
  storageKey: text('storage_key').notNull(),
  status: text('status').default('pending').notNull(),
  attemptCount: integer('attempt_count').default(0).notNull(),
  availableAt: timestamp('available_at', { withTimezone: true }).defaultNow().notNull(),
  leaseToken: uuid('lease_token'),
  leaseVersion: integer('lease_version').default(0).notNull(),
  leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
  lastError: text('last_error'),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  ...timestamps,
}, (table) => [
  unique('object_deletion_jobs_storage_object_unique').on(table.storageProvider, table.storageKey),
  check('object_deletion_jobs_attempt_nonnegative', sql`${table.attemptCount} >= 0`),
  check('object_deletion_jobs_lease_version_nonnegative', sql`${table.leaseVersion} >= 0`),
  check('object_deletion_jobs_lease_fields_check', sql`(${table.status} = 'leased' and ${table.storageBucket} is not null and ${table.leaseToken} is not null and ${table.leaseExpiresAt} is not null) or (${table.status} <> 'leased' and ${table.leaseToken} is null and ${table.leaseExpiresAt} is null)`),
  check('object_deletion_jobs_status_check', sql`${table.status} in ('pending', 'leased', 'completed', 'failed')`),
  index('object_deletion_jobs_dispatch_idx').on(table.status, table.availableAt),
]);

export const wordStates = pgTable('word_states', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  language: text('language').notNull(),
  normalizedWord: text('normalized_word').notNull(),
  displayWord: text('display_word').notNull(),
  readingExposureCount: integer('reading_exposure_count').default(0).notNull(),
  productionExposureCount: integer('production_exposure_count').default(0).notNull(),
  lastReadingAt: timestamp('last_reading_at', { withTimezone: true }),
  lastProductionAt: timestamp('last_production_at', { withTimezone: true }),
  falseFriend: boolean('false_friend').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.language, table.normalizedWord] }),
  check('word_states_language_nonempty', sql`length(trim(${table.language})) > 0`),
  check('word_states_normalized_word_nonempty', sql`length(trim(${table.normalizedWord})) > 0`),
  check('word_states_reading_count_nonnegative', sql`${table.readingExposureCount} >= 0`),
  check('word_states_production_count_nonnegative', sql`${table.productionExposureCount} >= 0`),
  index('word_states_user_language_idx').on(table.userId, table.language),
]);

export const conceptStates = pgTable('concept_states', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  language: text('language').notNull(),
  canonicalKey: text('canonical_key').notNull(),
  displayName: text('display_name').notNull(),
  exposureCount: integer('exposure_count').default(0).notNull(),
  lastResult: text('last_result'),
  lastShownAt: timestamp('last_shown_at', { withTimezone: true }),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}).notNull(),
  ...timestamps,
}, (table) => [
  unique('concept_states_user_id_id_unique').on(table.userId, table.id),
  unique('concept_states_user_language_key_unique').on(table.userId, table.language, table.canonicalKey),
  check('concept_states_exposure_count_nonnegative', sql`${table.exposureCount} >= 0`),
  check('concept_states_last_result_check', sql`${table.lastResult} is null or ${table.lastResult} in ('read', 'skip-fast', 'skip-slow')`),
  index('concept_states_user_language_idx').on(table.userId, table.language),
]);

export const conceptForms = pgTable('concept_forms', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  conceptId: uuid('concept_id').notNull(),
  form: text('form').notNull(),
  firstShownAt: timestamp('first_shown_at', { withTimezone: true }).defaultNow().notNull(),
  lastShownAt: timestamp('last_shown_at', { withTimezone: true }).defaultNow().notNull(),
  exposureCount: integer('exposure_count').default(1).notNull(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.conceptId, table.form] }),
  foreignKey({ columns: [table.userId, table.conceptId], foreignColumns: [conceptStates.userId, conceptStates.id], name: 'concept_forms_user_concept_fk' }).onDelete('cascade'),
  check('concept_forms_form_nonempty', sql`length(trim(${table.form})) > 0`),
  check('concept_forms_exposure_count_positive', sql`${table.exposureCount} > 0`),
  index('concept_forms_concept_idx').on(table.conceptId),
]);

export const learningExposureEvents = pgTable('learning_exposure_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  eventKey: text('event_key').notNull(),
  eventType: text('event_type').notNull(),
  language: text('language').notNull(),
  normalizedWord: text('normalized_word'),
  conceptId: uuid('concept_id'),
  messageId: uuid('message_id'),
  count: integer('count').default(1).notNull(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull(),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}).notNull(),
}, (table) => [
  unique('learning_exposure_events_user_event_key_unique').on(table.userId, table.eventKey),
  foreignKey({ columns: [table.userId, table.conceptId], foreignColumns: [conceptStates.userId, conceptStates.id], name: 'learning_exposure_events_user_concept_fk' }).onDelete('restrict'),
  foreignKey({ columns: [table.userId, table.messageId], foreignColumns: [messages.userId, messages.id], name: 'learning_exposure_events_user_message_fk' }).onDelete('restrict'),
  check('learning_exposure_events_event_key_nonempty', sql`length(trim(${table.eventKey})) > 0`),
  check('learning_exposure_events_count_positive', sql`${table.count} > 0`),
  check('learning_exposure_events_target_check', sql`${table.normalizedWord} is not null or ${table.conceptId} is not null`),
  index('learning_exposure_events_user_occurred_idx').on(table.userId, table.occurredAt),
]);

export const quotaDaily = pgTable('quota_daily', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  quotaDate: date('quota_date', { mode: 'string' }).notNull(),
  acceptedCount: integer('accepted_count').default(0).notNull(),
  reservedCount: integer('reserved_count').default(0).notNull(),
  tokenCount: bigint('token_count', { mode: 'number' }).default(0).notNull(),
  pointsUsed: integer('points_used').default(0).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.quotaDate] }),
  check('quota_daily_accepted_nonnegative', sql`${table.acceptedCount} >= 0`),
  check('quota_daily_reserved_nonnegative', sql`${table.reservedCount} >= 0`),
  check('quota_daily_tokens_nonnegative', sql`${table.tokenCount} >= 0`),
  check('quota_daily_points_nonnegative', sql`${table.pointsUsed} >= 0`),
]);

export const quotaGlobalDaily = pgTable('quota_global_daily', {
  quotaDate: date('quota_date', { mode: 'string' }).primaryKey(),
  acceptedCount: integer('accepted_count').default(0).notNull(),
  reservedCount: integer('reserved_count').default(0).notNull(),
  tokenCount: bigint('token_count', { mode: 'number' }).default(0).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check('quota_global_daily_accepted_nonnegative', sql`${table.acceptedCount} >= 0`),
  check('quota_global_daily_reserved_nonnegative', sql`${table.reservedCount} >= 0`),
  check('quota_global_daily_tokens_nonnegative', sql`${table.tokenCount} >= 0`),
]);

export const usageReservations = pgTable('usage_reservations', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  requestKey: text('request_key').notNull(),
  quotaDate: date('quota_date', { mode: 'string' }).notNull(),
  units: integer('units').default(1).notNull(),
  status: text('status').default('reserved').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  committedAt: timestamp('committed_at', { withTimezone: true }),
  releasedAt: timestamp('released_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique('usage_reservations_user_request_unique').on(table.userId, table.requestKey),
  foreignKey({ columns: [table.userId, table.quotaDate], foreignColumns: [quotaDaily.userId, quotaDaily.quotaDate], name: 'usage_reservations_quota_daily_fk' }).onDelete('cascade'),
  check('usage_reservations_units_positive', sql`${table.units} > 0`),
  check('usage_reservations_status_check', sql`${table.status} in ('reserved', 'committed', 'released', 'expired')`),
  index('usage_reservations_expiry_idx').on(table.status, table.expiresAt),
]);

export const memberships = pgTable('memberships', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  source: text('source').notNull(),
  sourceReference: text('source_reference'),
  status: text('status').default('active').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).defaultNow().notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  // Stripe subscription linkage. Nullable because 'admin'/'promo'/'manual'/'legacy' sourced
  // memberships never touch Stripe. stripeSubscriptionStatus mirrors Stripe's own status enum
  // (active/past_due/canceled/...) verbatim from webhooks; it is intentionally kept separate from
  // `status` above, which is Melody's own pending/active/expired/cancelled lifecycle and may lag
  // behind Stripe by design (e.g. grace periods) or be driven by non-billing sources.
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  stripeSubscriptionStatus: text('stripe_subscription_status'),
  currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}).notNull(),
  ...timestamps,
}, (table) => [
  uniqueIndex('memberships_source_reference_unique').on(table.source, table.sourceReference).where(sql`${table.sourceReference} is not null`),
  // stripeSubscriptionId is globally unique on Stripe's side and each row here represents one
  // subscription lifecycle, so a partial unique index (nulls excluded) is safe and helps webhook
  // handlers upsert-by-subscription-id. stripeCustomerId is deliberately NOT unique: a single
  // Stripe customer can accumulate multiple membership rows over time (cancel + resubscribe,
  // plan switches that create a new subscription, etc.), so uniqueness would break re-subscription
  // flows; a plain index is enough to look up "all memberships for this customer".
  uniqueIndex('memberships_stripe_subscription_id_unique').on(table.stripeSubscriptionId).where(sql`${table.stripeSubscriptionId} is not null`),
  index('memberships_stripe_customer_id_idx').on(table.stripeCustomerId),
  check('memberships_source_check', sql`${table.source} in ('admin', 'promo', 'manual', 'legacy', 'billing')`),
  check('memberships_status_check', sql`${table.status} in ('pending', 'active', 'expired', 'cancelled')`),
  check('memberships_date_order', sql`${table.endsAt} is null or ${table.endsAt} > ${table.startsAt}`),
  index('memberships_user_status_end_idx').on(table.userId, table.status, table.endsAt),
]);

export const promoCodes = pgTable('promo_codes', {
  id: uuid('id').defaultRandom().primaryKey(),
  codeHash: text('code_hash').notNull().unique(),
  durationDays: integer('duration_days').notNull(),
  maxRedemptions: integer('max_redemptions').default(1).notNull(),
  redemptionCount: integer('redemption_count').default(0).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  disabledAt: timestamp('disabled_at', { withTimezone: true }),
  createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  // Prepared for the upcoming "promo code redeems a subscription" work: `kind` lets a future
  // migration branch redemption behaviour (plain duration extension vs. granting a specific
  // Stripe plan / a bundle of points) without touching this migration again, and `metadata` is
  // where such redemption-time parameters (e.g. target plan id, bonus points) can live. Not
  // consumed anywhere yet - route logic for this is explicitly out of scope for this step.
  kind: text('kind').default('membership_extension').notNull(),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check('promo_codes_hash_format', sql`${table.codeHash} ~ '^[0-9a-f]{64}$'`),
  check('promo_codes_duration_positive', sql`${table.durationDays} > 0`),
  check('promo_codes_max_redemptions_positive', sql`${table.maxRedemptions} > 0`),
  check('promo_codes_redemption_count_valid', sql`${table.redemptionCount} >= 0 and ${table.redemptionCount} <= ${table.maxRedemptions}`),
  check('promo_codes_kind_check', sql`${table.kind} in ('membership_extension', 'subscription_grant', 'points_grant')`),
]);

export const promoRedemptions = pgTable('promo_redemptions', {
  id: uuid('id').defaultRandom().primaryKey(),
  promoCodeId: uuid('promo_code_id').notNull().references(() => promoCodes.id, { onDelete: 'restrict' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  membershipId: uuid('membership_id').references(() => memberships.id, { onDelete: 'set null' }),
  redeemedAt: timestamp('redeemed_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique('promo_redemptions_code_user_unique').on(table.promoCodeId, table.userId),
  unique('promo_redemptions_membership_unique').on(table.membershipId),
  index('promo_redemptions_user_idx').on(table.userId),
]);

// Points ledger: mirrors the split already used by quotaDaily (materialized per-day counters)
// vs. usageReservations (append-only movement log) for the daily quota system. Here
// pointsBalances is the "current state" table a spend-check reads on the hot path (single row
// per user, no need to SUM a growing history table for every request), while pointsLedger is the
// append-only audit trail every balance mutation must also write to. Balances are the source of
// truth for "how many points does this user have right now"; the ledger exists for
// auditability/debugging and to reconstruct balances if needed, not as the primary read path.
export const pointsBalances = pgTable('points_balances', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  // Purchased points never expire (one-off purchases). Gifted points are granted per billing
  // period by an active subscription and are zeroed out on expiry/downgrade - see
  // giftedPointsExpireAt below, which lets a lazy check (similar to get-saas's isExpired
  // comparison against subscriptionCurrentPeriodEnd) detect staleness without a cron job.
  purchasedPoints: integer('purchased_points').default(0).notNull(),
  giftedPoints: integer('gifted_points').default(0).notNull(),
  giftedPointsExpireAt: timestamp('gifted_points_expire_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check('points_balances_purchased_nonnegative', sql`${table.purchasedPoints} >= 0`),
  check('points_balances_gifted_nonnegative', sql`${table.giftedPoints} >= 0`),
]);

export const pointsLedger = pgTable('points_ledger', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  // Signed delta applied to the corresponding pointsBalances column (positive for grants,
  // negative for spends/expirations), so a row's own sign tells you the direction without
  // needing to also branch on `action`.
  points: integer('points').notNull(),
  pointsType: text('points_type').notNull(),
  action: text('action').notNull(),
  description: text('description'),
  // Optional linkage back to the membership (e.g. subscription renewal) or Stripe event that
  // caused this ledger entry. membershipId is a real FK since memberships is in this database;
  // stripeEventId is plain text (no FK - Stripe events aren't a local table) and doubles as an
  // idempotency key candidate for webhook handlers in the next step.
  membershipId: uuid('membership_id').references(() => memberships.id, { onDelete: 'set null' }),
  stripeEventId: text('stripe_event_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check('points_ledger_points_type_check', sql`${table.pointsType} in ('purchased', 'gifted')`),
  check('points_ledger_action_check', sql`${table.action} in ('grant', 'use', 'expire', 'refund', 'adjustment')`),
  index('points_ledger_user_created_idx').on(table.userId, table.createdAt),
  index('points_ledger_membership_idx').on(table.membershipId),
  // Webhook delivery can retry or arrive out of order; a partial unique index on stripeEventId
  // (nulls excluded, since manual/promo grants have no Stripe event) lets grant/refund handlers
  // upsert-by-event-id and safely no-op on redelivery instead of double-crediting points.
  uniqueIndex('points_ledger_stripe_event_id_unique').on(table.stripeEventId).where(sql`${table.stripeEventId} is not null`),
]);

export const questionRuns = pgTable('question_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check('question_runs_token_hash_format', sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`),
  index('question_runs_user_expiry_idx').on(table.userId, table.expiresAt),
]);

export const questionRunStages = pgTable('question_run_stages', {
  runId: uuid('run_id').notNull().references(() => questionRuns.id, { onDelete: 'cascade' }),
  stage: text('stage').notNull(),
  inputTokens: integer('input_tokens'),
  outputTokens: integer('output_tokens'),
  pointsCost: integer('points_cost'),
  freePointsUsed: integer('free_points_used'),
  balancePointsUsed: integer('balance_points_used'),
  settledAt: timestamp('settled_at', { withTimezone: true }),
  usedAt: timestamp('used_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.runId, table.stage] }),
  check('question_run_stages_stage_check', sql`${table.stage} in ('direct', 'html', 'preamble', 'source')`),
  check('question_run_stages_usage_nonnegative', sql`coalesce(${table.inputTokens}, 0) >= 0 and coalesce(${table.outputTokens}, 0) >= 0 and coalesce(${table.pointsCost}, 0) >= 0 and coalesce(${table.freePointsUsed}, 0) >= 0 and coalesce(${table.balancePointsUsed}, 0) >= 0`),
]);

export const generationRuns = pgTable('generation_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  sessionId: uuid('session_id'),
  requestMessageId: uuid('request_message_id'),
  assistantMessageId: uuid('assistant_message_id'),
  clientRequestId: text('client_request_id').notNull(),
  requestFingerprint: text('request_fingerprint').default('').notNull(),
  kind: text('kind').notNull(),
  status: text('status').default('pending').notNull(),
  stage: text('stage').default('queued').notNull(),
  checkpointVersion: integer('checkpoint_version').default(0).notNull(),
  nextEventSequence: integer('next_event_sequence').default(1).notNull(),
  mode: text('mode').default('source_html').notNull(),
  sourceProvider: text('source_provider'),
  sourceModel: text('source_model'),
  htmlProvider: text('html_provider'),
  htmlModel: text('html_model'),
  preambleProvider: text('preamble_provider'),
  preambleModel: text('preamble_model'),
  reasoningEffort: text('reasoning_effort'),
  webSearch: boolean('web_search').default(false).notNull(),
  preambleStatus: text('preamble_status').default('pending').notNull(),
  attempt: integer('attempt').default(0).notNull(),
  configuration: jsonb('configuration').$type<Record<string, unknown>>().default({}).notNull(),
  sourceContent: text('source_content'),
  htmlContent: text('html_content'),
  preambleContent: text('preamble_content'),
  titleCandidate: text('title_candidate'),
  cancelRequestedAt: timestamp('cancel_requested_at', { withTimezone: true }),
  leaseOwner: text('lease_owner'),
  leaseToken: uuid('lease_token'),
  leaseVersion: integer('lease_version').default(0).notNull(),
  leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
  model: text('model'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  error: jsonb('error').$type<Record<string, unknown>>(),
  ...timestamps,
}, (table) => [
  unique('generation_runs_user_id_id_unique').on(table.userId, table.id),
  unique('generation_runs_user_client_request_unique').on(table.userId, table.clientRequestId),
  uniqueIndex('generation_runs_user_assistant_message_unique').on(table.userId, table.assistantMessageId).where(sql`${table.assistantMessageId} is not null`),
  unique('generation_runs_id_checkpoint_version_unique').on(table.id, table.checkpointVersion),
  foreignKey({ columns: [table.userId, table.sessionId], foreignColumns: [chatSessions.userId, chatSessions.id], name: 'generation_runs_user_session_fk' }).onDelete('cascade'),
  foreignKey({ columns: [table.userId, table.requestMessageId], foreignColumns: [messages.userId, messages.id], name: 'generation_runs_user_message_fk' }).onDelete('cascade'),
  foreignKey({ columns: [table.userId, table.assistantMessageId], foreignColumns: [messages.userId, messages.id], name: 'generation_runs_user_assistant_message_fk' }).onDelete('cascade'),
  check('generation_runs_status_check', sql`${table.status} in ('pending', 'running', 'completed', 'failed', 'cancelled')`),
  check('generation_runs_checkpoint_version_nonnegative', sql`${table.checkpointVersion} >= 0`),
  check('generation_runs_request_fingerprint_format', sql`${table.requestFingerprint} ~ '^[0-9a-f]{64}$' or ${table.requestFingerprint} = ''`),
  check('generation_runs_next_event_sequence_positive', sql`${table.nextEventSequence} > 0`),
  check('generation_runs_attempt_nonnegative', sql`${table.attempt} >= 0`),
  check('generation_runs_mode_check', sql`${table.mode} in ('direct_html', 'source_html')`),
  check('generation_runs_preamble_status_check', sql`${table.preambleStatus} in ('pending', 'running', 'completed', 'degraded')`),
  check('generation_runs_lease_version_nonnegative', sql`${table.leaseVersion} >= 0`),
  check('generation_runs_lease_fields_check', sql`(${table.leaseOwner} is null and ${table.leaseToken} is null and ${table.leaseExpiresAt} is null) or (${table.leaseOwner} is not null and ${table.leaseToken} is not null and ${table.leaseExpiresAt} is not null)`),
  index('generation_runs_user_created_idx').on(table.userId, table.createdAt),
]);

export const generationEvents = pgTable('generation_events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  runId: uuid('run_id').notNull(),
  sequence: integer('sequence').notNull(),
  eventType: text('event_type').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({ columns: [table.userId, table.runId], foreignColumns: [generationRuns.userId, generationRuns.id], name: 'generation_events_user_run_fk' }).onDelete('cascade'),
  unique('generation_events_run_sequence_unique').on(table.runId, table.sequence),
  check('generation_events_sequence_nonnegative', sql`${table.sequence} >= 0`),
  index('generation_events_run_created_idx').on(table.runId, table.createdAt),
]);

export const generationStageAttempts = pgTable('generation_stage_attempts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  runId: uuid('run_id').notNull(),
  stage: text('stage').notNull(),
  attempt: integer('attempt').notNull(),
  status: text('status').default('pending').notNull(),
  provider: text('provider'),
  model: text('model'),
  inputTokens: integer('input_tokens'),
  outputTokens: integer('output_tokens'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  error: jsonb('error').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({ columns: [table.userId, table.runId], foreignColumns: [generationRuns.userId, generationRuns.id], name: 'generation_stage_attempts_user_run_fk' }).onDelete('cascade'),
  unique('generation_stage_attempts_run_stage_attempt_unique').on(table.runId, table.stage, table.attempt),
  check('generation_stage_attempts_attempt_positive', sql`${table.attempt} > 0`),
  check('generation_stage_attempts_token_counts', sql`coalesce(${table.inputTokens}, 0) >= 0 and coalesce(${table.outputTokens}, 0) >= 0`),
  check('generation_stage_attempts_status_check', sql`${table.status} in ('pending', 'running', 'completed', 'failed', 'cancelled')`),
  index('generation_stage_attempts_run_idx').on(table.runId),
]);

export const generationJobs = pgTable('generation_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  runId: uuid('run_id').notNull(),
  jobType: text('job_type').notNull(),
  status: text('status').default('pending').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().default({}).notNull(),
  priority: integer('priority').default(0).notNull(),
  availableAt: timestamp('available_at', { withTimezone: true }).defaultNow().notNull(),
  attemptCount: integer('attempt_count').default(0).notNull(),
  maxAttempts: integer('max_attempts').default(3).notNull(),
  leaseOwner: text('lease_owner'),
  leaseToken: uuid('lease_token'),
  leaseVersion: integer('lease_version').default(0).notNull(),
  leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
  lastError: text('last_error'),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  ...timestamps,
}, (table) => [
  foreignKey({ columns: [table.userId, table.runId], foreignColumns: [generationRuns.userId, generationRuns.id], name: 'generation_jobs_user_run_fk' }).onDelete('cascade'),
  check('generation_jobs_attempt_count_nonnegative', sql`${table.attemptCount} >= 0`),
  check('generation_jobs_max_attempts_positive', sql`${table.maxAttempts} > 0`),
  check('generation_jobs_attempt_limit', sql`${table.attemptCount} <= ${table.maxAttempts}`),
  check('generation_jobs_lease_version_nonnegative', sql`${table.leaseVersion} >= 0`),
  check('generation_jobs_status_check', sql`${table.status} in ('pending', 'leased', 'completed', 'failed', 'cancelled')`),
  check('generation_jobs_lease_fields_check', sql`(${table.status} = 'leased') = (${table.leaseOwner} is not null and ${table.leaseToken} is not null and ${table.leaseExpiresAt} is not null)`),
  unique('generation_jobs_id_lease_version_unique').on(table.id, table.leaseVersion),
  index('generation_jobs_dispatch_idx').on(table.status, table.availableAt, table.priority),
  index('generation_jobs_lease_expiry_idx').on(table.leaseExpiresAt),
]);

export const legacyImports = pgTable('legacy_imports', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  sourceType: text('source_type').notNull(),
  sourceObjectKey: text('source_object_key').notNull(),
  sourceFormat: text('source_format').notNull(),
  sourceSha256: text('source_sha256').notNull(),
  status: text('status').default('uploaded').notNull(),
  warningCount: integer('warning_count').default(0).notNull(),
  summary: jsonb('summary').$type<Record<string, unknown>>().default({}).notNull(),
  error: text('error'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique('legacy_imports_user_sha256_unique').on(table.userId, table.sourceSha256),
  check('legacy_imports_sha256_format', sql`${table.sourceSha256} ~ '^[0-9a-f]{64}$'`),
  check('legacy_imports_warning_count_nonnegative', sql`${table.warningCount} >= 0`),
  check('legacy_imports_status_check', sql`${table.status} in ('uploaded', 'validating', 'importing', 'completed', 'completed_with_warnings', 'failed')`),
  index('legacy_imports_user_created_idx').on(table.userId, table.createdAt),
]);

export const auditEvents = pgTable('audit_events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  eventType: text('event_type').notNull(),
  subjectType: text('subject_type'),
  subjectId: text('subject_id'),
  requestId: text('request_id'),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  payload: jsonb('payload').$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('audit_events_user_created_idx').on(table.userId, table.createdAt),
  index('audit_events_actor_created_idx').on(table.actorUserId, table.createdAt),
  index('audit_events_type_created_idx').on(table.eventType, table.createdAt),
]);
