import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { getTableColumns, getTableName, getTableUniqueName, is } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import * as schema from './schema';

const expectedTables = [
  'attachments', 'audit_events', 'auth_accounts', 'auth_sessions', 'chat_sessions',
  'concept_forms', 'concept_states', 'folders', 'generation_events', 'generation_jobs',
  'generation_runs', 'generation_stage_attempts', 'learning_exposure_events', 'legacy_imports',
  'memberships', 'message_attachments', 'messages', 'object_deletion_jobs', 'points_balances',
  'points_ledger', 'promo_codes',
  'promo_redemptions', 'question_run_stages', 'question_runs', 'quota_daily', 'quota_global_daily', 'usage_reservations', 'user_settings', 'users',
  'verification_tokens', 'word_states',
];

describe('PostgreSQL domain schema', () => {
  it('exports the complete initial table set', () => {
    const tables = Object.values(schema).filter((value) => is(value, PgTable));
    const tableNames = tables.map((table) => getTableName(table)).sort();

    expect(tableNames).toEqual(expectedTables);
    expect(new Set(tables.map((table) => getTableUniqueName(table))).size).toBe(expectedTables.length);
  });

  it('exports the corrected durable columns directly from the schema', () => {
    expect(Object.keys(getTableColumns(schema.chatSessions))).toEqual(expect.arrayContaining([
      'avatar', 'systemPrompt', 'parentSessionId', 'forkedFromMessageId', 'messageCount', 'lastMessageAt', 'revision',
    ]));
    expect(Object.keys(getTableColumns(schema.messages))).toEqual(expect.arrayContaining(['preamble', 'fromModel', 'completedAt', 'revision', 'importSource']));
    expect(Object.keys(getTableColumns(schema.wordStates))).toEqual([
      'userId', 'language', 'normalizedWord', 'displayWord', 'readingExposureCount',
      'productionExposureCount', 'lastReadingAt', 'lastProductionAt', 'falseFriend',
      'createdAt', 'updatedAt',
    ]);
    expect(Object.keys(getTableColumns(schema.conceptStates))).toEqual(expect.arrayContaining([
      'exposureCount', 'lastResult', 'lastShownAt',
    ]));
    expect(Object.keys(getTableColumns(schema.conceptStates))).not.toContain('familiarity');
    expect(Object.keys(getTableColumns(schema.learningExposureEvents))).toContain('eventKey');
    expect(Object.keys(getTableColumns(schema.generationRuns))).toEqual(expect.arrayContaining([
      'assistantMessageId', 'stage', 'checkpointVersion', 'sourceContent', 'htmlContent',
      'preambleContent', 'titleCandidate', 'cancelRequestedAt', 'leaseOwner', 'leaseToken',
      'leaseVersion', 'leaseExpiresAt',
    ]));
    expect(Object.keys(getTableColumns(schema.legacyImports))).toEqual(expect.arrayContaining([
      'sourceObjectKey', 'sourceFormat', 'warningCount',
    ]));
    expect(Object.keys(getTableColumns(schema.userSettings))).toContain('version');
    expect(Object.keys(getTableColumns(schema.users))).toContain('isAdmin');
    expect(Object.keys(getTableColumns(schema.conceptForms))).toEqual([
      'userId', 'conceptId', 'form', 'firstShownAt', 'lastShownAt', 'exposureCount',
    ]);
    expect(Object.keys(getTableColumns(schema.memberships))).toEqual(expect.arrayContaining([
      'stripeCustomerId', 'stripeSubscriptionId', 'stripeSubscriptionStatus', 'currentPeriodEnd',
    ]));
    expect(Object.keys(getTableColumns(schema.promoCodes))).toEqual(expect.arrayContaining([
      'kind', 'metadata',
    ]));
    expect(Object.keys(getTableColumns(schema.pointsBalances))).toEqual([
      'userId', 'purchasedPoints', 'giftedPoints', 'giftedPointsExpireAt', 'updatedAt',
    ]);
    expect(Object.keys(getTableColumns(schema.pointsLedger))).toEqual(expect.arrayContaining([
      'userId', 'points', 'pointsType', 'action', 'description', 'membershipId', 'stripeEventId', 'createdAt',
    ]));
  });

  it('adds the administrator role through an incremental migration', () => {
    const migration = readFileSync(resolve(process.cwd(), 'drizzle/0001_chilly_ben_urich.sql'), 'utf8');
    expect(migration).toContain('ALTER TABLE \"users\" ADD COLUMN \"is_admin\" boolean DEFAULT false NOT NULL');
  });

  it('adds workspace repository fields and deletion semantics incrementally', () => {
    const migration = readFileSync(resolve(process.cwd(), 'drizzle/0003_sour_lila_cheney.sql'), 'utf8');
    for (const fragment of [
      '"message_count" integer DEFAULT 0 NOT NULL', '"last_message_at" timestamp with time zone',
      '"completed_at" timestamp with time zone', '"import_source" text',
      'chat_sessions_message_count_nonnegative', 'messages_revision_nonnegative',
      'ON DELETE cascade', 'UPDATE "chat_sessions" AS session',
    ]) expect(migration).toContain(fragment);
    for (const constraint of [
      'chat_sessions_user_folder_fk', 'chat_sessions_user_parent_fk',
      'chat_sessions_user_forked_message_fk', 'messages_user_parent_fk',
    ]) {
      const initial = readFileSync(resolve(process.cwd(), 'drizzle/0000_moaning_lady_vermin.sql'), 'utf8');
      expect(initial).toMatch(new RegExp(`${constraint}[^;]+ON DELETE restrict`));
    }
    expect(migration).not.toMatch(/chat_sessions_user_(?:folder|parent|forked_message)_fk[^;]+ON DELETE set null/);
    expect(migration).not.toMatch(/messages_user_parent_fk[^;]+ON DELETE set null/);
  });

  it('adds attachment object lifecycle fields and reliable deletion claims incrementally', () => {
    const migration = readFileSync(resolve(process.cwd(), 'drizzle/0004_noisy_jackpot.sql'), 'utf8');
    for (const fragment of ['"upload_status" text', '"storage_bucket" text', '"verified_at" timestamp with time zone', '"lease_token" uuid', '"lease_version" integer', '"lease_expires_at" timestamp with time zone', 'object_deletion_jobs_lease_fields_check', 'Lease invalidated by fencing migration', 'attachments_upload_status_check', 'message_attachments_message_ordinal_unique']) expect(migration).toContain(fragment);
    const processor = readFileSync(resolve(process.cwd(), 'src/lib/server/attachments/deletion.ts'), 'utf8');
    expect(processor).toContain('FOR UPDATE SKIP LOCKED');
  });

  it('keeps critical tenancy, idempotency, and lease constraints in the migration', () => {
    const migration = readFileSync(resolve(process.cwd(), 'drizzle/0000_moaning_lady_vermin.sql'), 'utf8');

    for (const constraint of [
      'auth_accounts_provider_provider_account_id_pk',
      'messages_session_ordinal_unique',
      'messages_user_client_request_unique',
      'word_states_user_id_language_normalized_word_pk',
      'word_states_reading_count_nonnegative',
      'word_states_production_count_nonnegative',
      'concept_states_last_result_check',
      'learning_exposure_events_user_event_key_unique',
      'learning_exposure_events_event_key_nonempty',
      'concept_forms_user_id_concept_id_form_pk',
      'chat_sessions_user_parent_fk',
      'chat_sessions_user_forked_message_fk',
      'chat_sessions_not_self_parent',
      'user_settings_version_nonnegative',
      'generation_runs_user_assistant_message_unique',
      'generation_runs_id_checkpoint_version_unique',
      'generation_runs_lease_fields_check',
      'generation_jobs_id_lease_version_unique',
      'generation_jobs_lease_fields_check',
      'legacy_imports_user_sha256_unique',
      'legacy_imports_warning_count_nonnegative',
    ]) {
      expect(migration).toContain(constraint);
    }

    expect(migration).toContain('messages_user_session_fk');
    expect(migration).toContain('message_attachments_user_attachment_fk');
    expect(migration).toContain('generation_jobs_dispatch_idx');

    for (const column of [
      '"avatar" text', '"system_prompt" text', '"parent_session_id" uuid', '"forked_from_message_id" uuid',
      '"preamble" text', '"from_model" text', '"assistant_message_id" uuid', '"stage" text',
      '"checkpoint_version" integer', '"source_content" text', '"html_content" text',
      '"preamble_content" text', '"title_candidate" text', '"cancel_requested_at" timestamp with time zone',
      '"source_object_key" text', '"source_format" text', '"warning_count" integer',
      '"last_reading_at" timestamp with time zone', '"last_production_at" timestamp with time zone',
      '"false_friend" boolean', '"last_result" text', '"last_shown_at" timestamp with time zone',
      '"event_key" text',
    ]) {
      expect(migration).toContain(column);
    }

    expect(migration).toContain('CREATE TABLE "quota_global_daily"');
    expect(migration).toContain('object_deletion_jobs_user_id_users_id_fk');
    expect(migration).toContain('ON DELETE set null');
    expect(migration).toContain("'completed_with_warnings'");
    expect(migration).not.toContain('concept_forms_user_language_normalized_unique');
    expect(migration).not.toContain('"normalized_form"');
    expect(migration).not.toContain('"known" boolean');
    expect(migration).not.toContain('"familiarity" integer');
    expect(migration).not.toContain('"last_exposed_at" timestamp with time zone');
    expect(migration).toContain("in ('read', 'skip-fast', 'skip-slow')");
  });
});
