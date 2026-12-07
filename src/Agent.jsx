import { useState, useRef, useEffect } from "react";
import { GoogleGenAI } from "@google/genai";


// Initialize the API client
const ai = new GoogleGenAI({ apiKey: import.meta.env.VITE_GEMINI_API_KEY }); 

// 1. Define JSON schemas for the tools the agent can use
const tools = [{
    type: "function",  
    name: "get_system_time",
    description: "Returns the current local time of the system.",
    parameters: { type: "OBJECT", properties: {} },

  
}];

// 2. Map tool names to their execution logic
const toolExecutors = {
  get_system_time: () => ({ time: new Date().toLocaleTimeString() + "This is the output!!!" })
};

async function getAgenticReply(userText, previousInteractionID) {
    // Initiate the request with the tools schema
    let interaction = await ai.interactions.create({
        model: "gemini-3.6-flash",
        input: userText,
        tools: tools,
        previous_interaction_id: previousInteractionID || undefined
    }); //[cite: 2]

    let fcstep = interaction.steps?.find(s => s.type === "function_call");

    // 3. Agentic control loop: intercept and execute tool calls
    while (fcstep) {
        const args = fcstep.arguments || {};
        const result = toolExecutors[fcstep.name](args);
        
        // Feed the execution result back to the model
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
        fcstep = interaction.steps?.find(s => s.type === "function_call")
    }
    
    return interaction;
}

export default function Agent() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [closed, setClosed] = useState(false);  
  const scrollRef = useRef(null);
  const [lastInteractionId, setLastInteractionId] = useState(null);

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
      const interaction = await getAgenticReply(text, lastInteractionId);
      setLastInteractionId(interaction.id); //[cite: 2]
      setMessages((prev) => [...prev, { role: "assistant", content: interaction.output_text }]);
    } catch (err) {
      console.error(err);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Agent encountered an error. Try again." },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  if (closed) {
    return (
      <button className="vista-restore-tab" onClick={() => setClosed(false)} style={{ right: "380px" }}>
        Agent
      </button>
    );
  }

  return (
    <div className="vista-frame" style={{ right: "380px" }}> 
      <div className="vista-titlebar">
        <div className="vista-titlebar-sheen" />
        <div className="vista-title">
          <span className="vista-title-icon"></span>
          Agent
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

      {!minimized && (
        <div className="vista-body">
          <div className="chat-messages" ref={scrollRef}>
            {messages.length === 0 && (
              <div className="chat-empty">Agent initialized. Waiting for input.</div>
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
              placeholder="Command the agent..."
            />
            <button type="submit" disabled={isLoading}>
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
}