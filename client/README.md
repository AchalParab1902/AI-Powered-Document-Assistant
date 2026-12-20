# DocuMind AI - Frontend Client

This is the frontend Single Page Application (SPA) for the **AI-Powered Document Assistant**.

## Tech Stack
- **Framework:** React 19 + Vite 8
- **Routing:** React Router DOM (v7)
- **Styling:** Tailwind CSS (v4)
- **Icons:** Lucide React
- **HTTP Client:** Axios
- **PDF viewer:** pdf.js (`pdfjs-dist`), loaded only when a document is opened

Charts are drawn as SVG in `components/dashboard/DailyChart.jsx`, without a chart library.

## Available Scripts
- `npm run dev`: Starts the local development server at `http://localhost:5173`.
- `npm run build`: Compiles and bundles production-ready assets into `dist/`.
- `npm run preview`: Locally previews the production build.

## Page Routes
- `/` or `/dashboard`: Numbers, recent documents and conversations, AI actions and charts.
- `/documents`: All documents, with search, filter, sorting and pages. `/favorites` and `/recent` show the same list, filtered.
- `/documents/:documentId`: Read a PDF. `?page=3` opens a page.
- `/analytics`: Uploads, questions, storage and processing status over 7, 30 or 90 days.
- `/settings/:section`: `profile`, `appearance`, `security`, `notifications`, `usage`, `devices` or `danger` (delete the account). `/settings` opens the profile.
- `/help`: Common questions, service status and keyboard shortcuts.
- `/login`: User Authentication Sign-In.
- `/register`: New Account Registration.
- `/chat`: Choose a processed document.
- `/chat/:documentId`: Start a new conversation about a document. Answers show the pages they came from, or say that they come from the document list or are general.
- `/chat/sessions/:sessionId`: A saved conversation: read it again or continue it. A new conversation moves here after its first answer.
- `/history`: All saved conversations, most recently used first, with search, rename and delete.
- `*`: 404 Not Found Page.

## Theme

Colours are tokens in `src/index.css`, with a second set for `data-theme="dark"`. Use `bg-surface`, `bg-primary` and the `ink` colours instead of fixed ones such as `bg-white`, and both themes work without extra classes. `public/theme.js` sets the theme before the page is drawn. It is a separate file because the content policy blocks inline scripts.
