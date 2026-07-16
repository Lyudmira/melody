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

Copy `.env.example` to `.env.local`. Configure `NEXT_AUTH_SECRET` and the built-in administrator credentials. Google, GitHub, and Authentik remain optional. Configure the server-side model gateway:

```dotenv
LLM_GATEWAY_BASE_URL=http://127.0.0.1:3000/v1
LLM_GATEWAY_API_KEY=your-key
MELODY_ALLOWED_MODELS=gpt-5.5
GOOGLE_GEMINI_BASE_URL=https://api.muskapi.cc
GEMINI_API_KEY=your-key
GEMINI_MODEL=gemini-3-flash-preview
```

The default allowed model is `gpt-5.5`. Use `MELODY_ALLOWED_MODELS` to configure the model IDs Melody may request from the gateway. Every completed source response is then sent to the fixed `GEMINI_MODEL` through `GOOGLE_GEMINI_BASE_URL` and streamed back as a sandboxed HTML document. The Gemini key remains server-side.

## Development

```bash
npm ci
npm run dev
```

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
