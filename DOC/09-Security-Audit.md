# Security Audit (Phase 16)

Date: 19 December 2026. Scope: the whole repository and its Git history. This is a self-review during development, not an independent penetration test.

Most points are checked automatically by `npm run release:check`, which runs the app in production mode. Run it before every release.

## Found and fixed

| Finding | Risk | Fix |
|---|---|---|
| The server accepted the example `JWT_SECRET` from `.env.example`, which is public | Anyone could forge a login for any user | The server refuses to start with it |
| No limit on sign-in attempts | Password guessing | 20 failures per address in 15 minutes |
| No limit on registrations and uploads | Bulk accounts, full storage, AI costs | 20 registrations per address and 30 uploads per user, per hour. Each user can store 200 MB (`STORAGE_LIMIT_MB`) |
| A stolen login stayed valid after a password change (added 20 December 2026) | The thief stays signed in for up to 7 days | Every password change ends all other logins |
| Signing out did not cancel the login on the server (fixed 20 December 2026) | A stolen token stayed valid for up to 7 days | Each login has a record on the server that can be ended, also from another device |
| No security headers | Injected scripts, framing by other sites | `helmet` with a policy that only allows the app's own files |
| Private answers could be cached | Data left in shared caches | `Cache-Control: no-store` on the API |

## Checked

| Area | Result |
|---|---|
| Secrets in the repository and its history | None. Only example values and test keys |
| Secrets in the built frontend | None |
| `.gitignore` | Covers `.env`, uploads, PDFs and builds |
| Sign-in required | All 41 private routes return `401` without a token |
| Separation of users | All 17 routes to another user's data return `404`; lists and totals show only own data |
| AI tools | Read-only and fixed. The user comes from the login, never from the model |
| Passwords | Hashed with bcrypt (cost 12), never returned. Unknown email and wrong password look the same |
| Password reset | Codes expire after 10 minutes, work once, allow 5 tries and are stored as keyed hashes. Answers are the same for unknown emails |
| Input | Types, lengths and ids are checked on every route. Database operators are refused |
| Uploads | Size, type and PDF signature checked, stored under random names outside the public folder |
| Changing the email | Needs the password and a code from the new inbox. The old address is told |
| Deleting an account | Needs the password and a typed confirmation. Removes all data of the user |
| Profile photos | Size and content checked, type taken from the content, shown only to their owner |
| Errors | Internal details are hidden in production |
| Frontend | Text is never inserted as HTML |
| Packages | No known problems in production packages (`npm audit --omit=dev`) |

**Validation library:** the phase plan suggests `zod` or `joi`. All routes were already validated by small tested functions in `utils/validators.js`, so these were kept instead of adding a package.

## Accepted risks

| Risk | Why it is accepted |
|---|---|
| The login token is kept in `localStorage`, where an injected script could read it | The content policy blocks foreign scripts and the app never renders HTML. `HttpOnly` cookies would be safer, but need protection against cross-site requests |
| Logins from before 20 December 2026 are not in the list of devices, and signing out does not cancel their token | They end after at most 7 days, with a new password, or with "Log out from all devices" |
| Email addresses are not verified at sign-up | Not part of version 1. Someone who mistypes their address cannot receive a password code |
| Sign-up says if an email already has an account | Common, and limited to 20 attempts an hour per address. The password pages do not reveal it. Verifying emails at sign-up would solve both |
| Someone can use up another person's 5 password codes an hour, so that person has to wait | Without the limit, their inbox could be flooded. Their password and logins are not affected |
| Users can turn off security alerts, and so can someone at their open session | The user gets one last email about it, and the old address is always told about a new one |
| Anyone can register and use the owner's AI credit | Limited per user, but not in total. Set a spending limit in the AI account |
| A PDF can contain text that tries to steer the AI | The AI can only read the user's own data, so the worst result is a wrong answer to the person who uploaded it |
| Document text goes to the AI provider (OpenAI or Google) | Needed for the app to work. Users are told at upload and in the chat |
| With Gemini's free tier, Google may use the content to improve its products | Only for trying the app with documents that are not private. Use a paid account for real users |
| `npm audit` reports two moderate problems in `nodemon` | Development only, not installed in production |

## Acceptance criteria (SRS section 10)

"Passed" means tested automatically with the real database and real vector search, and a fake AI server.

| # | Criterion | Status |
|---|---|---|
| 1 | Register and sign in | Passed |
| 2 | Protected APIs reject unauthorized requests | Passed |
| 3 | Upload PDFs | Passed |
| 4 | Text is extracted and processed | Passed |
| 5 | Processing status is shown | Passed |
| 6 | Ask questions about documents | Passed |
| 7 | Answers are based on the document | Passed with the real AI model |
| 8 | AI says when information is missing | Passed with the real AI model |
| 9 | Sources are shown | Passed |
| 10 | Chat history is saved | Passed |
| 11 | Users cannot access others' data | Passed |
| 12 | Function calling through approved functions | Passed |
| 13 | The agent selects the right tools | Passed with the real AI model |
| 14 | Errors are handled | Passed |

Criteria 7, 8 and 13 were tested on 2026-12-19 with Gemini (`gemini-3.5-flash-lite`) and a small four-page test PDF: four questions the document answers, two it does not, two general messages, and the five tool questions of `npm run ai:ping`. This is a small sample. They have not been tested with OpenAI.

Repeat this after changing the AI model:

1. Run `npm run ai:ping` in `server`. It shows which tool the model picks for five sample questions (13).
2. Upload a PDF you know. Ask questions it answers and check the cited pages (7).
3. Ask questions it does not answer. The reply should say that the information was not found (8).
