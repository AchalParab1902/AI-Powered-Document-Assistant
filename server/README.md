# Backend Server (Node.js & Express)

Express 5 REST API for the AI-Powered Document Assistant, backed by MongoDB Atlas through Mongoose, with JWT authentication. It processes PDF uploads in the background and answers questions about them with OpenAI and Atlas Vector Search. In production it also serves the built frontend.

## Setup

Requires Node.js 22.13 or newer (for `pdfjs-dist`).

```bash
cd server
npm install
cp .env.example .env   # then fill in MONGODB_URI and JWT_SECRET
npm run vector:index   # creates the Atlas Vector Search index (first time only)
npm run db:check       # checks the Atlas connection, indexes and models
npm run auth:check     # checks register / login / me end to end
npm run ai:ping        # optional: a few real requests to test your AI key
npm run email:ping     # optional: sends a test email with your email settings
npm run dev            # starts with nodemon on http://localhost:5000
```

The server will not start without `MONGODB_URI` and a `JWT_SECRET` of at least 32 characters, and refuses the example value.

Check it works: `GET http://localhost:5000/api/health` → `{ "status": "ok", "database": "connected", ... }`

### MongoDB Atlas

1. Create a free M0 cluster.
2. Under **Database Access**, add a database user. This is not your Atlas login.
3. Under **Network Access**, allow your IP address.
4. Under **Connect → Drivers**, copy the connection string into `MONGODB_URI` in `.env`. Replace the username and password, and remove the `< >` brackets.

Data goes into the `doc-assistant` database, or whatever `MONGODB_DB_NAME` is set to, even if the URI names a different one. The server will not start without `MONGODB_URI`.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start with auto-restart on file changes (nodemon) |
| `npm start` | Start with plain Node (production) |
| `npm test` | Run all check scripts below and print a summary. Build the frontend first |
| `npm run release:check` | Run 35 checks in production mode with a fake OpenAI server: a user's whole journey, the served frontend, security headers, access to every route, secrets in the repository, and rate limits (temporary users, always deleted) |
| `npm run db:check` | Ping Atlas, build indexes, test model validation, and save then delete a temporary user |
| `npm run auth:check` | Run 21 end-to-end auth checks on a random port (temporary user, always deleted) |
| `npm run password:check` | Run 47 checks on forgot and change password with a fake mail server: codes, limits, expiry, ended logins, emails, and that no answer reveals which emails are registered (temporary users, always deleted) |
| `npm run profile:check` | Run 25 checks on name, username and profile photo: wrong input, taken usernames, file types, access and limits (temporary users, always deleted) |
| `npm run account:check` | Run 50 checks on changing the email, settings, notification choices, signed-in devices and deleting an account, with a fake mail server (temporary users, always deleted) |
| `npm run email:ping` | Send one real test email with the settings in `.env`, to yourself or with `-- you@example.com` to another address |
| `npm run docs:check` | Run 55 end-to-end document checks: upload validation, ownership, pagination, stats, delete, text extraction, chunks, embeddings and resume after restart. Uses a fake OpenAI server (temporary users and files, always deleted) |
| `npm run docs:reindex` | Create embeddings for documents that have none: uploaded before Phase 11, or failed because the AI service was unavailable. Uses the real AI provider. With `-- --all` it prepares every document again, which is needed after changing the provider or embedding model |
| `npm run chunk:check` | Run 14 checks on how text is split into chunks. Needs no database or `.env` |
| `npm run pdf:check` | Run 11 text-extraction checks on PDFs generated in memory. Needs no database or `.env` values beyond the required ones |
| `npm run ai:check` | Run 36 AI checks against a fake OpenAI server: replies, error mapping, retries, timeouts, the `/api/ai` routes, rate limiting, and that the key never reaches logs. Uses no real key and costs nothing |
| `npm run gemini:check` | Run 42 checks on the Gemini adapter against a fake Gemini server: format conversion, function calling, embeddings, errors, retries and waiting for rate limits. Needs no database |
| `npm run chat:check` | Run 20 checks on `/api/chat/simple` against a fake OpenAI server: conversation order, input validation, history limits, errors and rate limiting (temporary users, always deleted) |
| `npm run rag:check` | Run 24 checks on question answering with real Atlas Vector Search and a fake OpenAI server: retrieval, citations, user isolation, follow-ups and errors (temporary users, always deleted) |
| `npm run session:check` | Run 36 checks on saved conversations with real Atlas Vector Search and a fake OpenAI server: saving, reloading, pagination, user isolation and deletes (temporary users, always deleted) |
| `npm run tools:check` | Run 27 checks on function calling with a fake OpenAI server: results, argument validation, user isolation and limits (temporary users, always deleted) |
| `npm run agent:check` | Run 26 checks on the agent with real Atlas Vector Search and a fake OpenAI server: every route through it, citations, saving, user isolation and limits (temporary users, always deleted) |
| `npm run dashboard:check` | Run 51 checks on the dashboard numbers, document search, favorites, rename and download, AI actions, notifications and the storage limit, with a fake OpenAI server (temporary users and files, always deleted) |
| `npm run vector:index` | Create the Atlas Vector Search index if it is missing and wait until it is ready |
| `npm run ai:ping` | Test your AI key with a few small requests to the real provider: a reply, an embedding, and whether the agent picks the right tool for five sample questions (free with Gemini's free tier, a fraction of a cent with OpenAI) |

## Authentication

| Method | Endpoint | Access | Body | Success |
|---|---|---|---|---|
| `POST` | `/api/auth/register` | Public | `{ name, email, password }` | `201` `{ user, token }` |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | `200` `{ user, token }` |
| `GET` | `/api/auth/me` | Bearer token | | `200` `{ user }` |
| `POST` | `/api/auth/password/forgot` | Public | `{ email }` | `200` `{ requestId, expiresInSeconds, resendAfterSeconds }` |
| `POST` | `/api/auth/password/verify` | Public | `{ requestId, code }` | `200` `{ resetToken, expiresInSeconds }` |
| `POST` | `/api/auth/password/reset` | Public | `{ resetToken, password }` | `200` |
| `POST` | `/api/auth/password/change` | Bearer token | `{ currentPassword, newPassword }` | `200` `{ requestId, expiresInSeconds, resendAfterSeconds }` |
| `POST` | `/api/auth/password/change/confirm` | Bearer token | `{ requestId, code }` | `200` `{ token }` |
| `POST` | `/api/auth/email/change` | Bearer token | `{ email, currentPassword }` | `200` `{ requestId, expiresInSeconds, resendAfterSeconds }` |
| `POST` | `/api/auth/email/change/confirm` | Bearer token | `{ requestId, code }` | `200` `{ user }` |
| `GET` | `/api/auth/sessions` | Bearer token | | `200` `{ sessions }` |
| `DELETE` | `/api/auth/sessions/:id` | Bearer token | | `200`, signs that device out |
| `POST` | `/api/auth/logout` | Bearer token | | `200`, ends this login |
| `POST` | `/api/auth/logout-all` | Bearer token | | `200`, ends every login |

- **Passwords:** hashed with bcrypt (`bcryptjs`, cost 12). They must be 8 characters to 72 bytes, since bcrypt ignores anything past 72 bytes.
- **Tokens:** HS256 JWTs carrying only `{ userId, v, s }`, valid for `JWT_EXPIRES_IN`. `s` is the `LoginSession` of this browser; the token stops working when that record is deleted. `v` is the user's `tokenVersion`, which goes up with every password change, so all earlier tokens stop working.
- **Login errors:** a wrong password and an unknown email return the same `401 Invalid email or password` and take the same time, so attackers can't use login to find out which emails are registered.
- **Duplicate email:** returns `409`. Invalid input returns `400` with per-field messages in `error.details`.
- **Protecting a route:** add the `protect` middleware from `middlewares/authMiddleware.js`. It sets `req.user` and rejects missing, tampered, expired or unsigned tokens, and tokens for deleted users, with `401`:
  ```js
  router.get('/documents', protect, listDocuments);
  // then always scope queries: Document.find({ userId: req.user._id })
  ```

### Forgot and change password

`services/passwordService.js` confirms every new password with a 6-digit code sent by email.

- **Forgot:** `forgot` sends the code, `verify` exchanges it for a reset token, `reset` sets the password. The user then signs in.
- **Change:** `change` checks the current password and sends the code, `confirm` saves the new password and returns a new token, so this browser stays signed in.
- **Codes** are valid for 10 minutes, work once and allow 5 tries. Only a keyed hash is stored, and MongoDB deletes expired requests.
- **`requestId`** belongs to the browser that asked. Other people cannot use up the tries of a code they do not have the id of.
- **Unknown emails** get the same answers as registered ones at every step, and the same limits.
- **After a change** all other logins end and the user is told by email.
- **Error codes:** `INVALID_CODE` (with `attemptsLeft`), `CODE_EXPIRED`, `RATE_LIMITED`, `EMAIL_NOT_CONFIGURED` (503), `EMAIL_FAILED` (502, only when signed in). A failed email after `forgot` is only visible in the server log, because an error would reveal that the account exists.

### Profile

| Method | Endpoint | Body | Success |
|---|---|---|---|
| `PATCH` | `/api/profile` | `{ name?, username? }` | `200` `{ user }` |
| `GET` | `/api/profile/photo` | | `200`, the image |
| `PUT` | `/api/profile/photo` | `multipart/form-data`, one image in field `photo` | `200` `{ user }` |
| `DELETE` | `/api/profile/photo` | | `200` `{ user }` |

- **Access:** all need a Bearer token and work only on the signed-in user. Email and password cannot be changed here.
- **Username:** optional, 3 to 30 letters, numbers, dots and underscores, saved in lower case. A taken one returns `409`. An empty one removes it. It is only shown; users still sign in with their email.
- **Photo:** JPG, PNG or WebP up to 500 KB, recognised by its content. The app first cuts it to a square of 400 pixels, which also removes hidden data such as the location. It is stored in MongoDB, so it survives a cleared disk.
- **`photoUpdatedAt`** in the user is `null` without a photo, and changes with every new one.

- **Settings:** `PATCH /api/profile/settings` with `{ theme?, notifications? }`. `theme` is `light`, `dark` or `system`. `notifications` may contain `documentReady`, `documentFailed`, `email` and `security`, each `true` or `false`.

### Change email

`services/emailChangeService.js` asks for the current password and sends a code to the new address, with the same rules as password codes. After the change, the old address gets a message, and open codes stop working.

### Delete an account

`POST /api/profile/delete` with `{ password, confirmation: "DELETE" }` removes the PDFs, documents, embeddings, conversations, notifications, photo, logins and the account (`services/accountService.js`). The account goes after the data, so the user can try again if a step fails.

### Email

`services/emailService.js` sends through any SMTP server with `nodemailer`, or through Brevo's web API.

| Variable | Default | Meaning |
|---|---|---|
| `SMTP_USER`, `SMTP_PASS` | (none) | For Gmail: the address and an [app password](https://myaccount.google.com/apppasswords), which needs 2-Step Verification |
| `SMTP_HOST`, `SMTP_PORT` | `smtp.gmail.com`, `465` | Other ports must support STARTTLS |
| `BREVO_API_KEY` | (none) | Used instead of SMTP if set. Needs `EMAIL_FROM` |
| `EMAIL_FROM`, `EMAIL_FROM_NAME` | `SMTP_USER`, `DocuMind` | The sender that users see |

Without email settings the server runs, and the password routes answer `503`.

## Security

| Limit | Allowance | Counted per |
|---|---|---|
| Failed sign-ins | 20 in 15 minutes | Address |
| Registrations | 20 an hour | Address |
| Forgot password | 20 an hour | Address |
| Emails with a code | 1 a minute and 5 an hour | Recipient |
| Wrong codes | 30 in 15 minutes | Address |
| Wrong current password, all routes together | 10 in 15 minutes | User |
| Profile changes and photo uploads | 30 in 15 minutes | User |
| Settings changes | 100 in 15 minutes | User |
| Emailed notifications | 10 an hour | Recipient |
| Uploads | 30 an hour | User |
| Chat messages, all routes together | 30 in 10 minutes | User |
| AI test prompts | 20 in 10 minutes | User |
| All API requests | 3000 in 15 minutes | Address |

- Above a limit the API returns `429` with a `Retry-After` header. The limits are in `middlewares/rateLimit.js` and kept in memory, so they restart with the server.
- **`TRUST_PROXY`** must match the number of proxies in front of the server, or limits per address do not work. See the [Deployment Guide](../DOC/08-Deployment-Guide.md).
- Security headers come from `helmet`. The content policy only allows files from the app itself, so external scripts, fonts or images must be added in `app.js` first.
- The [Security Audit](../DOC/09-Security-Audit.md) lists what was checked and which risks remain.

## Documents

All routes need a Bearer token and only ever see the logged-in user's own documents.

| Method | Endpoint | Body / query | Success |
|---|---|---|---|
| `POST` | `/api/documents/upload` | `multipart/form-data`, one PDF in field `file` | `201` `{ document }` with `status: "Processing"` |
| `GET` | `/api/documents` | `?page=1&limit=20` (limit max 50), `search`, `status`, `favorite=true`, `sort` (`newest`, `oldest`, `name`, `size`, `accessed`) | `200` `{ documents, pagination: { page, limit, total, totalPages } }` |
| `GET` | `/api/documents/stats` | | `200` `{ total, totalSize, byStatus: { Processing, Ready, Failed } }` |
| `GET` | `/api/documents/:id` | | `200` `{ document }` |
| `GET` | `/api/documents/:id/status` | | `200` `{ id, status, errorMessage }` |
| `GET` | `/api/documents/:id/file` | `?download=true` to save it instead of showing it | `200`, the PDF |
| `PATCH` | `/api/documents/:id` | `{ originalName?, isFavorite? }` | `200` `{ document }` |
| `DELETE` | `/api/documents/:id` | | `200`, removes the record, its chunks and embeddings, and the file |

- **Validation:** the file must be sent as `application/pdf`, end in `.pdf`, and actually start with the PDF signature `%PDF-`. Anything else is `400`. Files over `MAX_UPLOAD_MB` (default 10) are `413`. Rejected files are never kept on disk.
- **Storage:** files are saved in `UPLOAD_DIR` (default `server/uploads/`, git-ignored) under a random name. The user's file name is only stored in the database, and the server path is never sent to clients.
- **Storage limit:** each user can store `STORAGE_LIMIT_MB` (default 200) in total. An upload that does not fit is removed and answered with `413` `STORAGE_LIMIT`.
- **`lastAccessedAt`** is set when the file is opened or a question about it is answered. `sort=accessed` lists only documents that have one.
- **Ownership:** another user's document, a deleted one and a malformed id all return the same `404`, so ids cannot be probed.

### Processing (text, chunks and embeddings)

After an upload is saved, the API responds straight away and the PDF is processed in the background (`services/documentProcessor.js`, at most 2 at a time):

1. `services/pdfService.js` reads the text of every page with [`pdfjs-dist`](https://github.com/mozilla/pdf.js), keeping page numbers for later citations.
2. `services/chunkingService.js` splits each page into chunks of at most 800 characters, with up to 100 characters of overlap, cutting at a paragraph, sentence, line or word. A chunk never spans two pages, so it can always be cited.
3. `services/embeddingService.js` sends the chunks to the AI provider in batches of 64, waiting when its limit per minute is reached, and saves each one with its 1536-number embedding in `DocumentChunks`.
4. Success: `status: "Ready"` and `pageCount` are saved. Problem: `status: "Failed"` and a message the user can act on in `errorMessage`:

| Problem | `errorMessage` |
|---|---|
| No text (scanned or image-only PDF, under 20 characters) | No readable text was found in this PDF. Scanned documents and image-only PDFs are not supported yet. |
| Password-protected | This PDF is password-protected. Remove the password and upload it again. |
| Damaged or not really a PDF | This file could not be read as a PDF. It may be damaged or incomplete. |
| Takes over 60 seconds | Reading this PDF took too long. Try a smaller or simpler file. |
| More than 3000 chunks (about 2 million characters) | This PDF contains too much text. Split it into smaller files and upload them separately. |
| The AI service failed or has no key | Could not prepare this document for AI answers. (followed by the reason) |
| Anything unexpected (logged on the server) | Something went wrong while processing this document. Please try uploading it again. |

- **Restarts:** on startup the server re-queues any document still in `Processing`, so uploads interrupted by a restart are not stuck.
- **Deletes during processing** are safe: a status update only applies while the document is still `Processing`.
- **An AI key is required for uploads to become `Ready`.** Without it they end as `Failed`. After fixing the key, run `npm run docs:reindex` instead of uploading again.
- **Failures leave no partial data:** chunks saved before the problem are removed. Processing a document again replaces its chunks.
- The frontend refreshes the list every 2.5 seconds while anything is `Processing`.

## AI (Gemini or OpenAI)

The AI layer is provider-neutral: the rest of the app calls `services/aiService.js` (`generateChat`, `generateEmbeddings`, `isAiConfigured`, `getAiStatus`), which uses the adapter in `services/geminiService.js` or `services/openaiService.js`. Another provider, such as Claude, can be added later without touching callers.

Set one key. **Vectors from different providers cannot be mixed**, so after switching, run `npm run docs:reindex -- --all`; until then, answers about existing documents are wrong.

Gemini's free tier has limits per minute and per day, which you can see at [AI Studio](https://aistudio.google.com/rate-limit). A long PDF can therefore stay in `Processing` for several minutes. Google may use free-tier content to improve its products.

| Variable | Default | Meaning |
|---|---|---|
| `GEMINI_API_KEY`, `OPENAI_API_KEY` | (none) | Server-side only, never sent to the browser. Without a key the server still starts, and AI requests return `503` |
| `AI_PROVIDER` | the one with a key | `gemini` or `openai`. Only needed if both keys are set; OpenAI is used otherwise |
| `GEMINI_CHAT_MODEL` | `gemini-3.5-flash-lite` | Gemini chat model. Embeddings always use `gemini-embedding-001` |
| `OPENAI_CHAT_MODEL` | `gpt-4o-mini` | OpenAI chat model |
| `OPENAI_EMBEDDING_MODEL` | `text-embedding-3-small` | Turns text into vectors. Must support 1536 dimensions. Vectors from different models cannot be mixed |
| `AI_TIMEOUT_MS` | `30000` | Time limit per request attempt |
| `AI_MAX_RETRIES` | `2` | Automatic retries for timeouts, rate limits and server errors |

| Method | Endpoint | Body | Success |
|---|---|---|---|
| `GET` | `/api/ai/status` | | `200` `{ configured, provider, model }` |
| `POST` | `/api/ai/test` | `{ prompt }` (max 2000 characters) | `200` `{ reply, model, finishReason, usage, latencyMs }` |

Both need a Bearer token. `/api/ai/test` allows 20 prompts per user every 10 minutes (then `429` with a `Retry-After` header). `/api/health` also reports `ai: "configured" | "not_configured"`.

Provider errors become clear messages with a code in `error.details.code`:

| Code | Status | When |
|---|---|---|
| `NOT_CONFIGURED` | 503 | No AI key |
| `AUTH_FAILED` | 502 | Key rejected by the provider. Deliberately not 401, so users are not logged out |
| `QUOTA_EXCEEDED` | 503 | Account out of credit, or daily free limit used up |
| `RATE_LIMITED` | 429 | Too many requests (`retryAfterSeconds` when known), or Gemini is overloaded |
| `TIMEOUT` | 504 | No answer within `AI_TIMEOUT_MS` |
| `UNREACHABLE` | 503 | The provider could not be reached |
| `MODEL_UNAVAILABLE` | 502 | The configured model is not available to this key |
| `INPUT_TOO_LONG` | 400 | Prompt exceeds the model's context |
| `BLOCKED` | 422 | Reply withheld by the content filter |
| `PROVIDER_ERROR` | 502 | Anything else (details logged on the server, never the key) |

## Chat

| Method | Endpoint | Body | Success |
|---|---|---|---|
| `POST` | `/api/agent/chat` | `{ message, sessionId?, history? }` | `200` `{ role, content, toolsUsed, sourceReferences }`, and with `sessionId` also `{ session, userMessage, assistantMessage }` |
| `POST` | `/api/chat/sessions` | `{ documentId, title? }` | `201` `{ session }` |
| `GET` | `/api/chat/sessions` | `?page=1&limit=20&documentId=&search=` (limit max 50) | `200` `{ sessions, pagination }`, most recently active first, each with `lastMessage: { role, text }` |
| `GET` | `/api/chat/sessions/:sessionId` | | `200` `{ session }` |
| `GET` | `/api/chat/sessions/:sessionId/messages` | `?limit=50&before=<message id>` (limit max 100) | `200` `{ messages, hasMore }`, oldest first |
| `POST` | `/api/chat/sessions/:sessionId/messages` | `{ content }` | `200` `{ session, userMessage, assistantMessage }` |
| `PATCH` | `/api/chat/sessions/:sessionId` | `{ title }` | `200` `{ session }` |
| `POST` | `/api/chat/actions` | `{ action, documentIds }` | `201` `{ session }`, a new conversation with the result |
| `DELETE` | `/api/chat/sessions/:sessionId` | | `200`, removes the conversation and its messages |
| `POST` | `/api/chat/documents/:documentId` | `{ message, history? }` | `200` `{ reply, sourceReferences, model, finishReason, usage }` |
| `POST` | `/api/chat/simple` | `{ message, history? }` | `200` `{ reply, toolsUsed, model, finishReason, usage }` |

All need a Bearer token. The five routes that call the AI together allow 30 messages per user every 10 minutes (then `429`). Provider errors use the codes above.

- **`/simple` is general chat** that can also look up which documents the user has (see Function calling). It gets no document content, and the system prompt tells it to say so rather than guess.
- **`/agent/chat` is what the app uses**, always with a `sessionId`. `/sessions/:sessionId/messages` does the same with a different body.
- **`/simple`, `/documents/:documentId`, and `/agent/chat` without a `sessionId` store nothing.** The client sends earlier messages as `history`: `[{ role: "user" | "assistant", content }]`, oldest first.
- **Limits:** `message` is at most 4000 characters. Only the newest 10 history messages, up to 20,000 characters in total, are sent to the model. `system` messages from the client are rejected with `400`.
- `finishReason: "length"` means the reply was cut off at the output limit.

### The agent

`services/agentService.js` answers every message in the app. The model decides what a message needs, so users never switch modes:

| Message | What the agent does |
|---|---|
| "What is the notice period?" | `searchDocument`, then answers with page citations |
| "How many documents have I uploaded?" | `getUserDocumentCount` or `getUserDocumentList` |
| Both in one message | Uses both |
| "Hello" | Answers directly |

- **Search:** `searchDocument` only searches the document of the conversation (both, after a comparison). The model writes the search text, so follow-up questions work, and the user's own words are always searched too. It may search again with other words.
- **`toolsUsed`** is saved with each answer. The app labels an answer that used no tool as not being from the document.
- **Without a `sessionId`** there is no document: only account and general questions are answered.
- **Guardrails:** a fixed list of read-only tools, the limits described under Function calling, and no new round after 60 seconds.
- **Not guaranteed:** the prompt tells the model to search whenever a question could be about the document, but the choice is the model's. Check it with `npm run ai:ping` after changing the model or the prompt.

### AI actions

`services/aiActionService.js` runs the one-click tasks: `summary`, `notes`, `quiz`, `key_points` (one document) and `compare` (two). It does not search. It reads up to 40 passages, spread evenly over the whole document or shared by the two, and makes one AI request. For a longer document the answer ends with a note that it is based on a selection. The result is saved as a conversation, so the user can ask more about it.

### Saved conversations

`services/sessionService.js` stores conversations in `ChatSessions` and `ChatMessages`. Each one belongs to one user and one document, or the two that were compared.

- **Saving:** a question and its answer are saved together in a transaction, once the answer exists. A failed question leaves nothing behind. Earlier messages come from the database, not from the client.
- **Title:** the first question, shortened to 60 characters, unless a title was given.
- **Session shape:** `{ id, title, document, documents, relatedDocumentIds, createdAt, updatedAt }`. `document` is the first of `documents`.
- **Deleted documents:** conversations about them are kept, including the passages they quote, with `document: null`. New questions return `409` `DOCUMENT_DELETED`.
- **Ownership:** another user's conversation returns `404`, the same as a missing one.

### Function calling

In the agent and in `/api/chat/simple` the model can ask the server for facts about the user's account. For "How many documents have I uploaded?" it requests `getUserDocumentCount`, the server runs it, and the model writes the answer from the result. `toolsUsed` in the response lists the functions that ran.

| Function | Arguments | Returns |
|---|---|---|
| `getUserDocumentCount` | | Total and number per status |
| `getUserDocumentList` | `status`, `limit` (1 to 20), both may be `null` | Name, status, pages, size and upload date, newest first, and the total |

- **Definitions** are in `utils/aiTools.js`, the code that runs them in `services/toolService.js`.
- **Safety:** only these functions can run, and they only read. Arguments are checked like any other untrusted input. The user always comes from the login, and a call that contains a user id is refused.
- **Limits:** at most 3 rounds of 4 calls, then the model must answer. A chat message can therefore take up to 4 AI requests; `usage` adds them up.
- **Adding a function:** define it in `AI_TOOLS`, mention it in the agent's prompt, validate its arguments in `parseToolArguments`, and add a handler.

### Answers from documents (RAG)

`services/ragService.js` searches a document and turns citations into page numbers, for the agent as well. `/api/chat/documents/:documentId` uses it without the agent and always searches:

1. **Check:** the document must belong to the user (otherwise `404`) and be `Ready` (otherwise `409`).
2. **Search:** the question is turned into an embedding, and `services/vectorService.js` finds the closest chunks with Atlas `$vectorSearch`, filtered by `userId` and `documentId`. For follow-up questions, a second search includes the previous question. At most 6 chunks are used.
3. **Answer:** the model gets those chunks as numbered excerpts and must use nothing else. If they do not contain the answer, it replies "I could not find this information in the uploaded document."
4. **Citations:** the model marks each statement with an excerpt id, which becomes a page number in the reply. `sourceReferences` lists only the pages actually cited: `[{ documentId, documentName, pageNumber, chunkSnippet }]`.

| Code (`409`) | When |
|---|---|
| `DOCUMENT_NOT_READY` | Still processing, or failed |
| `NOT_INDEXED` | Atlas has not indexed the new chunks yet (normally a few seconds), or the index is missing |
| `NO_CHUNKS` | Uploaded before Phase 11. Run `npm run docs:reindex` or upload it again |

**Vector index:** `vector_index` on `documentchunks.embedding` (1536 dimensions, cosine). It is created on startup in development; in production run `npm run vector:index` once.

**Limitation:** answers are based on a few passages, so questions about a whole long document, such as a full summary, are only partly covered.

## Dashboard and notifications

| Method | Endpoint | Query | Success |
|---|---|---|---|
| `GET` | `/api/dashboard` | `?days=30&timeZone=Europe/Berlin` (`days`: 7, 30 or 90) | `200` `{ days, timeZone, documents, questions, storage, sessions, series, activity }` |
| `GET` | `/api/notifications` | `?page=1&limit=20` | `200` `{ notifications, unread, pagination }`, newest first |
| `POST` | `/api/notifications/read-all` | | `200` |
| `POST` | `/api/notifications/:id/read` | | `200` |
| `DELETE` | `/api/notifications/:id` | | `200` |

- **Numbers are counted on request** from the user's own records. Deleted documents and conversations are no longer included. `changePercent` compares with the period before and is `null` when that one was empty.
- **Notifications** are saved when a document is ready or has failed, after sign-up and a password change, and when storage reaches 80% or is full. A failed notification never makes the action itself fail.
- **Choices of the user** (`user.notifications`) are applied in `notify()`. `email` also sends document and storage notifications by email and is off by default. Without `security`, no alerts are sent about a changed password. Codes, and the message to the old address after an email change, are always sent.
- **App updates:** add an entry to `config/appUpdates.js`. Everyone whose account is older gets it once.

## Folder structure

```
src/
├── server.js          # Connects to MongoDB, then starts the HTTP server
├── app.js             # Express app: middleware, routes, error handling
├── config/
│   ├── env.js         # Reads environment variables in one place
│   ├── appUpdates.js  # News delivered to every user as a notification
│   └── db.js          # MongoDB connect/disconnect, connection state
├── routes/            # URL → controller mapping (mounted under /api)
├── controllers/       # Request handlers: read req, call services, send res
├── services/          # Business logic: authService, documentService, pdfService, chunkingService, embeddingService, documentProcessor, aiService + geminiService and openaiService (ai/AiServiceError), loginService, passwordService, emailChangeService, profileService, accountService, emailService, chatService, agentService, sessionService, toolService, ragService, vectorService, aiActionService, dashboardService, notificationService, storageService
├── models/            # Mongoose schemas (import from models/index.js)
├── middlewares/       # notFound, errorHandler, authMiddleware (protect), uploadMiddleware (uploadPdf), photoMiddleware (uploadPhotoFile), rateLimit
└── utils/             # ApiError, response helpers, input validators, pagination, aiTools (functions the AI may call), emailTemplates
scripts/
├── dbCheck.js         # npm run db:check
├── authCheck.js       # npm run auth:check
├── passwordCheck.js   # npm run password:check (fake mail server)
├── profileCheck.js    # npm run profile:check
├── accountCheck.js    # npm run account:check (fake mail server)
├── emailPing.js       # npm run email:ping (real email)
├── docsCheck.js       # npm run docs:check
├── reindexDocuments.js # npm run docs:reindex
├── chunkCheck.js      # npm run chunk:check
├── pdfCheck.js        # npm run pdf:check
├── aiCheck.js         # npm run ai:check (fake OpenAI server)
├── geminiCheck.js     # npm run gemini:check (fake Gemini server)
├── vectorIndex.js     # npm run vector:index
├── ragCheck.js        # npm run rag:check
├── agentCheck.js      # npm run agent:check
├── toolsCheck.js      # npm run tools:check
├── sessionCheck.js    # npm run session:check
├── dashboardCheck.js  # npm run dashboard:check
├── chatCheck.js       # npm run chat:check (fake OpenAI server)
├── releaseCheck.js    # npm run release:check
├── runAllChecks.js    # npm test
├── aiPing.js          # npm run ai:ping (real AI requests)
└── lib/               # cleanUp.js: removes leftover records of deleted test users; fakeMail.js: fake mail server; fakeEmbeddings.js: fake OpenAI embeddings; fakeRagAi.js: fake OpenAI for checks with real vector search; makeTestPdf.js: builds small test PDFs in memory
```

## Data models

Defined in `src/models/`, following [DOC/04-Database-Design.md](../DOC/04-Database-Design.md).

| Model | Collection | Indexes | Notes |
|---|---|---|---|
| `User` | `users` | `email` (unique); `username` (unique among users who have one) | `passwordHash` is never returned unless asked for, and is removed from JSON. `tokenVersion` ends old logins |
| `ProfilePhoto` | `profilephotos` | | `_id` is the id of the user, so each has at most one |
| `LoginSession` | `loginsessions` | `userId`; `expiresAt` (deletes expired ones) | One signed-in browser |
| `PasswordRequest` | `passwordrequests` | `requestId` (unique); `userId`; `resetTokenHash`; `expiresAt` (deletes expired ones) | One open request for a new password or email address. Holds only hashes of codes |
| `Document` | `documents` | `userId, createdAt` | `status`: `Processing` → `Ready` / `Failed`; PDF only |
| `DocumentChunk` | `documentchunks` | `documentId`; `userId, documentId` | `embedding` must have exactly 1536 numbers and is left out of normal queries |
| `ChatSession` | `chatsessions` | `userId, updatedAt` | `relatedDocumentIds`: one document, or the two that were compared |
| `ChatMessage` | `chatmessages` | `sessionId, createdAt`; `userId, role, createdAt` | `role`: user / assistant / system; `sourceReferences` holds citations |
| `Notification` | `notifications` | `userId, createdAt`; `userId, key` (unique, app updates only) | `type`: document_ready / document_failed / account / storage / update |

Every query on documents, chunks, sessions, messages or notifications must include the owner's `userId`. The Atlas Vector Search index on `embedding` is created by `services/vectorService.js`.

## Response format

- Success: `{ "success": true, "message": "...", "data": {} }`. Use `sendSuccess()` from `utils/apiResponse.js`.
- Error: `{ "success": false, "message": "...", "error": {} }`. Throw `ApiError` (for example `throw ApiError.notFound('Document not found')`) and the central error handler formats it.

The health route returns a flat `{ status, database }` on purpose, so uptime monitors can read it easily. It returns `503` with `status: "degraded"` when the database is not connected.
