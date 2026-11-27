import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Bot, Send, User } from "lucide-react";
import { useEcoSense } from "../context/EcoSenseContext";
import { ChatMessage } from "../types/ecosense";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/SkeletonLoader";

const SUGGESTED_QUESTIONS_EN = [
  "Why was air pollution high recently?",
  "How can I cut my water bill based on our night flow?",
  "Is it safe to go for a run outdoors today?",
  "Which hours have the highest energy load and CO₂ impact?",
];

const SUGGESTED_QUESTIONS_HI = [
  "हाल ही में वायु प्रदूषण इतना अधिक क्यों था?",
  "रात के पानी के रिसाव को देखते हुए पानी का बिल कैसे कम करें?",
  "क्या आज बाहर दौड़ने जाना सुरक्षित है?",
  "बिजली की खपत और CO₂ कम करने का सबसे आसान तरीका क्या है?",
];

export const AskEcoSensePage: React.FC = () => {
  const { datasetSummary, settings, dataCleared, restoreDemoData } = useEcoSense();

  const [language, setLanguage] = useState<"en" | "hi">(settings.language);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: `Hello! I am EcoSense AI. I have reviewed the latest metrics for ${datasetSummary.locationName} (Eco Health Score ${datasetSummary.ecoScores.overall}/100, current AQI ${datasetSummary.air.latestAqi}, and ${datasetSummary.totalAnomalies} detected anomalies). Ask me anything about your air, water, or energy data.`,
      timestamp: new Date().toISOString(),
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  const sendMessage = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || sending) return;

    setError(null);
    setInput("");
    setSending(true);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const assistantId = `a-${Date.now() + 1}`;
    const placeholderAssistant: ChatMessage = {
      id: assistantId,
      role: "assistant",
      text: "",
      timestamp: new Date().toISOString(),
      isStreaming: true,
    };

    const historyPayload = messages
      .filter((m) => m.id !== "welcome")
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg, placeholderAssistant]);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
          summary: datasetSummary,
          language,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Request failed (${res.status})`);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error("Streaming is unavailable in this browser.");

      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n\n");
        buffer = lines.pop() ?? "";

        for (const chunk of lines) {
          const dataLine = chunk
            .split("\n")
            .find((l) => l.startsWith("data: "));
          if (!dataLine) continue;
          const payload = JSON.parse(dataLine.slice(6)) as {
            delta?: string;
            done?: boolean;
            error?: string;
          };
          if (payload.error) {
            throw new Error(payload.error);
          }
          if (payload.delta) {
            accumulated += payload.delta;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, text: accumulated } : m
              )
            );
          }
        }
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId ? { ...m, isStreaming: false } : m
        )
      );
    } catch (err) {
      const errText = err instanceof Error ? err.message : "Failed to get AI response.";
      setError(errText);
      setMessages((prev) => prev.filter((m) => m.id !== assistantId));
    } finally {
      setSending(false);
    }
  };

  if (dataCleared) {
    return (
      <EmptyState
        title="No active context for Ask EcoSense"
        description="Load the demo dataset or upload your own measurements so EcoSense AI can answer questions grounded in your data."
        onAction={restoreDemoData}
      />
    );
  }

  const chips = language === "hi" ? SUGGESTED_QUESTIONS_HI : SUGGESTED_QUESTIONS_EN;

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F241D] dark:text-[#E6F2ED]">
            Ask EcoSense
          </h1>
          <p className="mt-1 text-sm text-[#4C6B60] dark:text-[#90AFA3]">
            Conversational sustainability advisor grounded in {datasetSummary.locationName} metrics · AI answers are advisory
          </p>
        </div>

        <div className="flex items-center p-1 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15">
          <button
            type="button"
            onClick={() => setLanguage("en")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              language === "en"
                ? "bg-[#0B2E24] text-white dark:bg-emerald-600"
                : "text-[#4C6B60] dark:text-[#90AFA3]"
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLanguage("hi")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              language === "hi"
                ? "bg-[#0B2E24] text-white dark:bg-emerald-600"
                : "text-[#4C6B60] dark:text-[#90AFA3]"
            }`}
          >
            हिंदी
          </button>
        </div>
      </div>

      {/* Suggested Question Chips */}
      <div className="flex flex-wrap gap-2">
        {chips.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => sendMessage(q)}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15 text-xs font-medium text-[#0F241D] dark:text-[#E6F2ED] hover:border-emerald-600/40 transition-colors cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <Card className="flex flex-col h-[520px] overflow-hidden">
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${
                msg.role === "user" ? "flex-row-reverse" : ""
              }`}
            >
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  msg.role === "user"
                    ? "bg-[#0B2E24] text-white dark:bg-emerald-700"
                    : "bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300"
                }`}
              >
                {msg.role === "user" ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>

              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === "user"
                    ? "bg-[#0B2E24] text-white dark:bg-emerald-800"
                    : "bg-[#F4FAF7] dark:bg-[#0B1512] text-[#0F241D] dark:text-[#E6F2ED] border border-emerald-950/[0.06] dark:border-emerald-200/[0.08]"
                }`}
              >
                {msg.text || (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#567469] dark:text-[#86A498]">
                    Analyzing current summary...
                  </span>
                )}
                {msg.isStreaming && msg.text && (
                  <span className="inline-block w-1.5 h-4 ml-1 bg-emerald-600 align-middle animate-pulse" />
                )}
                {msg.role === "assistant" && !msg.isStreaming && (
                  <p className="mt-2 pt-2 border-t border-emerald-950/[0.06] dark:border-emerald-200/[0.08] text-[11px] text-[#567469] dark:text-[#86A498]">
                    AI Advisory · Grounded in {datasetSummary.locationName} session summary
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>

        {error && (
          <div className="mx-5 mb-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 flex items-center gap-2 text-xs text-red-700 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-4 border-t border-emerald-950/[0.07] dark:border-emerald-200/[0.08] flex items-center gap-2.5 bg-white dark:bg-[#111E1A]"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              language === "hi"
                ? "वायु गुणवत्ता, पानी या बिजली के बारे में पूछें..."
                : "Ask about pollution spikes, water leaks, energy savings, or outdoor safety..."
            }
            aria-label="Ask EcoSense question"
            className="flex-1 px-4 py-2.5 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/10 dark:border-emerald-200/15 text-sm text-[#0F241D] dark:text-[#E6F2ED] placeholder:text-[#567469] focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send message"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0B2E24] hover:bg-[#114234] dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </Card>
    </div>
  );
};
