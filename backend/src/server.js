import "dotenv/config";
import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { all, ensureSession, initDb, run, touchSession } from "./db.js";
import { getRelevantDocs, loadDocs } from "./docs.js";
import { FALLBACK_REPLY, getLlmReply, isGroundedReply } from "./llm.js";

const PORT = Number(process.env.PORT || 5000);

function createApp() {
  const app = express();

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests. Please try again later." }
  });

  app.use(cors());
  app.use(express.json());
  app.use("/api", limiter);

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/chat", async (req, res) => {
    try {
      const { sessionId, message } = req.body || {};

      if (!sessionId || typeof sessionId !== "string") {
        return res.status(400).json({ error: "Missing or invalid sessionId" });
      }
      if (!message || typeof message !== "string" || !message.trim()) {
        return res.status(400).json({ error: "Missing or invalid message" });
      }

      await ensureSession(sessionId);

      const historyRows = await all(
        `
        SELECT role, content, created_at
        FROM messages
        WHERE session_id = ?
        ORDER BY created_at DESC
        LIMIT 10
        `,
        [sessionId]
      );
      const historyPairs = historyRows.reverse();

      await run(
        "INSERT INTO messages (session_id, role, content) VALUES (?, 'user', ?)",
        [sessionId, message.trim()]
      );
      await touchSession(sessionId);

      const relevantDocs = getRelevantDocs(message);
      let reply = FALLBACK_REPLY;
      let tokensUsed = 0;

      if (relevantDocs.length > 0) {
        try {
          const llmResult = await getLlmReply({
            relevantDocs,
            historyPairs,
            currentQuestion: message.trim()
          });
          reply = llmResult.reply || FALLBACK_REPLY;
          tokensUsed = llmResult.tokensUsed || 0;
          if (!isGroundedReply(reply, relevantDocs)) {
            reply = FALLBACK_REPLY;
          }
        } catch (err) {
          return res.status(502).json({
            error: err instanceof Error ? err.message : "LLM API failure"
          });
        }
      }

      await run(
        "INSERT INTO messages (session_id, role, content) VALUES (?, 'assistant', ?)",
        [sessionId, reply]
      );
      await touchSession(sessionId);

      return res.json({ reply, tokensUsed });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : "Internal server error"
      });
    }
  });

  app.get("/api/conversations/:sessionId", async (req, res) => {
    try {
      const { sessionId } = req.params;
      if (!sessionId) {
        return res.status(400).json({ error: "Missing sessionId" });
      }

      const rows = await all(
        `
        SELECT id, session_id, role, content, created_at
        FROM messages
        WHERE session_id = ?
        ORDER BY created_at ASC, id ASC
        `,
        [sessionId]
      );

      return res.json(rows);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : "DB failure"
      });
    }
  });

  app.get("/api/sessions", async (_req, res) => {
    try {
      const rows = await all(
        `
        SELECT id AS sessionId, updated_at AS lastUpdated, created_at
        FROM sessions
        ORDER BY updated_at DESC
        `
      );
      return res.json(rows);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : "DB failure"
      });
    }
  });

  return app;
}

const app = createApp();

async function bootstrap() {
  loadDocs();
  await initDb();
  return new Promise((resolve, reject) => {
    const server = app.listen(PORT, () => {
      console.log(`Backend listening on http://localhost:${PORT}`);
      resolve(server);
    });
    server.on("error", reject);
  });
}

if (process.env.NODE_ENV !== "test") {
  bootstrap().catch((err) => {
    console.error("Startup failed:", err);
    process.exit(1);
  });
}

export { app, createApp, bootstrap };
