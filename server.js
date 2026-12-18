import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import dotenv from "dotenv";
import express from "express";
import { answerWithMultiAi } from "./lib/multi-ai.js";
import {
  formatReminderDate,
  interpretLocalCommand,
  ReminderStore,
} from "./lib/reminders.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(ROOT, ".env") });

const PORT = Number.parseInt(process.env.JARVIS_PORT ?? "3000", 10);
const MAX_MESSAGE_LENGTH = 4000;
const MAX_CONTEXT_MESSAGES = 20;
const MAX_AUDIO_CACHE = 8;
const REQUEST_TIMEOUT_MS = 60_000;
const SYSTEM_INSTRUCTION =
  "Você é J.A.R.V.I.S., um assistente pessoal prestativo. Responda em português brasileiro, com clareza e concisão. Não afirme que executou ações fora das capacidades disponíveis.";

const audioCache = new Map();

export class ProviderError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = "ProviderError";
    this.status = status;
  }
}

export function getSettings(env = process.env) {
  const configuredProvider = (env.AI_PROVIDER ?? "").trim();
  const isGemini = ["gemini", "google gemini"].includes(configuredProvider.toLowerCase());
  const geminiKey = env.GEMINI_API_KEY?.trim()
    || (isGemini ? env.AI_API_KEY?.trim() : "")
    || "";
  const deepseekKey = env.DEEPSEEK_API_KEY?.trim() ?? "";
  const ollamaModel = env.OLLAMA_MODEL?.trim() ?? "";
  const ollamaUrl = env.OLLAMA_HOST?.trim() || "http://127.0.0.1:11434";
  const openaiKey = env.OPENAI_API_KEY?.trim() ?? "";
  const configuredModels = [
    geminiKey ? ["Gemini", env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen"] : null,
    deepseekKey ? ["DeepSeek", env.DEEPSEEK_MODEL?.trim() || "deepseek-flash"] : null,
    ollamaModel ? ["Ollama", ollamaModel] : null,
    openaiKey ? ["OpenAI", env.OPENAI_MODEL?.trim() || "gpt-6-luna"] : null,
  ].filter(Boolean);
  const anySupportedProvider = configuredModels.length > 0;
  const provider = configuredProvider
    || (configuredModels.length === 1 ? configuredModels[0][0] : "Multi-IA");
  const model = configuredModels.length === 1
    ? configuredModels[0][1]
    : configuredModels.length > 1
      ? "múltiplos modelos"
      : env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
  return {
    provider,
    aiConfigured: anySupportedProvider,
    aiKey: geminiKey,
    model,
    providers: {
      gemini: { apiKey: geminiKey, model: env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen" },
      deepseek: {
        apiKey: deepseekKey,
        model: env.DEEPSEEK_MODEL?.trim() || "deepseek-flash",
        url: "https://api.deepseek.com/chat/completions",
      },
      ollama: { model: ollamaModel, url: ollamaUrl },
      openai: {
        apiKey: openaiKey,
        model: env.OPENAI_MODEL?.trim() || "gpt-6-luna",
        url: "https://api.openai.com/v1/responses",
      },
    },
    fishKey: env.FISH_AUDIO_API_KEY?.trim() ?? "",
    voiceId: env.FISH_AUDIO_VOICE_ID?.trim() ?? "",
    fishModel: env.FISH_AUDIO_MODEL?.trim() || "s3-pro-free",
    fridayFishKey: env.FRIDAY_FISH_AUDIO_API_KEY?.trim() ?? "",
    fridayVoiceId: env.FRIDAY_FISH_AUDIO_VOICE_ID?.trim() ?? "",
    fridayFishModel: env.FRIDAY_FISH_AUDIO_MODEL?.trim() || "s3-pro-free",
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
    throw new ProviderError("Gemini não está configurado. Confira GEMINI_API_KEY no .env.", 503);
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

async function synthesizeSpeech(
  text,
  settings,
  audioRoute = "/api/audio",
  fetcher = fetch,
) {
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
    { fetcher },
  );
  const audio = Buffer.from(await response.arrayBuffer());
  if (!audio.length) throw new ProviderError("Fish Audio retornou um áudio vazio.");

  const audioId = crypto.randomUUID();
  audioCache.set(audioId, audio);
  while (audioCache.size > MAX_AUDIO_CACHE) {
    audioCache.delete(audioCache.keys().next().value);
  }
  return `${audioRoute}/${audioId}`;
}

export function createApp({
  env = process.env,
  gemini = askGemini,
  speech,
  fridaySpeech,
  fetcher = fetch,
  reminderStorePath = path.join(ROOT, "data", "reminders.json"),
  clock = () => new Date(),
} = {}) {
  const app = express();
  const fastapiUrl = env.JARVIS_FASTAPI_URL?.trim();
  const synthesizeJarvis = speech
    ?? ((text, settings) => synthesizeSpeech(text, settings, "/api/audio", fetcher));
  const reminderStore = new ReminderStore(reminderStorePath);
  const pendingReminders = new Map();
  const pendingReminderTtlMs = 10 * 60 * 1000;
  const conversations = new Map();
  const defaultConversation = {
    id: "default",
    title: "Conversa atual",
    createdAt: clock().toISOString(),
    updatedAt: clock().toISOString(),
    history: [],
    messages: [],
  };
  conversations.set(defaultConversation.id, defaultConversation);
  let previousCpuTimes = null;

  function createConversation() {
    const now = clock().toISOString();
    const conversation = {
      id: crypto.randomUUID(),
      title: "Nova conversa",
      createdAt: now,
      updatedAt: now,
      history: [],
      messages: [],
    };
    conversations.set(conversation.id, conversation);
    return conversation;
  }

  function recordConversationTurn(conversation, prompt, answer, { addToContext = false } = {}) {
    const now = clock().toISOString();
    conversation.messages.push(
      { role: "user", content: prompt, createdAt: now },
      { role: "assistant", content: answer, createdAt: now },
    );
    if (addToContext) {
      conversation.history.push(
        { role: "user", parts: [{ text: prompt }] },
        { role: "model", parts: [{ text: answer }] },
      );
      if (conversation.history.length > MAX_CONTEXT_MESSAGES) {
        conversation.history.splice(0, conversation.history.length - MAX_CONTEXT_MESSAGES);
      }
    }
    if (conversation.title === "Nova conversa" || conversation.title === "Conversa atual") {
      conversation.title = prompt.length > 56 ? `${prompt.slice(0, 53).trimEnd()}…` : prompt;
    }
    conversation.updatedAt = now;
  }

  function describeConversation(conversation) {
    return {
      id: conversation.id,
      title: conversation.title,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
      preview: conversation.messages.at(-1)?.content ?? "",
      messageCount: conversation.messages.length,
    };
  }

  const readCpuUsage = () => {
    const currentCpuTimes = os.cpus().map(({ times }) => times);
    if (!previousCpuTimes || previousCpuTimes.length !== currentCpuTimes.length) {
      previousCpuTimes = currentCpuTimes;
      return null;
    }

    let totalDelta = 0;
    let idleDelta = 0;
    currentCpuTimes.forEach((times, index) => {
      const previous = previousCpuTimes[index];
      totalDelta += Object.keys(times).reduce((total, key) => total + times[key] - previous[key], 0);
      idleDelta += times.idle - previous.idle;
    });
    previousCpuTimes = currentCpuTimes;
    return totalDelta > 0
      ? Math.round(((totalDelta - idleDelta) / totalDelta) * 1000) / 10
      : null;
  };
  app.disable("x-powered-by");
  app.use((request, response, next) => {
    response.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "microphone=(self)",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self' 'sha256-9SMvWTcZgwNZHmRAmFtTb/lia2rn328UzcbSL1NRmso=' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' https://fonts.googleapis.com; img-src 'self' data: blob:; connect-src 'self' blob: https://api.open-meteo.com; media-src 'self' blob:; font-src 'self' https://fonts.gstatic.com",
    });
    next();
  });
  app.use(express.json({ limit: "16kb", strict: true }));

  app.get("/api/conversations", (_request, response) => {
    const items = [...conversations.values()]
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .map(describeConversation);
    response.json({ conversations: items });
  });

  app.post("/api/conversations", (_request, response) => {
    response.status(201).json({ conversation: describeConversation(createConversation()) });
  });

  app.get("/api/conversations/:id", (request, response) => {
    const conversation = conversations.get(request.params.id);
    if (!conversation) {
      response.status(404).json({ error: "Conversa não encontrada." });
      return;
    }
    response.json({
      conversation: {
        ...describeConversation(conversation),
        messages: conversation.messages,
      },
    });
  });

  app.post("/api/conversations/:id/reset", (request, response) => {
    const conversation = conversations.get(request.params.id);
    if (!conversation) {
      response.status(404).json({ error: "Conversa não encontrada." });
      return;
    }
    conversation.history.length = 0;
    conversation.messages.length = 0;
    conversation.title = conversation.id === "default" ? "Conversa atual" : "Nova conversa";
    conversation.updatedAt = clock().toISOString();
    response.json({ cleared: true });
  });

  app.get("/api/reminders", (_request, response, next) => {
    try {
      const reminders = reminderStore.list()
        .filter((reminder) => reminder.notifiedAt === null)
        .sort((left, right) => Date.parse(left.dueAt) - Date.parse(right.dueAt));
      response.json({ reminders });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/reminders/:token/confirm", (request, response, next) => {
    try {
      const confirmation = pendingReminders.get(request.params.token);
      pendingReminders.delete(request.params.token);
      if (!confirmation || confirmation.expiresAt <= clock().getTime()) {
        response.status(410).json({ error: "A confirmação expirou. Envie o pedido novamente." });
        return;
      }
      if (confirmation.action === "remove") {
        const reminder = reminderStore.remove(confirmation.reminder.id);
        if (!reminder) {
          response.status(404).json({ error: "O lembrete já não existe." });
          return;
        }
        response.json({ reminder, removed: true });
        return;
      }
      const reminder = reminderStore.create(confirmation.reminder, clock());
      response.status(201).json({ reminder, removed: false });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/reminders/:token/cancel", (request, response) => {
    if (!pendingReminders.delete(request.params.token)) {
      response.status(404).json({ error: "Confirmação não encontrada ou já cancelada." });
      return;
    }
    response.json({ cancelled: true });
  });

  app.post("/api/reminders/:id/notify", (request, response, next) => {
    try {
      const reminders = reminderStore.list();
      const existing = reminders.find((reminder) => reminder.id === request.params.id);
      if (!existing) {
        response.status(404).json({ error: "Lembrete não encontrado." });
        return;
      }
      if (existing.notifiedAt) {
        response.json({ reminder: existing, alreadyNotified: true });
        return;
      }
      const reminder = reminderStore.markNotified(request.params.id, clock());
      if (!reminder) {
        response.status(409).json({ error: "O lembrete ainda não venceu." });
        return;
      }
      response.json({ reminder });
    } catch (error) {
      next(error);
    }
  });

  app.use("/api/automation", async (request, response) => {
    if (!fastapiUrl) {
      response.status(503).json({
        error: "O serviço Python de automação não está ligado. Configure JARVIS_FASTAPI_URL ou inicie npm run start:fastapi.",
      });
      return;
    }
    try {
      const upstream = await fetcher(`${fastapiUrl}${request.originalUrl}`, {
        method: request.method,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        ...(request.method === "GET" ? {} : { body: JSON.stringify(request.body ?? {}) }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      response
        .status(upstream.status)
        .type(upstream.headers.get("content-type") || "application/json")
        .send(await upstream.text());
    } catch (error) {
      const code = error?.cause?.code || error?.code;
      const reason = error?.name === "TimeoutError"
        ? "O serviço Python de automação excedeu o tempo limite."
        : code
          ? `Não foi possível contactar o serviço Python de automação (${code}).`
          : "Não foi possível contactar o serviço Python de automação.";
      response.status(503).json({
        error: `${reason} Verifique JARVIS_FASTAPI_URL e o estado do FastAPI.`,
      });
    }
  });

  app.get("/api/system/metrics", (_request, response) => {
    const memoryTotalBytes = os.totalmem();
    const memoryFreeBytes = os.freemem();
    response.json({
      cpuPercent: readCpuUsage(),
      memoryUsedBytes: Math.max(0, memoryTotalBytes - memoryFreeBytes),
      memoryTotalBytes,
      network: "online",
    });
  });

  app.get("/api/status", async (_request, response, next) => {
    if (fastapiUrl) {
      try {
        const upstream = await fetcher(`${fastapiUrl}/api/status`, {
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        const body = await upstream.json();
        const settings = getSettings(env);
        const ai = body.ai ?? {};
        response.status(upstream.status).json({
          ...body,
          ai: {
            ...ai,
            provider: settings.aiConfigured ? settings.provider : ai.provider,
            model: settings.aiConfigured ? settings.model : ai.model,
            configured: settings.aiConfigured || Boolean(ai.configured),
            ...(settings.aiConfigured
              ? {
                  providers: {
                    gemini: Boolean(settings.providers.gemini.apiKey),
                    deepseek: Boolean(settings.providers.deepseek.apiKey),
                    ollama: Boolean(settings.providers.ollama.model),
                    openai: Boolean(settings.providers.openai.apiKey),
                  },
                }
              : {}),
          },
          voice: {
            provider: "Fish Audio",
            model: settings.fishModel,
            configured: Boolean(settings.fishKey && settings.voiceId),
          },
        });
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
        providers: {
          gemini: Boolean(settings.providers.gemini.apiKey),
          deepseek: Boolean(settings.providers.deepseek.apiKey),
          ollama: Boolean(settings.providers.ollama.model),
          openai: Boolean(settings.providers.openai.apiKey),
        },
      },
      voice: {
        provider: "Fish Audio",
        model: settings.fishModel,
        configured: Boolean(settings.fishKey && settings.voiceId),
      },
      connection: "server",
    });
  });

  app.post("/api/jarvis/voice", async (request, response, next) => {
    try {
      const { text } = request.body ?? {};
      if (typeof text !== "string" || !text.trim()) {
        response.status(400).json({ error: "A resposta do J.A.R.V.I.S. está vazia." });
        return;
      }
      if (text.length > MAX_MESSAGE_LENGTH) {
        response.status(413).json({ error: "A resposta de voz deve ter até 4000 caracteres." });
        return;
      }
      const settings = getSettings(env);
      if (!settings.fishKey || !settings.voiceId) {
        response.status(503).json({
          configured: false,
          error: "Fish Audio do J.A.R.V.I.S. não está configurado.",
        });
        return;
      }
      const audioUrl = await synthesizeJarvis(text.trim(), settings);
      response.json({ audioUrl });
    } catch (error) {
      next(error);
    }
  });

  app.route("/api/friday/voice")
    .get((_request, response) => {
      const settings = getSettings(env);
      response.json({
        configured: Boolean(settings.fridayFishKey && settings.fridayVoiceId),
      });
    })
    .post(async (request, response, next) => {
      try {
        const { text } = request.body ?? {};
        if (typeof text !== "string" || !text.trim()) {
          response.status(400).json({ error: "A resposta da F.R.I.D.A.Y. está vazia." });
          return;
        }
        if (text.length > MAX_MESSAGE_LENGTH) {
          response.status(413).json({ error: "A resposta de voz deve ter até 4000 caracteres." });
          return;
        }
        const settings = getSettings(env);
        if (!settings.fridayFishKey || !settings.fridayVoiceId) {
          response.status(503).json({
            error: "Fish Audio da F.R.I.D.A.Y. não está configurado.",
          });
          return;
        }
        const synthesizeFriday = fridaySpeech
          ?? ((speechText, speechSettings) => synthesizeSpeech(
            speechText,
            speechSettings,
            "/api/friday/audio",
            fetcher,
          ));
        const audioUrl = await synthesizeFriday(text.trim(), {
          fishKey: settings.fridayFishKey,
          voiceId: settings.fridayVoiceId,
          fishModel: settings.fridayFishModel,
        });
        response.json({ audioUrl });
      } catch (error) {
        next(error);
      }
    });

  app.get("/api/friday/audio/:id", (request, response) => {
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

  app.get("/api/audio/:id", async (request, response, next) => {
    if (fastapiUrl) {
      try {
        const upstream = await fetcher(`${fastapiUrl}/api/audio/${request.params.id}`, {
          cache: "no-store",
        });
        if (!upstream.ok) {
          if (upstream.status !== 404) {
            const body = await upstream.json().catch(() => ({}));
            response.status(upstream.status).json({
              error: body.detail?.message || body.detail || "Não foi possível obter o áudio.",
            });
            return;
          }
        } else {
          response.type(upstream.headers.get("content-type") || "audio/mpeg");
          response.send(Buffer.from(await upstream.arrayBuffer()));
          return;
        }
      } catch {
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
    defaultConversation.history.length = 0;
    defaultConversation.messages.length = 0;
    defaultConversation.title = "Conversa atual";
    defaultConversation.updatedAt = clock().toISOString();
    audioCache.clear();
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
    response.json({ cleared: true });
  });

  app.post("/api/chat", async (request, response, next) => {
    try {
      const { message, mode: requestedMode, conversationId } = request.body ?? {};
      if (typeof message !== "string" || !message.trim()) {
        response.status(400).json({ error: "Digite uma mensagem antes de enviar." });
        return;
      }
      if (message.length > MAX_MESSAGE_LENGTH) {
        response.status(413).json({ error: "A mensagem deve ter até 4000 caracteres." });
        return;
      }
      const mode = requestedMode ?? "turbo";
      if (!["turbo", "full-intelligence"].includes(mode)) {
        response.status(400).json({ error: "Modo inválido. Use turbo ou full-intelligence." });
        return;
      }
      if (conversationId !== undefined && typeof conversationId !== "string") {
        response.status(400).json({ error: "O identificador da conversa é inválido." });
        return;
      }
      const conversation = conversations.get(conversationId || defaultConversation.id);
      if (!conversation) {
        response.status(404).json({ error: "Conversa não encontrada." });
        return;
      }
      const prompt = message.trim();
      const localCommand = interpretLocalCommand(prompt, clock());
      if (localCommand) {
        if (localCommand.type === "list") {
          const reminders = reminderStore.list()
            .filter((reminder) => reminder.notifiedAt === null)
            .sort((left, right) => Date.parse(left.dueAt) - Date.parse(right.dueAt));
          const answer = reminders.length
            ? `Lembretes pendentes:\n${reminders.map((reminder, index) => (
              `${index + 1}. ${reminder.text} — ${formatReminderDate(reminder.dueAt)}`
            )).join("\n")}`
            : "Não tens lembretes pendentes.";
          recordConversationTurn(conversation, prompt, answer);
          response.json({
            answer,
            local: true,
            state: "standby",
            ...(conversationId ? { conversationId: conversation.id } : {}),
          });
          return;
        }
        if (localCommand.type === "remove") {
          const reminders = reminderStore.list()
            .filter((reminder) => reminder.notifiedAt === null)
            .sort((left, right) => Date.parse(left.dueAt) - Date.parse(right.dueAt));
          const reminder = reminders[localCommand.index - 1];
          if (!reminder) {
            const answer = `Não há um lembrete pendente com o número ${localCommand.index}. Diz “lista lembretes” para consultar os números.`;
            recordConversationTurn(conversation, prompt, answer);
            response.json({
              answer,
              local: true,
              state: "standby",
              ...(conversationId ? { conversationId: conversation.id } : {}),
            });
            return;
          }
          const now = clock();
          for (const [token, pending] of pendingReminders) {
            if (pending.expiresAt <= now.getTime()) pendingReminders.delete(token);
          }
          const token = crypto.randomUUID();
          pendingReminders.set(token, {
            action: "remove",
            reminder: { id: reminder.id, text: reminder.text, dueAt: reminder.dueAt },
            expiresAt: now.getTime() + pendingReminderTtlMs,
          });
          const answer = `Queres remover o lembrete “${reminder.text}” de ${formatReminderDate(reminder.dueAt)}?`;
          recordConversationTurn(conversation, prompt, answer);
          response.json({
            answer,
            local: true,
            state: "standby",
            ...(conversationId ? { conversationId: conversation.id } : {}),
            pendingConfirmation: {
              action: "remove",
              token,
              ...reminder,
              displayDate: formatReminderDate(reminder.dueAt),
            },
          });
          return;
        }
        if (localCommand.type === "confirmation") {
          const now = clock();
          for (const [token, pending] of pendingReminders) {
            if (pending.expiresAt <= now.getTime()) pendingReminders.delete(token);
          }
          const token = crypto.randomUUID();
          pendingReminders.set(token, {
            action: "create",
            reminder: localCommand.reminder,
            expiresAt: now.getTime() + pendingReminderTtlMs,
          });
          const answer = `Queres criar localmente “${localCommand.reminder.text}” para ${formatReminderDate(localCommand.reminder.dueAt)}?`;
          recordConversationTurn(conversation, prompt, answer);
          response.json({
            answer,
            local: true,
            state: "standby",
            ...(conversationId ? { conversationId: conversation.id } : {}),
            pendingConfirmation: {
              action: "create",
              token,
              ...localCommand.reminder,
              displayDate: formatReminderDate(localCommand.reminder.dueAt),
            },
          });
          return;
        }
        recordConversationTurn(conversation, prompt, localCommand.answer);
        response.json({
          answer: localCommand.answer,
          local: true,
          state: "standby",
          ...(conversationId ? { conversationId: conversation.id } : {}),
        });
        return;
      }
      if (fastapiUrl && requestedMode === undefined) {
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
      const generated = await answerWithMultiAi({
        message: prompt,
        history: [...conversation.history],
        mode,
        settings,
        fetcher,
        gemini,
      });
      const answer = generated.answer;
      recordConversationTurn(conversation, prompt, answer, { addToContext: true });

      const result = {
        answer,
        state: "standby",
        ...(conversationId ? { conversationId: conversation.id } : {}),
      };
      try {
        result.audioUrl = await synthesizeJarvis(answer, settings);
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
  app.use("/vendor/gsap", express.static(path.join(ROOT, "node_modules/gsap")));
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
        console.warn("Nenhum provedor de IA utilizável configurado. Adicione Gemini, DeepSeek ou OpenAI ao .env.");
      }
    });
  }
}
