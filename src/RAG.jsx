// RAG.jsx
import { useState, useRef, useEffect } from "react";
import { GoogleGenAI } from "@google/genai";
import * as XLSX from "xlsx";

const ai = new GoogleGenAI({ apiKey: import.meta.env.VITE_GEMINI_API_KEY });

// ---------- IndexedDB persistence ----------
const DB_NAME = "rag_vector_store";
const STORE_NAME = "vectors";
const DB_VERSION = 1;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function addVectorRecord(record) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).add(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAllVectorRecords() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function clearVectorStore() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Mirrors IndexedDB in memory so search doesn't hit the DB on every query.
let vectorCache = [];

async function loadVectorCache() {
  vectorCache = await getAllVectorRecords();
  return vectorCache.length;
}

// ---------- Tools ----------
const tools = [
  {
    type: "function",
    name: "search_employee_database",
    description: "Searches stored employee profiles for people matching a skill, role, or concept. Use this for any staffing question, e.g. 'who knows React?'.",
    parameters: {
      type: "object",
      properties: {
        search_query: { type: "string", description: "The skill, role, or concept to search for." }
      },
      required: ["search_query"]
    }
  }
];

function cosineSimilarity(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i]*b[i]; na += a[i]**2; nb += b[i]**2; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

async function embedAndStore(rows, fileName) {
  for (const text of rows) {
    const resp = await ai.models.embedContent({
      model: "gemini-embedding-001",
      contents: text,
      config: { taskType: "RETRIEVAL_DOCUMENT" }
    });
    const record = { text, embedding: resp.embeddings[0].values, fileName, addedAt: Date.now() };
    await addVectorRecord(record); // persist
    vectorCache.push(record);
    // keep the fast in-memory copy in sync
    
    await delay(2000);
  }
  return { status: "Success", message: `Stored ${rows.length} profile(s) from ${fileName}.` };
}

const toolExecutors = {
  search_employee_database: async (args) => {
    if (vectorCache.length === 0) {
      return { results: "The database is empty. Upload a spreadsheet first." };
    }
    const q = await ai.models.embedContent({
      model: "gemini-embedding-001",
      contents: args.search_query,
      config: { taskType: "RETRIEVAL_QUERY" }
    });
    const qVec = q.embeddings[0].values;
    const scored = vectorCache
      .map(r => ({ text: r.text, score: cosineSimilarity(qVec, r.embedding) }))
      .sort((a, b) => b.score - a.score);
    return { status: "Success", relevant_profiles: scored.slice(0, 3).map(r => r.text) };
  }
};

async function getAgenticReply(userText, previousInteractionID) {
  let interaction = await ai.interactions.create({
    model: "gemini-3.6-flash",
    system_instruction: "You are an internal IT Staffing AI. Answer staffing questions using the search tool against stored employee profiles.",
    input: userText,
    tools: tools,
    previous_interaction_id: previousInteractionID || undefined
  });

  let fcstep = interaction.steps?.find(s => s.type === "function_call");

  while (fcstep) {
    const args = fcstep.arguments || {};
    const result = await toolExecutors[fcstep.name](args);

    interaction = await ai.interactions.create({
      model: "gemini-3.6-flash",
      input: [{
        type: "function_result",
        name: fcstep.name,
        call_id: fcstep.id,
        result: result
      }],
      tools: tools,
      previous_interaction_id: interaction.id
    });
    fcstep = interaction.steps?.find(s => s.type === "function_call");
  }

  return interaction;
}

export default function RAG() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isIngesting, setIsIngesting] = useState(false);
  const [storedCount, setStoredCount] = useState(0);
  const [minimized, setMinimized] = useState(false);
  const [closed, setClosed] = useState(false);
  const scrollRef = useRef(null);
  const [lastInteractionId, setLastInteractionId] = useState(null);

  useEffect(() => {
    loadVectorCache().then(setStoredCount);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, isLoading]);

  async function handleFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;

    setIsIngesting(true);
    setMessages(prev => [...prev, { role: "assistant", content: `Reading ${file.name}...` }]);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet); // [{ Name, Role, Skills }, ...]
      const rowTexts = rows.map(r => `${r.Name} is a ${r.Role} skilled in ${r.Skills}.`);

      const result = await embedAndStore(rowTexts, file.name);
      setStoredCount(vectorCache.length);
      setMessages(prev => [...prev, { role: "assistant", content: result.message }]);
    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, { role: "assistant", content: `Couldn't parse ${file.name}. Check it's a valid .xlsx.` }]);
    } finally {
      setIsIngesting(false);
      e.target.value = ""; // allows re-selecting the same file later
    }
  }

  async function handleClearStorage() {
    await clearVectorStore();
    vectorCache = [];
    setStoredCount(0);
    setMessages(prev => [...prev, { role: "assistant", content: "Cleared all stored profiles." }]);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text || isLoading) return;

    setMessages(prev => [...prev, { role: "user", content: text }]);
    setInput("");
    setIsLoading(true);

    try {
      const interaction = await getAgenticReply(text, lastInteractionId);
      setLastInteractionId(interaction.id);
      setMessages(prev => [...prev, { role: "assistant", content: interaction.output_text }]);
    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, { role: "assistant", content: "Agent encountered an error. Try again." }]);
    } finally {
      setIsLoading(false);
    }
  }

  if (closed) {
    return (
      <button className="vista-restore-tab" onClick={() => setClosed(false)} style={{ right: "380px" }}>
        RAG Agent
      </button>
    );
  }

  return (
    <div className="vista-frame" style={{ right: "740px" }}>
      <div className="vista-titlebar">
        <div className="vista-titlebar-sheen" />
        <div className="vista-title">
          <span className="vista-title-icon"></span>
          RAG Data Ingestion
        </div>
        <div className="vista-controls">
          <button className="vista-btn minimize" aria-label="Minimize" onClick={() => setMinimized(m => !m)}>
            <span>&#8211;</span>
          </button>
          <button className="vista-btn maximize" aria-label="Maximize" disabled>
            <span>&#9633;</span>
          </button>
          <button className="vista-btn close" aria-label="Close" onClick={() => setClosed(true)}>
            <span>&#10005;</span>
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="vista-body">
          <div className="chat-messages" ref={scrollRef}>
            {messages.length === 0 && (
              <div className="chat-empty">RAG Agent initialized. Upload a spreadsheet, then ask a staffing question.</div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={`chat-bubble ${m.role}`}>{m.content}</div>
            ))}
            {isLoading && <div className="chat-bubble assistant typing">…</div>}
          </div>

          <div className="ingest-row" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", padding: "6px 8px" }}>
            <input type="file" accept=".xlsx,.xls" disabled={isIngesting} onChange={handleFileSelect} />
            <span style={{ fontSize: "0.8em", opacity: 0.7 }}>
              {storedCount} profile{storedCount === 1 ? "" : "s"} stored
            </span>
            <button type="button" onClick={handleClearStorage} disabled={isIngesting || storedCount === 0}>
              Clear
            </button>
          </div>

          <form className="chat-input-row" onSubmit={handleSubmit}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask e.g. Who knows React?"
            />
            <button type="submit" disabled={isLoading}>Send</button>
          </form>
        </div>
      )}
    </div>
  );
}