import "dotenv/config";
import express, { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw Object.assign(new Error("GEMINI_API_KEY is not configured in the server environment."), {
      statusCode: 503,
      code: "MISSING_API_KEY",
    });
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

const BASE_SYSTEM_PROMPT = `You are EcoSense AI, an environmental data scientist and community sustainability advisor.
Follow these strict rules:
1. Base every claim strictly on the supplied aggregated metrics and anomaly records. Never invent measurements, dates, or statistics not present in the input.
2. Clearly label any uncertain causal explanations as hypotheses (e.g., "Hypothesis: ...").
3. Always provide an honest confidence level (High, Medium, or Low) grounded in the data completeness and pattern clarity.
4. Keep language clear, accessible, and practical for communities and city planners.
5. For health or air-quality advisories, remind users to consult a qualified healthcare professional for personal medical decisions.`;

function mapGeminiError(err: unknown): { status: number; message: string; code: string } {
  const errorObj = err as { status?: number; statusCode?: number; code?: string; message?: string };
  let msg = errorObj?.message || "Unexpected AI service error.";
  // Extract nested JSON message if SDK stringifies API error JSON
  try {
    const parsed = JSON.parse(msg);
    if (parsed?.error?.message) msg = parsed.error.message;
    if (typeof msg === "string" && msg.startsWith("{")) {
      const inner = JSON.parse(msg);
      if (inner?.error?.message) msg = inner.error.message;
    }
  } catch {
    // keep raw msg
  }

  if (errorObj?.statusCode === 503 || errorObj?.code === "MISSING_API_KEY") {
    return {
      status: 503,
      code: "MISSING_API_KEY",
      message: "Gemini API key is not configured. Please check your key in Settings > Secrets.",
    };
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      code: "RATE_LIMITED",
      message: "AI request limit reached temporarily. Please wait a moment and try again.",
    };
  }
  if (msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("high demand")) {
    return {
      status: 503,
      code: "MODEL_BUSY",
      message: "Gemini is experiencing brief high demand. Please click Retry in a moment.",
    };
  }
  if (msg.includes("403") || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      code: "API_KEY_INVALID",
      message: "Gemini API key was rejected. Please verify the key in Settings > Secrets.",
    };
  }
  return {
    status: errorObj?.status || 500,
    code: "GEMINI_ERROR",
    message: msg,
  };
}

function isTransientError(err: unknown): boolean {
  const e = err as { status?: number; message?: string };
  const msg = e?.message || "";
  return e?.status === 503 || e?.status === 429 || msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("429");
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateStructuredJson<T>(params: {
  prompt: string;
  schema: Record<string, unknown>;
  systemInstruction: string;
  thinkingLevel?: ThinkingLevel;
}): Promise<T> {
  const ai = getAiClient();
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const promptText =
      attempt === 0
        ? params.prompt
        : `${params.prompt}\n\nIMPORTANT: Return strictly valid JSON conforming to the response schema with no markdown fences.`;

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: promptText,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: "application/json",
          responseSchema: params.schema,
          thinkingConfig: {
            thinkingLevel: params.thinkingLevel ?? ThinkingLevel.LOW,
          },
        },
      });

      const raw = (response.text ?? "").trim();
      const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      return JSON.parse(cleaned) as T;
    } catch (err) {
      lastError = err;
      if (attempt < 2 && isTransientError(err)) {
        await sleep(500 * (attempt + 1));
        continue;
      }
      if (attempt === 0 && !(err as { status?: number })?.status) {
        // Retry once on JSON parse error
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Failed to generate structured AI response: ${String(lastError)}`);
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // 1. Explain a specific clicked anomaly
  app.post("/api/ai/explain-anomaly", async (req: Request, res: Response) => {
    try {
      const { anomaly, summary, language = "en" } = req.body ?? {};
      if (!anomaly || typeof anomaly !== "object") {
        res.status(400).json({ error: "Missing anomaly payload." });
        return;
      }

      const langNote =
        language === "hi"
          ? "Respond entirely in natural, easy-to-read Hindi (Devanagari script)."
          : "Respond in clear, plain English.";

      const schema = {
        type: Type.OBJECT,
        properties: {
          plainExplanation: {
            type: Type.STRING,
            description: "2-3 sentence plain-language explanation of what the anomaly means based strictly on the recorded value vs expected range.",
          },
          likelyHypotheses: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "2-3 plausible root-cause hypotheses, each prefixed with 'Hypothesis: '.",
          },
          immediateActions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "2-3 practical immediate actions communities or households can take.",
          },
          healthOrImpactNote: {
            type: Type.STRING,
            description: "Concise advisory note on health or resource impact. Remind users to consult a professional for medical decisions if health-related.",
          },
          confidence: {
            type: Type.STRING,
            description: "One of: High, Medium, Low",
          },
        },
        required: [
          "plainExplanation",
          "likelyHypotheses",
          "immediateActions",
          "healthOrImpactNote",
          "confidence",
        ],
      };

      const data = await generateStructuredJson({
        systemInstruction: `${BASE_SYSTEM_PROMPT}\n${langNote}`,
        schema,
        prompt: `Analyze this detected environmental anomaly and the surrounding summary metrics:
Anomaly: ${JSON.stringify(anomaly)}
Dataset Context Summary: ${JSON.stringify(summary ?? {})}`,
      });

      res.json(data);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // 2. Comprehensive AI Insights from aggregated summary
  app.post("/api/ai/insights", async (req: Request, res: Response) => {
    try {
      const { summary, explainLike12 = false, language = "en" } = req.body ?? {};
      if (!summary || typeof summary !== "object") {
        res.status(400).json({ error: "Missing dataset summary payload." });
        return;
      }

      const styleInstruction = explainLike12
        ? "Use very simple, friendly everyday analogies suitable for a curious 12-year-old student, while staying accurate to the numbers."
        : "Use clear, accessible civic and environmental advisor language.";
      const langNote =
        language === "hi"
          ? "Write every single string field in natural Hindi (Devanagari script)."
          : "Write all fields in English.";

      const schema = {
        type: Type.OBJECT,
        properties: {
          plainLanguageSummary: { type: Type.STRING },
          overallConfidence: { type: Type.STRING },
          keyFindings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                detail: { type: Type.STRING },
                domain: { type: Type.STRING },
                severity: { type: Type.STRING },
                confidence: { type: Type.STRING },
              },
              required: ["title", "detail", "domain", "severity", "confidence"],
            },
          },
          risks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                riskTitle: { type: Type.STRING },
                likelihood: { type: Type.STRING },
                impact: { type: Type.STRING },
                affectedGroup: { type: Type.STRING },
                advisoryNote: { type: Type.STRING },
              },
              required: ["riskTitle", "likelihood", "impact", "affectedGroup", "advisoryNote"],
            },
          },
          rootCauseHypotheses: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                hypothesis: { type: Type.STRING },
                supportingEvidence: { type: Type.STRING },
                confidence: { type: Type.STRING },
              },
              required: ["hypothesis", "supportingEvidence", "confidence"],
            },
          },
          forecastNarration: { type: Type.STRING },
        },
        required: [
          "plainLanguageSummary",
          "overallConfidence",
          "keyFindings",
          "risks",
          "rootCauseHypotheses",
          "forecastNarration",
        ],
      };

      const data = await generateStructuredJson({
        systemInstruction: `${BASE_SYSTEM_PROMPT}\n${styleInstruction}\n${langNote}`,
        schema,
        thinkingLevel: ThinkingLevel.MEDIUM,
        prompt: `Evaluate this aggregated environmental summary (Air Quality, Water, Energy, Anomalies, and 7-day statistical forecast numbers) and produce structured insights:
${JSON.stringify(summary)}`,
      });

      res.json(data);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // 3. Prioritized Action Plan
  app.post("/api/ai/action-plan", async (req: Request, res: Response) => {
    try {
      const { summary, language = "en" } = req.body ?? {};
      if (!summary || typeof summary !== "object") {
        res.status(400).json({ error: "Missing dataset summary payload." });
        return;
      }

      const langNote =
        language === "hi"
          ? "Write every single string field (titles, whyItMatters, steps, estimatedImpact) in natural Hindi (Devanagari script), keeping difficulty ('Easy'|'Medium'|'Hard'), cost ('Free'|'Low'|'Medium'|'High'), and category ('Individual'|'Household'|'Community') exact enum values in English."
          : "Write all text in clear English.";

      const schema = {
        type: Type.OBJECT,
        properties: {
          actions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                category: { type: Type.STRING, description: "Individual, Household, or Community" },
                domain: { type: Type.STRING, description: "Air, Water, or Energy" },
                whyItMatters: { type: Type.STRING },
                steps: { type: Type.ARRAY, items: { type: Type.STRING } },
                difficulty: { type: Type.STRING, description: "Easy, Medium, or Hard" },
                cost: { type: Type.STRING, description: "Free, Low, Medium, or High" },
                timeToImpact: { type: Type.STRING },
                estimatedImpact: { type: Type.STRING },
                points: { type: Type.INTEGER },
              },
              required: [
                "id",
                "title",
                "category",
                "domain",
                "whyItMatters",
                "steps",
                "difficulty",
                "cost",
                "timeToImpact",
                "estimatedImpact",
                "points",
              ],
            },
          },
        },
        required: ["actions"],
      };

      const data = await generateStructuredJson({
        systemInstruction: `${BASE_SYSTEM_PROMPT}\n${langNote}`,
        schema,
        prompt: `Generate 9 prioritized sustainability actions (3 Individual, 3 Household, 3 Community) tailored specifically to the anomalies and baseline figures in this summary:
${JSON.stringify(summary)}`,
      });

      res.json(data);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // 4. Structured Report Generator
  app.post("/api/ai/report", async (req: Request, res: Response) => {
    try {
      const {
        summary,
        period = "weekly",
        audience = "citizen",
        language = "en",
      } = req.body ?? {};
      if (!summary || typeof summary !== "object") {
        res.status(400).json({ error: "Missing dataset summary payload." });
        return;
      }

      const audiencePrompt =
        audience === "official"
          ? "Write for city engineers, municipal sustainability officers, and utility planners using concise technical terminology, quantitative baselines, and threshold references."
          : "Write for everyday residents and community members in warm, jargon-free, easy-to-follow language.";

      const langNote =
        language === "hi"
          ? "Write all report text in natural Hindi (Devanagari script)."
          : "Write all report text in English.";

      const schema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          periodLabel: { type: Type.STRING },
          executiveSummary: { type: Type.STRING },
          domainHighlights: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                domain: { type: Type.STRING },
                headlineMetric: { type: Type.STRING },
                narrative: { type: Type.STRING },
              },
              required: ["domain", "headlineMetric", "narrative"],
            },
          },
          anomalyDigest: { type: Type.STRING },
          riskAssessment: { type: Type.STRING },
          recommendations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          methodologyNote: { type: Type.STRING },
        },
        required: [
          "title",
          "periodLabel",
          "executiveSummary",
          "domainHighlights",
          "anomalyDigest",
          "riskAssessment",
          "recommendations",
          "methodologyNote",
        ],
      };

      const data = await generateStructuredJson({
        systemInstruction: `${BASE_SYSTEM_PROMPT}\n${audiencePrompt}\n${langNote}`,
        schema,
        thinkingLevel: ThinkingLevel.MEDIUM,
        prompt: `Create a ${period} environmental monitoring report for ${summary.locationName || "the selected community"} based strictly on this summary:
${JSON.stringify(summary)}`,
      });

      res.json(data);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // 5. Ask EcoSense Conversational Streaming Endpoint (SSE)
  app.post("/api/ai/chat", async (req: Request, res: Response) => {
    try {
      const { message, history = [], summary, language = "en" } = req.body ?? {};
      if (!message || typeof message !== "string") {
        res.status(400).json({ error: "Missing chat message." });
        return;
      }

      const ai = getAiClient();
      const langNote =
        language === "hi"
          ? "Reply in Hindi (Devanagari script), keeping numbers and units clear."
          : "Reply in English.";

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-8)
            .filter(
              (m: unknown): m is { role: "user" | "assistant"; text: string } =>
                Boolean(m && typeof m === "object" && "text" in m && typeof (m as { text: unknown }).text === "string")
            )
            .map((m) => `${m.role === "user" ? "User" : "EcoSense"}: ${m.text}`)
            .join("\n")
        : "";

      const fullPrompt = `Current Environmental Summary Context:
${JSON.stringify(summary ?? {})}

Recent Conversation:
${safeHistory || "(No prior messages)"}

User Question: ${message}`;

      let stream: AsyncIterable<{ text?: string }> | null = null;
      let streamErr: unknown = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          stream = await ai.models.generateContentStream({
            model: "gemini-4-hydrogen",
            contents: fullPrompt,
            config: {
              systemInstruction: `${BASE_SYSTEM_PROMPT}\n${langNote}\nKeep answers concise (3-6 sentences or short bullet points), directly reference the provided summary numbers when relevant, and include a brief reminder when giving health/outdoor-exercise advice that this is advisory only.`,
              thinkingConfig: {
                thinkingLevel: ThinkingLevel.LOW,
              },
            },
          });
          break;
        } catch (err) {
          streamErr = err;
          if (attempt < 2 && isTransientError(err)) {
            await sleep(500 * (attempt + 1));
            continue;
          }
          throw err;
        }
      }

      if (!stream) {
        throw streamErr instanceof Error ? streamErr : new Error("Failed to open AI stream.");
      }

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      for await (const chunk of stream) {
        if (chunk.text) {
          res.write(`data: ${JSON.stringify({ delta: chunk.text })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err) {
      const mapped = mapGeminiError(err);
      if (!res.headersSent) {
        res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
      } else {
        res.write(`data: ${JSON.stringify({ error: mapped.message })}\n\n`);
        res.end();
      }
    }
  });

  // Vite middleware in dev, static dist in production
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`EcoSense server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start EcoSense server:", err);
  process.exit(1);
});
