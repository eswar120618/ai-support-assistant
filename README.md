# AI-Powered Support Assistant

Full-stack assignment solution with:
- `frontend/frontend` -> React chat client
- `backend` -> Node.js (Express) API + SQLite + LLM integration

## 1. Setup

### Backend
1. `cd backend`
2. `npm install`
3. Copy `.env.example` to `.env` and set `OPENAI_API_KEY`
4. `npm run start`
5. (Optional) run tests with `npm test`

Backend runs on `http://localhost:5000`.

### Frontend
1. `cd frontend/frontend`
2. `npm install`
3. Copy `.env.example` to `.env` (optional if backend is on default URL)
4. `npm run dev`

Frontend runs on `http://localhost:5173` (or next available port).

## 2. API Docs

### `POST /api/chat`
Request:
```json
{
  "sessionId": "abc123",
  "message": "How can I reset my password?"
}
```

Response:
```json
{
  "reply": "Users can reset password from Settings > Security.",
  "tokensUsed": 123
}
```

### `GET /api/conversations/:sessionId`
Returns all messages for the session in chronological order.

### `GET /api/sessions`
Returns sessions ordered by most recently updated:
```json
[
  {
    "sessionId": "abc123",
    "lastUpdated": "2026-02-24 11:20:00",
    "created_at": "2026-02-24 11:00:00"
  }
]
```

## 3. SQLite Schema

### `sessions`
- `id` TEXT PRIMARY KEY
- `created_at` DATETIME
- `updated_at` DATETIME

### `messages`
- `id` INTEGER PRIMARY KEY AUTOINCREMENT
- `session_id` TEXT (FK -> sessions.id)
- `role` TEXT (`user` or `assistant`)
- `content` TEXT
- `created_at` DATETIME

## 4. Document-Based Answering

- Product knowledge lives in `backend/docs.json`.
- Backend performs simple relevance matching against docs.
- If no doc matches, reply is exactly:
  - `Sorry, I don't have information about that.`
- For matched docs, backend builds an LLM prompt using:
  - relevant documentation
  - last 5 user+assistant pairs from SQLite
  - current question
- A strict grounding guard validates LLM reply overlap with selected docs and forces fallback for ungrounded responses.

## 5. Rate Limiting + Error Handling

- Per-IP rate limit on `/api/*` via `express-rate-limit`.
- JSON errors for:
  - missing `sessionId`/`message`
  - LLM API failure
  - DB failure

## 6. Assumptions

- OpenAI-compatible API is used (`OPENAI_API_KEY` required).
- `OPENAI_MODEL` defaults to `gpt-4o-mini`.
- SQLite database file is `backend/database.db` by default.

## 7. Screenshots

Add screenshots in this section before final submission.

## 8. Added UX/Bonus Improvements

- Session sidebar with recent sessions from `GET /api/sessions`.
- Markdown-style rendering for assistant replies (`**bold**`, inline code, line breaks).
- Backend integration tests using Node built-in test runner.
