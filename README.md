# Melody

Melody is a knowledge and language learning product built around a continuous reading flow. It uses model gateways to turn questions and connected ideas into rich, navigable explanations.

## Included

- Built-in administrator login, with optional GitHub or Authentik login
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

Copy `.env.example` to `.env.local`. Configure `DATABASE_URL`, `NEXT_AUTH_SECRET` and the built-in administrator credentials. Google, GitHub, and Authentik remain optional. Configure the server-side model gateway:

```dotenv
LLM_GATEWAY_BASE_URL=http://127.0.0.1:3000/v1
LLM_GATEWAY_API_KEY=your-key
MELODY_ALLOWED_MODELS=gpt-5.5
GOOGLE_GEMINI_BASE_URL=https://api.muskapi.cc
GEMINI_API_KEY=your-key
GEMINI_MODEL=gemini-3-flash-preview
```

The default allowed model is `gpt-5.5`. Use `MELODY_ALLOWED_MODELS` to configure the model IDs Melody may request from the gateway. Every completed source response is then sent to the fixed `GEMINI_MODEL` through `GOOGLE_GEMINI_BASE_URL` and streamed back as a sandboxed HTML document. The Gemini key remains server-side.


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

Users redeem codes in Settings. Each code can be redeemed once, and the membership period is added after the account's current membership expiry. Usage, membership, and hashed promo records are stored in `data/melody.sqlite`; keep the `data` directory persistent and out of version control. Override its location with `MELODY_USAGE_DB_PATH` or its parent directory with `MELODY_SERVER_DATA_DIR`.

## Learner lexicon

Melody tracks a per-account, per-language word state (reading and production exposure counts) on the server, stored separately in `data/melody-lexicon.sqlite`; override its location with `MELODY_LEXICON_DB_PATH`. Word tokenization uses the built-in ECMAScript `Intl.Segmenter`, so no external tokenizer dependency or service is required for any supported language, including Chinese and Japanese. A word is considered known once it has been read roughly six times (the incidental-acquisition threshold from second-language reading research) or produced once by the learner.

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
