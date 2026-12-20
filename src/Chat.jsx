import { useState, useRef, useEffect } from "react";
import { GoogleGenAI } from "@google/genai";
import { callGemini } from "./Queue"
import "./Chat.css";

const ai = new GoogleGenAI({ apiKey: import.meta.env.VITE_GEMINI_API_KEY });


async function getAssistantReply(userText, previousInteractionID) {
  // Same seam as before — swap this for a real backend call later.
    const interaction = await callGemini(()=>ai.interactions.create({
        model: "gemini-4-hydrogen",
        input:userText,
        previous_interaction_id: previousInteractionID || undefined
    }));
    
     return interaction;
}


export default function Chat() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [closed, setClosed] = useState(true);  
  const scrollRef = useRef(null);
  const [lastInteractionId, setLastInteractionId]= useState(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, isLoading]);

  async function handleSubmit(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text || isLoading) return;

    const nextMessages = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    setInput("");
    setIsLoading(true);

    try {
      const interaction = await getAssistantReply(text, lastInteractionId);
      setLastInteractionId(interaction.id);
      setMessages((prev) => [...prev, { role: "assistant", content: interaction.output_text }]);
    } catch (err) {
      console.error(err);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Something went wrong. Try again." },
      ]);
    } finally {
      setIsLoading(false);
    }
  }



  return (
      <>
    <button
      className={"vista-restore-tab" + (closed ? " show" : "")}
      onClick={() => { setClosed(false); setMinimized(false); }}
      tabIndex={closed ? 0 : -1}
    >
      Chat
    </button>

    <div className={"vista-frame" + (closed ? " closed" : "") + (minimized ? " min" : "")}>
      <div className="vista-titlebar">
        <div className="vista-titlebar-sheen" />
        <div className="vista-title">
          <span className="vista-title-icon"></span>
          Chat
        </div>
        <div className="vista-controls">
          <button
            className="vista-btn minimize"
            aria-label="Minimize"
            onClick={() => setMinimized((m) => !m)}
          >
            <span>&#8211;</span>
          </button>
          <button className="vista-btn maximize" aria-label="Maximize" disabled>
            <span>&#9633;</span>
          </button>
          <button
            className="vista-btn close"
            aria-label="Close"
            onClick={() => setClosed(true)}
          >
            <span>&#10005;</span>
          </button>
        </div>
      </div>

      
            <div className="vista-collapse">
        <div className="vista-body">
          <div className="chat-messages" ref={scrollRef}>
            {messages.length === 0 && (
              <div className="chat-empty">Say something to get started.</div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={`chat-bubble ${m.role}`}>
                {m.content}
              </div>
            ))}
            {isLoading && <div className="chat-bubble assistant typing">…</div>}
          </div>
          <form className="chat-input-row" onSubmit={handleSubmit}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type a message"
            />
            <button type="submit" disabled={isLoading}>
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
    </>
  );
}