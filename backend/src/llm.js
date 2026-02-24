const FALLBACK_REPLY = "Sorry, I don't have information about that.";

function buildPrompt({ relevantDocs, historyPairs, currentQuestion }) {
  const docsBlock = relevantDocs
    .map((d, i) => `Doc ${i + 1}\nTitle: ${d.title}\nContent: ${d.content}`)
    .join("\n\n");

  const historyBlock = historyPairs.length
    ? historyPairs
        .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
        .join("\n")
    : "No previous messages.";

  const system = [
    "You are a support assistant.",
    "Answer ONLY from the provided documentation.",
    `If answer is not present in docs, reply exactly: ${FALLBACK_REPLY}`,
    "Do not invent, assume, or add external info."
  ].join(" ");

  const user = [
    "Documentation:",
    docsBlock,
    "",
    "Recent Conversation:",
    historyBlock,
    "",
    `Current User Question: ${currentQuestion}`,
    "",
    "Answer in a short helpful way, using only documentation."
  ].join("\n");

  return { system, user };
}

async function getLlmReply({ relevantDocs, historyPairs, currentQuestion }) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("LLM API failure: OPENAI_API_KEY is missing");
  }

  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const { system, user } = buildPrompt({ relevantDocs, historyPairs, currentQuestion });

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user }
      ],
      temperature: 0
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`LLM API failure: ${response.status} ${errText}`);
  }

  const data = await response.json();
  const reply = data?.choices?.[0]?.message?.content?.trim();
  const tokensUsed = data?.usage?.total_tokens || 0;

  return {
    reply: reply || FALLBACK_REPLY,
    tokensUsed
  };
}

function isGroundedReply(reply, relevantDocs) {
  const text = (reply || "").toLowerCase().trim();
  if (!text) return false;
  if (text === FALLBACK_REPLY.toLowerCase()) return true;
  if (!relevantDocs.length) return false;

  const docText = relevantDocs
    .map((d) => `${d.title} ${d.content}`.toLowerCase())
    .join(" ");

  const tokens = text
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 3);

  if (!tokens.length) return false;

  const overlap = tokens.reduce((sum, token) => sum + (docText.includes(token) ? 1 : 0), 0);
  return overlap / tokens.length >= 0.35;
}

export { FALLBACK_REPLY, getLlmReply, isGroundedReply };
