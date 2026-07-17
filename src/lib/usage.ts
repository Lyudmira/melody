import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export const FREE_DAILY_USER_LIMIT = 10;
export const FREE_DAILY_GLOBAL_LIMIT = 500;
export const PROMO_MEMBERSHIP_DAYS = 30;

const dataDir = process.env.MELODY_SERVER_DATA_DIR?.trim() || path.join(process.cwd(), 'data');
const databasePath = process.env.MELODY_USAGE_DB_PATH?.trim() || path.join(dataDir, 'melody.sqlite');
mkdirSync(path.dirname(databasePath), { recursive: true });

const database = new Database(databasePath);
database.pragma('journal_mode = WAL');
database.pragma('busy_timeout = 5000');
database.exec(`
  CREATE TABLE IF NOT EXISTS accounts (
    account_key TEXT PRIMARY KEY,
    membership_expires_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS promo_codes (
    code_hash TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL,
    duration_days INTEGER NOT NULL,
    redeemed_at INTEGER,
    redeemed_by TEXT
  );
  CREATE TABLE IF NOT EXISTS question_runs (
    token_hash TEXT PRIMARY KEY,
    account_key TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS question_run_stages (
    token_hash TEXT NOT NULL,
    stage TEXT NOT NULL,
    used_at INTEGER NOT NULL,
    PRIMARY KEY (token_hash, stage)
  );
  CREATE TABLE IF NOT EXISTS usage_daily (
    day TEXT NOT NULL,
    account_key TEXT NOT NULL,
    question_count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, account_key)
  );
`);

const utcDay = (date = new Date()) => date.toISOString().slice(0, 10);
const hashPromoCode = (code: string) => createHash('sha256').update(code.trim().toUpperCase()).digest('hex');

export interface AccessIdentity {
  accountKey: string;
  isAdmin: boolean;
}

export interface UsageStatus {
  day: string;
  globalLimit: number;
  globalRemaining: number | null;
  globalUsed: number;
  isAdmin: boolean;
  isMember: boolean;
  membershipExpiresAt: number | null;
  userLimit: number;
  userRemaining: number | null;
  userUsed: number;
}

const membershipExpiry = (accountKey: string) => {
  const row = database.prepare('SELECT membership_expires_at AS membershipExpiresAt FROM accounts WHERE account_key = ?').get(accountKey) as { membershipExpiresAt: number | null } | undefined;
  return row?.membershipExpiresAt ?? null;
};

const usageCounts = (accountKey: string, day: string) => {
  const user = database.prepare('SELECT question_count AS count FROM usage_daily WHERE day = ? AND account_key = ?').get(day, accountKey) as { count: number } | undefined;
  const global = database.prepare("SELECT COALESCE(SUM(question_count), 0) AS count FROM usage_daily WHERE day = ? AND account_key NOT LIKE 'admin:%'").get(day) as { count: number };
  return { globalUsed: global.count, userUsed: user?.count ?? 0 };
};

export const getUsageStatus = ({ accountKey, isAdmin }: AccessIdentity): UsageStatus => {
  const day = utcDay();
  const membershipExpiresAt = membershipExpiry(accountKey);
  const isMember = membershipExpiresAt !== null && membershipExpiresAt > Date.now();
  const { globalUsed, userUsed } = usageCounts(accountKey, day);
  const unlimited = isAdmin || isMember;
  return {
    day,
    globalLimit: FREE_DAILY_GLOBAL_LIMIT,
    globalRemaining: unlimited ? null : Math.max(0, FREE_DAILY_GLOBAL_LIMIT - globalUsed),
    globalUsed,
    isAdmin,
    isMember,
    membershipExpiresAt,
    userLimit: FREE_DAILY_USER_LIMIT,
    userRemaining: unlimited ? null : Math.max(0, FREE_DAILY_USER_LIMIT - userUsed),
    userUsed,
  };
};

export type ConsumeQuestionResult =
  | { allowed: true; status: UsageStatus }
  | { allowed: false; reason: 'global-limit' | 'user-limit'; status: UsageStatus };

export const consumeQuestion = database.transaction((identity: AccessIdentity): ConsumeQuestionResult => {
  const status = getUsageStatus(identity);
  if (status.isAdmin || status.isMember) return { allowed: true, status };
  if (status.globalUsed >= FREE_DAILY_GLOBAL_LIMIT) return { allowed: false, reason: 'global-limit', status };
  if (status.userUsed >= FREE_DAILY_USER_LIMIT) return { allowed: false, reason: 'user-limit', status };

  database.prepare(`
    INSERT INTO usage_daily (day, account_key, question_count) VALUES (?, ?, 1)
    ON CONFLICT(day, account_key) DO UPDATE SET question_count = question_count + 1
  `).run(status.day, identity.accountKey);
  return { allowed: true, status: getUsageStatus(identity) };
});


export type QuestionStage = 'direct' | 'html' | 'preamble' | 'source';

export type ReserveQuestionResult =
  | { allowed: true; requestToken: string; status: UsageStatus }
  | { allowed: false; reason: 'global-limit' | 'user-limit'; status: UsageStatus };

export const reserveQuestion = database.transaction((identity: AccessIdentity): ReserveQuestionResult => {
  const consumed = consumeQuestion(identity);
  if (!consumed.allowed) return consumed;
  const now = Date.now();
  database.prepare('DELETE FROM question_run_stages WHERE token_hash IN (SELECT token_hash FROM question_runs WHERE expires_at <= ?)').run(now);
  database.prepare('DELETE FROM question_runs WHERE expires_at <= ?').run(now);
  const requestToken = randomBytes(24).toString('base64url');
  database.prepare('INSERT INTO question_runs (token_hash, account_key, created_at, expires_at) VALUES (?, ?, ?, ?)').run(hashPromoCode(requestToken), identity.accountKey, now, now + 30 * 60 * 1000);
  return { allowed: true, requestToken, status: consumed.status };
});

export const authorizeQuestionStage = database.transaction((accountKey: string, requestToken: string, stage: QuestionStage) => {
  const tokenHash = hashPromoCode(requestToken);
  const run = database.prepare('SELECT expires_at AS expiresAt FROM question_runs WHERE token_hash = ? AND account_key = ?').get(tokenHash, accountKey) as { expiresAt: number } | undefined;
  if (!run || run.expiresAt <= Date.now()) return false;
  if (stage === 'direct') {
    const otherStages = database.prepare("SELECT COUNT(*) AS count FROM question_run_stages WHERE token_hash = ? AND stage != 'direct'").get(tokenHash) as { count: number };
    if (otherStages.count > 0) return false;
  } else {
    const directStage = database.prepare("SELECT COUNT(*) AS count FROM question_run_stages WHERE token_hash = ? AND stage = 'direct'").get(tokenHash) as { count: number };
    if (directStage.count > 0) return false;
  }
  const result = database.prepare('INSERT OR IGNORE INTO question_run_stages (token_hash, stage, used_at) VALUES (?, ?, ?)').run(tokenHash, stage, Date.now());
  return result.changes === 1;
});

export type RedeemPromoResult =
  | { ok: true; membershipExpiresAt: number }
  | { ok: false; reason: 'invalid' | 'used' };

export const redeemPromoCode = database.transaction((accountKey: string, code: string): RedeemPromoResult => {
  const codeHash = hashPromoCode(code);
  const promo = database.prepare('SELECT duration_days AS durationDays, redeemed_at AS redeemedAt FROM promo_codes WHERE code_hash = ?').get(codeHash) as { durationDays: number; redeemedAt: number | null } | undefined;
  if (!promo) return { ok: false, reason: 'invalid' };
  if (promo.redeemedAt !== null) return { ok: false, reason: 'used' };

  const now = Date.now();
  const currentExpiry = membershipExpiry(accountKey);
  const membershipExpiresAt = Math.max(now, currentExpiry ?? 0) + promo.durationDays * 24 * 60 * 60 * 1000;
  database.prepare(`
    INSERT INTO accounts (account_key, membership_expires_at) VALUES (?, ?)
    ON CONFLICT(account_key) DO UPDATE SET membership_expires_at = excluded.membership_expires_at
  `).run(accountKey, membershipExpiresAt);
  database.prepare('UPDATE promo_codes SET redeemed_at = ?, redeemed_by = ? WHERE code_hash = ?').run(now, accountKey, codeHash);
  return { ok: true, membershipExpiresAt };
});
