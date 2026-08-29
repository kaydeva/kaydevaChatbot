# Kaydeva Chatbot

Multilingual AI chatbot for [Kaydeva](https://kaydeva.dev) digital studio. Built with pure Node.js (no frameworks), Supabase, and OpenAI.

## Features

- **6 Languages**: English, Arabic (Fos7a/Lebanese/Khaleeji), French, German
- **Arabizi Support**: Detects and responds to Arabic written in Latin script (e.g. "kifak", "3am")
- **AI-Powered**: OpenAI integration for smart responses, with fallback to built-in RAG engine
- **Emotion Detection**: Responds with empathy based on user sentiment
- **Typo Detection**: Catches misspellings and suggests corrections
- **Service Orders**: Collects project requirements through guided conversational flow
- **CRM/ERP Systems**: Handles inquiries about custom business software
- **Consultation Engine**: Analyzes business needs and recommends services
- **Smart Escalation**: Routes complex questions to human (Kathy)
- **Star Ratings**: Collects user feedback with gamification badges
- **Admin Dashboard**: Real-time analytics, orders, escalations, ratings

## Services

| Service | Description |
|---------|-------------|
| Websites | Portfolios, e-commerce, business sites ($250-$800+) |
| Dashboards | Admin panels, analytics, financial ($800-$1500+) |
| Mobile Apps | iOS & Android ($1500-$5000+) |
| Graduation Projects | Full-stack academic projects ($400-$1000+) |
| UI/UX Design | Figma prototypes, wireframes |
| Automation | WhatsApp/Telegram bots, email automation |
| CRM Systems | Customer relationship management |
| ERP Systems | Enterprise resource planning |

## Quick Start

```bash
# Clone
git clone <your-repo-url>
cd kaydeva-chatbot

# Install (zero npm dependencies — uses only Node.js built-ins)
npm install

# Configure
cp .env.example .env
# Edit .env with your keys

# Run
npm start
```

Server starts at `http://localhost:3000`

- Chat UI: `http://localhost:3000/`
- Dashboard: `http://localhost:3000/dashboard`

## Configuration

All config is via environment variables (`.env` file):

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | No | Server port (default: 3000) |
| `OPENAI_API_KEY` | No | OpenAI key for smart responses (falls back to RAG) |
| `OPENAI_BASE_URL` | No | Custom OpenAI-compatible API endpoint |
| `KAYDEVA_MODEL` | No | Model name (default: gpt-4o-mini) |
| `SUPABASE_URL` | No | Supabase project URL for cloud database |
| `SUPABASE_KEY` | No | Supabase anon key |
| `SMTP_HOST` | No | SMTP server for email notifications |
| `SMTP_PORT` | No | SMTP port (default: 587) |
| `SMTP_USER` | No | SMTP username |
| `SMTP_PASS` | No | SMTP password |
| `MAIL_FROM` | No | Sender email address |
| `OWNER_EMAIL` | No | Where to send notifications |
| `DASHBOARD_TOKEN` | No | Token to protect dashboard APIs |

## Architecture

```
server.js          — HTTP server (raw Node.js, no Express)
├── src/
│   ├── api.js     — Route handlers (/api/*)
│   ├── bot.js     — Conversation engine (intent, order flows, responses)
│   ├── i18n.js    — Language detection & dialect classification
│   ├── emotion.js — Sentiment/emotion analysis
│   ├── analyzer.js— Thinking engine, pricing, consultation
│   ├── rag.js     — Knowledge base search & scoring
│   ├── llm.js     — OpenAI integration
│   ├── mail.js    — SMTP email sender
│   ├── db.js      — Database abstraction (SQLite / Supabase)
│   └── supabase.js— Supabase REST API client
├── data/
│   ├── kb.json    — Knowledge base (services, pricing, FAQ)
│   └── kaydeva.db — SQLite database (local mode)
└── public/
    ├── index.html       — Chat UI (glassmorphism design)
    ├── dashboard.html   — Admin analytics dashboard
    ├── css/             — Styles
    └── js/              — Client-side logic
```

## How It Works

1. User sends a message
2. `i18n.js` detects language and dialect (EN/AR/AR-LB/AR-KH/FR/DE)
3. `emotion.js` analyzes sentiment
4. `bot.js` determines intent (greeting, pricing, order, question, etc.)
5. If OpenAI is configured, `llm.js` generates a smart answer
6. Otherwise, `rag.js` searches the knowledge base and `analyzer.js` processes the query
7. Response is sent back in the detected language

## Deployment

### Railway (recommended)

```bash
# Fix host binding in server.js line 116:
# Change: server.listen(port, '127.0.0.1');
# To:     server.listen(port, '0.0.0.0');

git push to GitHub → Deploy on Railway → Set env variables
```

### Render

```bash
# Connect GitHub repo → Auto-detects Node.js
# Note: SMTP ports blocked on free tier (use Resend API instead)
```

### Firebase Hosting (frontend only)

```bash
firebase init hosting → public/ as source → firebase deploy
# Backend still needs a separate host (Railway, Render, etc.)
```

## Supabase Setup (Optional)

If using Supabase instead of local SQLite:

1. Create a project at [supabase.com](https://supabase.com)
2. Run the schema in SQL Editor (`data/schema.sql` or `data/supabase_schema.sql`)
3. Set `SUPABASE_URL` and `SUPABASE_KEY` in `.env`
4. Set `SUPABASE_SERVICE_KEY` for dashboard write operations

## Dashboard

The admin dashboard (`/dashboard`) shows:
- Total chats, messages, orders, escalations
- Average rating & conversion rate
- Service orders table with status
- Escalated questions
- Most frequent questions
- Star ratings with feedback

Protect with `DASHBOARD_TOKEN` env variable.

## License

MIT
