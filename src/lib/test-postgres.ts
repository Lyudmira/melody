import { randomUUID } from 'node:crypto';
import { DataType, newDb } from 'pg-mem';

export const createTestPostgres = async () => {
  const memory = newDb({ autoCreateForeignKeyIndices: true });
  memory.public.registerFunction({ name: 'gen_random_uuid', returns: DataType.uuid, implementation: randomUUID, impure: true });
  memory.public.none(`
    CREATE TABLE users (id uuid PRIMARY KEY);
    CREATE TABLE quota_global_daily (quota_date date PRIMARY KEY, accepted_count integer NOT NULL DEFAULT 0, reserved_count integer NOT NULL DEFAULT 0, token_count bigint NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE quota_daily (user_id uuid NOT NULL REFERENCES users(id), quota_date date NOT NULL, accepted_count integer NOT NULL DEFAULT 0, reserved_count integer NOT NULL DEFAULT 0, token_count bigint NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id, quota_date));
    CREATE TABLE memberships (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id), source text NOT NULL, source_reference text, status text NOT NULL DEFAULT 'active', starts_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz, metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(source, source_reference));
    CREATE TABLE promo_codes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code_hash text NOT NULL UNIQUE, duration_days integer NOT NULL, max_redemptions integer NOT NULL DEFAULT 1, redemption_count integer NOT NULL DEFAULT 0, expires_at timestamptz, disabled_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE promo_redemptions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), promo_code_id uuid NOT NULL REFERENCES promo_codes(id), user_id uuid NOT NULL REFERENCES users(id), membership_id uuid REFERENCES memberships(id), redeemed_at timestamptz NOT NULL DEFAULT now(), UNIQUE(promo_code_id,user_id));
    CREATE TABLE question_runs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id), token_hash text NOT NULL UNIQUE, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE question_run_stages (run_id uuid NOT NULL REFERENCES question_runs(id), stage text NOT NULL, used_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(run_id,stage));
    CREATE TABLE word_states (user_id uuid NOT NULL REFERENCES users(id), language text NOT NULL, normalized_word text NOT NULL, display_word text NOT NULL, reading_exposure_count integer NOT NULL DEFAULT 0, production_exposure_count integer NOT NULL DEFAULT 0, last_reading_at timestamptz, last_production_at timestamptz, false_friend boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,language,normalized_word));
    CREATE TABLE concept_states (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id), language text NOT NULL, canonical_key text NOT NULL, display_name text NOT NULL, exposure_count integer NOT NULL DEFAULT 0, last_result text, last_shown_at timestamptz, metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,language,canonical_key), UNIQUE(user_id,id));
    CREATE TABLE concept_forms (user_id uuid NOT NULL REFERENCES users(id), concept_id uuid NOT NULL, form text NOT NULL, first_shown_at timestamptz NOT NULL DEFAULT now(), last_shown_at timestamptz NOT NULL DEFAULT now(), exposure_count integer NOT NULL DEFAULT 1, PRIMARY KEY(user_id,concept_id,form), FOREIGN KEY(user_id,concept_id) REFERENCES concept_states(user_id,id));
    CREATE TABLE learning_exposure_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id), event_key text NOT NULL, event_type text NOT NULL, language text NOT NULL, normalized_word text, concept_id uuid, count integer NOT NULL DEFAULT 1, occurred_at timestamptz NOT NULL DEFAULT now(), metadata jsonb NOT NULL DEFAULT '{}', UNIQUE(user_id,event_key));
  `);
  const adapter = memory.adapters.createPg();
  const rawPool = new adapter.Pool();
  let queue = Promise.resolve();
  const pool = {
    query: rawPool.query.bind(rawPool),
    end: rawPool.end.bind(rawPool),
    async connect() {
      let unlock!: () => void;
      const previous = queue;
      queue = new Promise<void>((resolve) => { unlock = resolve; });
      await previous;
      const client = await rawPool.connect();
      const release = client.release.bind(client);
      client.release = () => { release(); unlock(); };
      return client;
    },
  };
  return { memory, pool };
};
