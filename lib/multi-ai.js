const PROVIDER_TIMEOUT_MS = 20_000;
const SYSTEM_INSTRUCTION =
  "Você é J.A.R.V.I.S., um assistente pessoal prestativo. Responda em português brasileiro, com clareza e concisão. Não afirme que executou ações fora das capacidades disponíveis.";

const PROVIDERS = {
  gemini: { label: "Gemini", mode: "gemini" },
  deepseek: { label: "DeepSeek", mode: "chat-completions" },
  ollama: { label: "Ollama", mode: "ollama" },
  openai: { label: "OpenAI", mode: "responses" },
};

function configurationError(message) {
  const error = new Error(message);
  error.status = 503;
  return error;
}

function extractMessage(historyMessage) {
  if (typeof historyMessage?.content === "string") return historyMessage.content;
  return Array.isArray(historyMessage?.parts)
    ? historyMessage.parts.map((part) => part.text).filter(Boolean).join("\n")
    : "";
}

function toChatMessages(prompt, history) {
  return [
    { role: "system", content: SYSTEM_INSTRUCTION },
    ...history.map((message) => ({
      role: message.role === "model" || message.role === "assistant" ? "assistant" : "user",
      content: extractMessage(message),
    })),
    { role: "user", content: prompt },
  ];
}

function getOllamaUrl(settings) {
  let baseUrl;
  try {
    baseUrl = new URL(settings.providers.ollama.url);
  } catch {
    throw new Error("OLLAMA_HOST inválido.");
  }
  if (
    !["localhost", "127.0.0.1", "[::1]", "::1"].includes(baseUrl.hostname)
    || !["http:", "https:"].includes(baseUrl.protocol)
  ) {
    throw new Error("Ollama deve usar um endereço local (localhost, 127.0.0.1 ou ::1).");
  }
  return baseUrl;
}

function redactCredential(message, apiKey) {
  return apiKey ? message.replaceAll(apiKey, "[chave ocultada]") : message;
}

function createRequestSignal(parentSignal, provider) {
  const controller = new AbortController();
  const timeoutMs = provider === "ollama" ? 60_000 : PROVIDER_TIMEOUT_MS;
  const timeout = setTimeout(() => {
    const error = new Error("Provider request timed out.");
    error.name = "TimeoutError";
    controller.abort(error);
  }, timeoutMs);
  const abortParent = () => controller.abort(parentSignal.reason);
  if (parentSignal?.aborted) {
    abortParent();
  } else {
    parentSignal?.addEventListener("abort", abortParent, { once: true });
  }
  return {
    signal: controller.signal,
    dispose() {
      clearTimeout(timeout);
      parentSignal?.removeEventListener("abort", abortParent);
    },
  };
}

async function requestProvider(provider, prompt, history, settings, fetcher, signal) {
  const config = settings.providers[provider];
  if (provider === "ollama" ? !config?.model : !config?.apiKey) {
    throw new Error(`${PROVIDERS[provider].label} não está configurado.`);
  }

  const headers = { "Content-Type": "application/json" };
  let url;
  let payload;
  if (provider === "ollama") {
    if (!config.model) {
      throw new Error("OLLAMA_MODEL não está configurado.");
    }
    const baseUrl = getOllamaUrl(settings);
    url = new URL("/api/chat", baseUrl).toString();
    payload = {
      model: config.model,
      messages: toChatMessages(prompt, history),
      stream: false,
    };
  } else if (PROVIDERS[provider].mode === "gemini") {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`;
    headers["x-goog-api-key"] = config.apiKey;
    payload = {
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [
        ...history.map((message) => ({
          role: message.role === "model" || message.role === "assistant" ? "model" : "user",
          parts: [{ text: extractMessage(message) }],
        })),
        { role: "user", parts: [{ text: prompt }] },
      ],
    };
  } else if (PROVIDERS[provider].mode === "responses") {
    url = config.url;
    headers.Authorization = `Bearer ${config.apiKey}`;
    payload = {
      model: config.model,
      instructions: SYSTEM_INSTRUCTION,
      input: [
        ...history.map((message) => ({
          role: message.role === "model" || message.role === "assistant" ? "assistant" : "user",
          content: extractMessage(message),
        })),
        { role: "user", content: prompt },
      ],
    };
  } else {
    url = config.url;
    headers.Authorization = `Bearer ${config.apiKey}`;
    payload = { model: config.model, messages: toChatMessages(prompt, history) };
  }

  const requestSignal = createRequestSignal(signal, provider);
  let response;
  let body;
  try {
    response = await fetcher(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: requestSignal.signal,
    });
    body = await response.json();
  } catch (error) {
    const reason = requestSignal.signal.reason;
    if (reason?.name === "TimeoutError" || error?.name === "TimeoutError") {
      throw new Error(`${PROVIDERS[provider].label} excedeu o tempo limite.`);
    }
    if (signal?.aborted) throw error;
    if (response) {
      throw new Error(`${PROVIDERS[provider].label} retornou uma resposta inválida.`);
    }
    throw new Error(`Não foi possível conectar ao ${PROVIDERS[provider].label}.`);
  } finally {
    requestSignal.dispose();
  }

  if (!response.ok) {
    const detail = body?.error?.message ?? body?.message;
    const safeDetail = typeof detail === "string"
      ? redactCredential(detail, config.apiKey)
      : "sem detalhes";
    throw new Error(`${PROVIDERS[provider].label} respondeu HTTP ${response.status}: ${safeDetail}`);
  }

  const answer = provider === "gemini"
    ? body?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text)
      .filter((text) => typeof text === "string")
      .join("\n")
    : provider === "ollama"
      ? body?.message?.content
      : provider === "openai"
      ? body?.output_text ?? body?.output
        ?.flatMap((item) => item.content ?? [])
        .filter((content) => content.type === "output_text")
        .map((content) => content.text)
        .join("\n")
      : body?.choices?.[0]?.message?.content;
  if (typeof answer !== "string" || !answer.trim()) {
    throw new Error(`${PROVIDERS[provider].label} retornou uma resposta sem texto.`);
  }
  return answer.trim();
}

function availableProviders(settings) {
  return Object.keys(PROVIDERS).filter((provider) =>
    provider === "ollama"
      ? Boolean(settings.providers[provider]?.model)
      : Boolean(settings.providers[provider]?.apiKey)
  );
}

function summarizeFailures(errors) {
  return errors.map((error) => error?.message ?? "erro desconhecido").join(" ");
}

export async function answerWithMultiAi({
  message,
  history = [],
  mode,
  settings,
  fetcher = fetch,
  gemini,
}) {
  if (mode === "turbo") {
    const providers = availableProviders(settings);
    if (!providers.length) {
      throw configurationError("Nenhum provedor de IA utilizável está configurado. Verifique as chaves Gemini, DeepSeek e OpenAI.");
    }

    const controller = new AbortController();
    try {
      const winner = await Promise.any(providers.map(async (provider) => ({
        provider,
        answer: provider === "gemini" && gemini
          ? await gemini(message, history, settings)
          : await requestProvider(provider, message, history, settings, fetcher, controller.signal),
      })));
      controller.abort();
      if (typeof winner.answer !== "string" || !winner.answer.trim()) {
        throw new Error(`${PROVIDERS[winner.provider].label} retornou uma resposta sem texto.`);
      }
      return {
        answer: winner.answer.trim(),
        mode,
        providers: [winner.provider],
      };
    } catch (error) {
      controller.abort();
      const errors = error instanceof AggregateError ? error.errors : [error];
      throw new Error(`Todos os modelos configurados falharam. ${summarizeFailures(errors)}`);
    }
  }

  if (mode !== "full-intelligence") {
    throw new Error("Modo inválido. Use turbo ou full-intelligence.");
  }
  if (!settings.providers.openai.apiKey) {
    throw configurationError("FULL INTELLIGENCE requer OPENAI_API_KEY para sintetizar as respostas.");
  }

  const peers = ["gemini", "deepseek"].filter((provider) =>
    settings.providers[provider].apiKey
  );
  if (settings.providers.ollama.model) peers.push("ollama");
  if (!peers.length) {
    throw configurationError("FULL INTELLIGENCE requer Gemini, DeepSeek ou Ollama além da OpenAI.");
  }

  const results = await Promise.allSettled(peers.map(async (provider) => ({
    provider,
    answer: provider === "gemini" && gemini
      ? await gemini(message, history, settings)
      : await requestProvider(provider, message, history, settings, fetcher),
  })));
  const fulfilled = results
    .filter((result) => result.status === "fulfilled" && result.value.answer?.trim())
    .map((result) => result.value);
  if (!fulfilled.length) {
    const failures = results
      .filter((result) => result.status === "rejected")
      .map((result) => result.reason);
    throw new Error(`Nenhum modelo respondeu para a síntese. ${summarizeFailures(failures)}`);
  }

  const sources = fulfilled.map(({ provider, answer }) =>
    `${PROVIDERS[provider].label}:\n${answer}`
  ).join("\n\n");
  const synthesisPrompt = [
    "Sintetize as respostas dos modelos abaixo em uma resposta única, precisa e concisa.",
    "Resolva divergências com cuidado e indique incertezas; não invente fatos.",
    `Pergunta do utilizador:\n${message}`,
    `Respostas dos modelos:\n${sources}`,
  ].join("\n\n");
  const answer = await requestProvider(
    "openai",
    synthesisPrompt,
    [],
    settings,
    fetcher,
  );
  return {
    answer,
    mode,
    providers: [...fulfilled.map(({ provider }) => provider), "openai"],
  };
}

export async function runProviderDiagnostics({ settings, fetcher = fetch, gemini } = {}) {
  const checks = [
    ["gemini", Boolean(settings.providers.gemini.apiKey)],
    ["deepseek", Boolean(settings.providers.deepseek.apiKey)],
    ["ollama", Boolean(settings.providers.ollama.model)],
    ["openai", Boolean(settings.providers.openai.apiKey)],
  ];
  const results = await Promise.all(checks.map(async ([provider, configured]) => {
    const label = provider.toUpperCase();
    if (!configured) {
      const message = provider === "ollama"
        ? "OLLAMA_MODEL não configurado."
        : "Chave não configurada.";
      return { provider: label, connected: false, message };
    }

    try {
      const testPrompt = "Responda somente OK.";
      if (provider === "gemini" && gemini) {
        await gemini(testPrompt, [], settings);
      } else {
        await requestProvider(provider, testPrompt, [], settings, fetcher);
      }
      return { provider: label, connected: true, message: null };
    } catch (error) {
      const message = provider === "ollama"
        ? error.message
        : "Falha no teste de conexão/autenticação.";
      return { provider: label, connected: false, message };
    }
  }));
  return {
    providers: results,
    engineReady: results.every((result) => result.connected),
  };
}
