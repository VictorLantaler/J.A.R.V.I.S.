import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import dotenv from "dotenv";
import express from "express";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(ROOT, ".env") });

const PORT = Number.parseInt(process.env.JARVIS_PORT ?? "3000", 10);
const MAX_MESSAGE_LENGTH = 4000;
const MAX_CONTEXT_MESSAGES = 20;
const MAX_AUDIO_CACHE = 8;
const REQUEST_TIMEOUT_MS = 60_000;
const SYSTEM_INSTRUCTION =
  "Você é J.A.R.V.I.S., um assistente pessoal prestativo. Responda em português brasileiro, com clareza e concisão. Não afirme que executou ações fora das capacidades disponíveis.";

const conversation = [];
const audioCache = new Map();

export class ProviderError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = "ProviderError";
    this.status = status;
  }
}

function getSettings(env = process.env) {
  const provider = (env.AI_PROVIDER ?? "").trim();
  const isGemini = ["gemini", "google gemini"].includes(provider.toLowerCase());
  return {
    provider,
    aiConfigured: isGemini && Boolean(env.AI_API_KEY?.trim()),
    aiKey: env.AI_API_KEY?.trim() ?? "",
    model: env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen",
    fishKey: env.FISH_AUDIO_API_KEY?.trim() ?? "",
    voiceId: env.FISH_AUDIO_VOICE_ID?.trim() ?? "",
    fishModel: env.FISH_AUDIO_MODEL?.trim() || "s3-pro-free",
  };
}

function providerMessage(body, service, headers) {
  try {
    const data = JSON.parse(body);
    const message = data?.error?.message ?? data?.message;
    if (typeof message === "string" && message.trim()) {
      return Object.entries(headers).reduce((safeMessage, [name, value]) => {
        if (!["authorization", "x-goog-api-key"].includes(name.toLowerCase())) {
          return safeMessage;
        }
        if (typeof value !== "string") return safeMessage;
        const secret = value.startsWith("Bearer ") ? value.slice(7) : value;
        return secret
          ? safeMessage.replaceAll(secret, "[chave ocultada]")
          : safeMessage;
      }, message);
    }
  } catch {
    // Error bodies can be plain text or empty.
  }
  return `${service} retornou uma resposta de erro sem detalhes.`;
}

export async function postJsonWithRetry(
  url,
  payload,
  headers,
  service,
  {
    fetcher = fetch,
    sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  } = {},
) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetcher(url, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.ok) return response;
      const detail = providerMessage(await response.text(), service, headers);
      if (response.status !== 503 || attempt === 2) {
        throw new ProviderError(
          `${service} respondeu HTTP ${response.status}${response.status === 503 ? " após 3 tentativas" : ""}: ${detail}`,
          502,
        );
      }
      lastError = new ProviderError(`${service} está temporariamente sobrecarregado: ${detail}`);
    } catch (error) {
      if (error instanceof ProviderError) {
        if (!error.message.includes("temporariamente sobrecarregado") || attempt === 2) {
          throw error;
        }
        lastError = error;
      } else {
        if (error.name === "TimeoutError" || error.name === "AbortError") {
          throw new ProviderError(`${service} demorou demais para responder. Tente novamente.`);
        }
        throw new ProviderError(`Não foi possível conectar ao ${service}. Verifique a conexão.`);
      }
    }
    await sleep(1000 * (2 ** attempt));
  }
  throw lastError ?? new ProviderError(`${service} não respondeu.`);
}

async function askGemini(prompt, history, settings) {
  if (!settings.aiConfigured) {
    throw new ProviderError("Gemini não está configurado. Confira AI_PROVIDER e AI_API_KEY no .env.", 503);
  }

  const model = encodeURIComponent(settings.model);
  const response = await postJsonWithRetry(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [...history, { role: "user", parts: [{ text: prompt }] }],
    },
    {
      "Content-Type": "application/json",
      "x-goog-api-key": settings.aiKey,
    },
    "Gemini",
  );
  let data;
  try {
    data = await response.json();
  } catch {
    throw new ProviderError("Gemini retornou uma resposta inválida.");
  }
  const answer = data?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text)
    .filter((text) => typeof text === "string")
    .join("\n")
    .trim();
  if (!answer) {
    const reason = data?.promptFeedback?.blockReason;
    throw new ProviderError(
      reason ? `Gemini bloqueou a resposta: ${reason}.` : "Gemini retornou uma resposta sem texto.",
    );
  }
  return answer;
}

async function synthesizeSpeech(text, settings) {
  if (!settings.fishKey || !settings.voiceId) {
    throw new ProviderError("Fish Audio não está configurado. Confira as credenciais no .env.", 503);
  }
  const response = await postJsonWithRetry(
    "https://api.fish.audio/v1/tts",
    { text, reference_id: settings.voiceId, format: "mp3" },
    {
      Authorization: `Bearer ${settings.fishKey}`,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
      model: settings.fishModel,
    },
    "Fish Audio",
  );
  const audio = Buffer.from(await response.arrayBuffer());
  if (!audio.length) throw new ProviderError("Fish Audio retornou um áudio vazio.");

  const audioId = crypto.randomUUID();
  audioCache.set(audioId, audio);
  while (audioCache.size > MAX_AUDIO_CACHE) {
    audioCache.delete(audioCache.keys().next().value);
  }
  return `/api/audio/${audioId}`;
}

export function createApp({
  env = process.env,
  gemini = askGemini,
  speech = synthesizeSpeech,
  fetcher = fetch,
} = {}) {
  const app = express();
  const fastapiUrl = env.JARVIS_FASTAPI_URL?.trim();
  app.disable("x-powered-by");
  app.use((request, response, next) => {
    response.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "microphone=(self)",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; img-src 'self' data:; connect-src 'self' https://api.open-meteo.com; media-src 'self' blob:; font-src 'self' https://fonts.gstatic.com",
    });
    next();
  });
  app.use(express.json({ limit: "16kb", strict: true }));

  app.get("/api/status", async (_request, response, next) => {
    if (fastapiUrl) {
      try {
        const upstream = await fetcher(`${fastapiUrl}/api/status`, {
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        const body = await upstream.json();
        response.status(upstream.status).json(body);
        return;
      } catch (error) {
        // Continue with the existing local Node.js status as transition fallback.
      }
    }
    const settings = getSettings(env);
    response.json({
      ai: {
        provider: settings.provider || "Gemini",
        model: settings.model,
        configured: settings.aiConfigured,
      },
      voice: {
        provider: "Fish Audio",
        model: settings.fishModel,
        configured: Boolean(settings.fishKey && settings.voiceId),
      },
      connection: "server",
    });
  });

  app.get("/api/audio/:id", async (request, response, next) => {
    if (fastapiUrl) {
      try {
        const upstream = await fetcher(`${fastapiUrl}/api/audio/${request.params.id}`, {
          cache: "no-store",
        });
        if (!upstream.ok) {
          const body = await upstream.json().catch(() => ({}));
          response.status(upstream.status).json({
            error: body.detail?.message || body.detail || "Áudio não encontrado.",
          });
          return;
        }
        response.type(upstream.headers.get("content-type") || "audio/mpeg");
        response.send(Buffer.from(await upstream.arrayBuffer()));
        return;
      } catch (error) {
        // Continue with the existing Node.js audio cache.
      }
    }
    if (!/^[\da-f-]{36}$/i.test(request.params.id)) {
      response.status(404).json({ error: "Áudio não encontrado." });
      return;
    }
    const audio = audioCache.get(request.params.id);
    if (!audio) {
      response.status(404).json({ error: "Este áudio expirou; gere uma nova resposta." });
      return;
    }
    response.type("audio/mpeg").send(audio);
  });

  app.post("/api/reset", async (_request, response, next) => {
    if (fastapiUrl) {
      try {
        const upstream = await fetcher(`${fastapiUrl}/api/reset`, {
          method: "POST",
        });
        if (!upstream.ok) {
          response.status(upstream.status).json(await upstream.json());
          return;
        }
        await upstream.json();
        response.json({ cleared: true });
        return;
      } catch (error) {
        // Continue with the existing local Node.js reset.
      }
    }
    conversation.length = 0;
    audioCache.clear();
    response.json({ cleared: true });
  });

  app.post("/api/chat", async (request, response, next) => {
    try {
      const { message } = request.body ?? {};
      if (typeof message !== "string" || !message.trim()) {
        response.status(400).json({ error: "Digite uma mensagem antes de enviar." });
        return;
      }
      if (message.length > MAX_MESSAGE_LENGTH) {
        response.status(413).json({ error: "A mensagem deve ter até 4000 caracteres." });
        return;
      }
      if (fastapiUrl) {
        try {
          const upstream = await fetcher(`${fastapiUrl}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: message.trim() }),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          });
          const body = await upstream.json().catch(() => ({}));
          if (!upstream.ok) {
            const detail = body.detail?.message || body.detail || body.error || "Erro no FastAPI.";
            throw new ProviderError(detail, upstream.status === 503 ? 503 : 502);
          }
          const proxiedResponse = {
            answer: body.answer,
            state: body.state || "standby",
            audioUrl: body.audio_url ? body.audio_url : undefined,
            conversationId: body.conversation_id,
          };
          if (body.voice_error) proxiedResponse.voiceError = body.voice_error;
          response.json(proxiedResponse);
          return;
        } catch (error) {
          if (error instanceof ProviderError) throw error;
          // Continue with the existing Node.js implementation on network failure.
        }
      }
      const settings = getSettings(env);
      const prompt = message.trim();
      const generatedAnswer = await gemini(prompt, [...conversation], settings);
      if (typeof generatedAnswer !== "string" || !generatedAnswer.trim()) {
        throw new ProviderError("Gemini retornou uma resposta sem texto.");
      }
      const answer = generatedAnswer.trim();
      conversation.push(
        { role: "user", parts: [{ text: prompt }] },
        { role: "model", parts: [{ text: answer }] },
      );
      if (conversation.length > MAX_CONTEXT_MESSAGES) {
        conversation.splice(0, conversation.length - MAX_CONTEXT_MESSAGES);
      }

      const result = { answer, state: "standby" };
      try {
        result.audioUrl = await speech(answer, settings);
        result.state = "speaking";
      } catch (error) {
        result.voiceError = `Resposta recebida; não foi possível gerar voz: ${error.message}`;
      }
      response.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.use("/vendor/three", express.static(path.join(ROOT, "node_modules/three")));
  app.use(express.static(path.join(ROOT, "public"), { index: "index.html" }));
  app.use((error, _request, response, _next) => {
    if (response.headersSent) return;
    if (error instanceof SyntaxError && "body" in error) {
      response.status(400).json({ error: "O corpo da requisição não é um JSON válido." });
      return;
    }
    if (error?.type === "entity.too.large") {
      response.status(413).json({ error: "A mensagem excede o limite permitido." });
      return;
    }
    const status = Number.isInteger(error.status) ? error.status : 502;
    response.status(status).json({ error: error.message || "Erro inesperado no servidor." });
  });
  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    console.error("JARVIS_PORT deve ser um número entre 1 e 65535.");
    process.exitCode = 1;
  } else {
    const host = process.env.CODESPACES ? "0.0.0.0" : "127.0.0.1";
    createApp().listen(PORT, host, () => {
      const codespace = process.env.CODESPACE_NAME?.trim();
      const forwardingDomain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN?.trim();
      const url = codespace && forwardingDomain
        ? `https://${codespace}-${PORT}.${forwardingDomain}`
        : `http://localhost:${PORT}`;
      console.log(`J.A.R.V.I.S. pronto em ${url}`);
      console.log("O estado de IA reflete configuração local; conexões só são verificadas ao enviar uma mensagem.");
      if (!getSettings().aiConfigured) {
        console.warn("Gemini não configurado. Adicione AI_PROVIDER e AI_API_KEY ao .env.");
      }
    });
  }
}
