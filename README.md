# Melody

Melody is a knowledge and language learning product built around a continuous reading flow. It uses model gateways to turn questions and connected ideas into rich, navigable explanations.

## Included

- Google, GitHub, and Authentik OAuth login with database-backed sessions
- Account-isolated local conversation and attachment storage
- Responsive desktop and mobile knowledge exploration with installable PWA support
- Topics, folders, search, pinning, favorites, avatars, and configurable prompts
- Topic forks and edit-as-branch exploration workflows
- Per-message web search
- Local attachments up to 25 MB per file and 20 images per message
- ZIP backup and restore with original attachment binaries
- Sandboxed streaming HTML rendering for every assistant response
- Markdown topic export using the preserved source response
- English, Simplified Chinese, and Traditional Chinese interface support

## Environment

Copy `.env.example` to `.env.local`. Configure `DATABASE_URL`, a new Melody v1 `AUTH_SECRET`, and at least one Google, GitHub, or Authentik provider. Melody v1 starts with fresh database identities and does not read the v0.1.0 login cookie. Configure the server-side model gateway:

```dotenv
LLM_GATEWAY_BASE_URL=http://127.0.0.1:3000/v1
LLM_GATEWAY_API_KEY=your-key
MELODY_ALLOWED_MODELS=gpt-5.5,gpt-5.6-xhigh
GOOGLE_GEMINI_BASE_URL=https://gateway.example.com
GEMINI_API_KEY=your-key
GEMINI_MODEL=gemini-3.5-flash-extra-low
```

Attachment binaries use private S3-compatible object storage. For local development, `docker compose up -d postgres minio` starts MinIO on `http://localhost:9000` with its console on `http://localhost:9001`; create the configured `S3_BUCKET` before uploading. Keep the S3 credentials server-side. Uploads use short-lived, key-specific PUT URLs, and downloads use short-lived GET URLs with an attachment disposition. Run pending deletion jobs with `npm run objects:cleanup -- 20`.

The allowed formal-answer models are `gpt-5.5` and the hidden maximum-effort alias `gpt-5.6-xhigh`. Use `MELODY_ALLOWED_MODELS` to configure the model IDs Melody may request from the gateway. Every completed source response is then sent to the fixed `GEMINI_MODEL` through `GOOGLE_GEMINI_BASE_URL` and streamed back as a sandboxed HTML document. The Gemini key remains server-side.


## Administrator access

Administrators sign in through the same OAuth providers as other users. After the user has signed in once, grant or revoke the database role from a trusted server shell:

```bash
npm run admin:grant -- user@example.com
npm run admin:revoke -- user@example.com
```

The command requires `DATABASE_URL`, rejects unknown users, records the change in `audit_events`, and does not expose a public administrator-elevation endpoint. Existing sessions read the current database role.

## Free tier and membership

Authenticated non-administrator accounts receive 10 accepted questions per UTC day. The shared free tier stops accepting new questions after 500 accepted non-administrator questions in the same UTC day. Administrator and active member accounts bypass both limits.

Create a single-use 30-day membership promo code on the server:

```bash
npm run promo:create
```

Pass a different positive duration in days when needed:

```bash
npm run promo:create -- 30
```

Users redeem codes in Settings. Each code can be redeemed once per account subject to its configured redemption limit, and the membership period is added after the account's latest active membership expiry. Usage, membership, and hashed promo records are stored in PostgreSQL through `DATABASE_URL`; plaintext promo codes are printed only when created.

## Learner lexicon

Melody tracks per-account, per-language word state (reading and production exposure counts) on the PostgreSQL server configured by `DATABASE_URL`. Word tokenization uses the built-in ECMAScript `Intl.Segmenter`, so no external tokenizer dependency or service is required for any supported language, including Chinese and Japanese. A word is considered known once it has been read roughly six times (the incidental-acquisition threshold from second-language reading research) or produced once by the learner.

## Development

```bash
npm ci
docker compose up -d postgres
npm run db:migrate
npm run dev
```

PostgreSQL data is kept in the `melody-postgres` Docker volume. After changing the schema, run `npm run db:generate`, review the generated SQL migration, and apply it with `npm run db:migrate`.

Open `http://localhost:3010`.

## Production

```bash
npm run build
npm run start
```

Docker:

```bash
docker compose up --build -d
```

### Durable generation worker

Apply database migrations before starting the application, then run the PostgreSQL-backed generation worker separately:

```bash
npm run db:migrate
npm run worker:generation
```

The worker does not run migrations. Lease, polling, and checkpoint thresholds can be configured with `GENERATION_LEASE_MS`, `GENERATION_POLL_MS`, `GENERATION_CHECKPOINT_MS`, and `GENERATION_CHECKPOINT_BYTES`.

## Production deployment

Melody v1 intentionally starts with fresh PostgreSQL identities. Legacy server SQLite files and browser databases are not imported; see `docs/adr/0001-melody-v1-fresh-postgresql-identities.md` for the archive and recovery boundary.

Before building or restarting production, run:

```bash
npm run db:migrate
npm run deployment:preflight
npm run deployment:check-legacy
npm test
npm run type-check
npm run lint
npm run build
```

Production uses the reviewed user units in `systemd/`. Install them with `npm run deployment:install-systemd`, enable lingering for the deployment user, and manage the complete service set with `systemctl --user start|stop melody.target`. The target includes the web process, durable generation worker, and the periodic object-deletion timer. Logs are retained by the user journal and can be read with `journalctl --user -u melody-web.service` or `journalctl --user -u melody-generation-worker.service`.

`/api/health/live` confirms that the web process can answer requests. `/api/health/ready` checks required configuration, the full database migration count, and access to the configured object-storage bucket. Stripe remains optional and is intentionally excluded from readiness.

The former `npm run prod`/`scripts/nohup-start.sh` path is retained only as a compatibility fallback. It does not supervise the generation worker or cleanup timer and must not be used for the normal production deployment.

After the first OAuth login, grant the initial administrator role from the trusted server shell with `npm run admin:grant -- user@example.com`.
