import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const docsPath = path.resolve(__dirname, "..", "docs.json");

let docsCache = [];

function loadDocs() {
  const raw = fs.readFileSync(docsPath, "utf-8");
  const parsed = JSON.parse(raw);
  docsCache = Array.isArray(parsed) ? parsed : [];
  return docsCache;
}

function getDocs() {
  if (!docsCache.length) return loadDocs();
  return docsCache;
}

function tokenize(text) {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

function getRelevantDocs(question, maxResults = 3) {
  const docs = getDocs();
  const qTokens = new Set(tokenize(question));
  if (!qTokens.size) return [];

  const scored = docs
    .map((doc) => {
      const docTokens = tokenize(`${doc.title} ${doc.content}`);
      const overlap = docTokens.reduce((sum, token) => sum + (qTokens.has(token) ? 1 : 0), 0);
      return { doc, score: overlap };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map((x) => x.doc);

  return scored;
}

export { loadDocs, getDocs, getRelevantDocs };
