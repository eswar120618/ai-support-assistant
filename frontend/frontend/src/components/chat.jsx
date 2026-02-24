import { useEffect, useState, useCallback } from "react";
import { v4 as uuidv4 } from "uuid";
import api from "../api";

export default function Chat() {
  const [sessions, setSessions] = useState([]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [sessionId, setSessionId] = useState(
    localStorage.getItem("sessionId") || uuidv4()
  );

  const fetchConversation = useCallback(async () => {
    try {
      const res = await api.get(`/conversations/${sessionId}`);
      setMessages(res.data || []);
      setError("");
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to fetch conversation.");
    }
  }, [sessionId]);

  const fetchSessions = useCallback(async () => {
    try {
      const res = await api.get("/sessions");
      setSessions(res.data || []);
    } catch {
      // Ignore sidebar refresh failures; chat still works.
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("sessionId", sessionId);
    fetchConversation();
    fetchSessions();
  }, [sessionId, fetchConversation, fetchSessions]);

  const sendMessage = async () => {
    const message = input.trim();
    if (!message || loading) return;

    setError("");
    setLoading(true);

    try {
      const res = await api.post("/chat", {
        sessionId,
        message
      });

      const now = new Date().toISOString();
      setMessages((prev) => [
        ...prev,
        { session_id: sessionId, role: "user", content: message, created_at: now },
        {
          session_id: sessionId,
          role: "assistant",
          content: res.data.reply,
          created_at: new Date().toISOString()
        }
      ]);

      setInput("");
      fetchSessions();
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to send message.");
    } finally {
      setLoading(false);
    }
  };

  const newChat = () => {
    const newId = uuidv4();
    setSessionId(newId);
    setMessages([]);
    fetchSessions();
  };

  const formatTime = (ts) => {
    if (!ts) return "";
    const date = new Date(ts);
    return date.toLocaleString();
  };

  const escapeHtml = (value) =>
    value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const renderAssistantHtml = (value = "") => {
    const escaped = escapeHtml(value);
    return escaped
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/`(.+?)`/g, "<code>$1</code>")
      .replace(/\n/g, "<br />");
  };

  const selectSession = (id) => {
    if (!id || id === sessionId) return;
    setSessionId(id);
  };

  return (
    <div className="chat-shell">
      <aside className="session-panel">
        <div className="panel-header">
          <h3>Sessions</h3>
          <button onClick={newChat}>New Chat</button>
        </div>
        <div className="session-list">
          {sessions.map((s) => (
            <button
              key={s.sessionId}
              className={`session-item ${s.sessionId === sessionId ? "active" : ""}`}
              onClick={() => selectSession(s.sessionId)}
            >
              <span className="session-name">{s.sessionId.slice(0, 8)}</span>
              <span className="session-time">{formatTime(s.lastUpdated)}</span>
            </button>
          ))}
        </div>
      </aside>

      <div className="chat-container">
        <div className="header">
          <h2>AI Support Assistant</h2>
          <span className="session-id">Session: {sessionId.slice(0, 8)}</span>
        </div>

        {error ? <div className="error">{error}</div> : null}

        <div className="messages">
          {messages.map((msg, i) => (
            <div key={i} className={`message ${msg.role}`}>
              {msg.role === "assistant" ? (
                <div
                  className="message-content markdown-content"
                  dangerouslySetInnerHTML={{ __html: renderAssistantHtml(msg.content || "") }}
                />
              ) : (
                <div className="message-content">{msg.content}</div>
              )}
              <div className="message-time">{formatTime(msg.created_at)}</div>
            </div>
          ))}
          {loading && <div className="message assistant">Typing...</div>}
        </div>

        <div className="input-area">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") sendMessage();
            }}
            placeholder="Ask your question..."
            disabled={loading}
          />
          <button onClick={sendMessage} disabled={loading || !input.trim()}>
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
