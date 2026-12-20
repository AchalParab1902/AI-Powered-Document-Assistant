# AI-Powered Document Assistant

Upload PDF documents and ask questions about them in plain language. Answers come from the document and show the pages they are based on.

## Features

- Accounts with secure sign-in; every user sees only their own documents and chats
- Settings: profile with photo, theme, notifications, storage, signed-in devices, and deleting the account
- New passwords and email addresses are confirmed with a code sent by email
- PDF upload with background processing and status
- Answers with page citations, and a clear reply when the document does not contain the answer
- One chat for questions about the document and about your account ("How many documents have I uploaded?")
- Saved conversations that can be reopened, renamed and continued
- One-click summary, study notes, quiz, key points, and a comparison of two documents
- Dashboard with real usage numbers, charts, storage and recent activity
- Document library with search, filters, favorites and a built-in PDF viewer; page citations open the cited page
- Notifications, search across documents and conversations, light and dark theme, phone and tablet layouts

## How it works

1. An uploaded PDF is split into passages, and each one is turned into an embedding (numbers that represent its meaning).
2. For each message, an AI agent decides what it needs: search the document, look up account facts, or just answer.
3. A document search finds the closest passages with MongoDB Atlas Vector Search. The AI answers from those and cites them.

| Part | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS |
| Backend | Node.js, Express 5 |
| Database and search | MongoDB Atlas with Vector Search |
| Email | Nodemailer with Gmail or any SMTP server, or Brevo |
| AI | Google Gemini (`gemini-3.5-flash-lite`, `gemini-embedding-001`) or OpenAI (`gpt-4o-mini`, `text-embedding-3-small`) |

## Run it locally

You need Node.js 22.13 or newer, a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster and one AI key:

- **Google Gemini**: [create a key](https://aistudio.google.com/apikey). It has a free tier with limits per minute and per day. Google may use free-tier content to improve its products, so do not upload private documents with a free key.
- **OpenAI**: [create a key](https://platform.openai.com/api-keys). Needs credit.

```bash
# Backend
cd server
npm install
cp .env.example .env     # then fill in MONGODB_URI, JWT_SECRET and one AI key
npm run ai:ping          # checks the AI key
npm run email:ping       # checks the email settings (needed for password reset)
npm run dev              # http://localhost:5000

# Frontend, in a second terminal
cd client
npm install
npm run dev              # http://localhost:5173
```

[server/README.md](server/README.md) explains the database setup, all settings and the API.

## Test it

```bash
cd client && npm run build
cd ../server && npm test
```

This runs all check scripts against your Atlas database with temporary users and fake AI and mail servers, so it costs nothing. `npm run ai:ping` tests the real AI model.

## Deploy it

Follow the [Deployment Guide](DOC/08-Deployment-Guide.md). One server runs the API and the frontend.

## Documentation

| Document | Content |
|---|---|
| [Software Requirements](DOC/00-Software-Requirements.md) | What version 1 must do |
| [Project Overview](DOC/01-Project-Overview.md), [Architecture](DOC/02-System-Architecture.md), [Technical Design](DOC/TECHNICAL_DESIGN.md) | Design |
| [Development Phases](DOC/03-Development-Phases.md), [Git Workflow](DOC/06-Git-Workflow.md), [Learning Roadmap](DOC/07-Learning-Roadmap.md) | How it was built |
| [Database Design](DOC/04-Database-Design.md), [API Documentation](DOC/05-API-Documentation.md) | Original design. [server/README.md](server/README.md) describes the API as built |
| [Deployment Guide](DOC/08-Deployment-Guide.md), [Security Audit](DOC/09-Security-Audit.md) | Running it in production |

## Limits of version 1

- Scanned PDFs (images without text) are not supported.
- Answers are based on a few passages, so questions about a whole document are only partly covered. Summaries and the other one-click actions read up to 40 passages, spread over the whole document; for longer documents the result says so.
- Each conversation is about one document, or about the two that were compared.

Document passages and questions are sent to the AI provider you choose to create embeddings and answers.
