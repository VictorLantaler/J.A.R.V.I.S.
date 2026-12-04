import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";

import { createApp, postJsonWithRetry } from "../server.js";

const TEST_ENV = {
  AI_PROVIDER: "Gemini",
  AI_API_KEY: "test-private-gemini-key",
  GEMINI_MODEL: "test-model",
  FISH_AUDIO_API_KEY: "test-private-fish-key",
  FISH_AUDIO_VOICE_ID: "test-voice-id",
};

async function withServer(options, callback) {
  const server = createApp(options).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  try {
    await callback(`http://127.0.0.1:${address.port}`);
  } finally {
    server.closeAllConnections();
    server.close();
    await once(server, "close");
  }
}

async function resetConversation(baseUrl) {
  await fetch(`${baseUrl}/api/reset`, { method: "POST" });
}

test("serves the HUD assets and truthful status without secrets", async () => {
  await withServer({ env: TEST_ENV }, async (baseUrl) => {
    const [
      pageResponse,
      styleResponse,
      appResponse,
      coreResponse,
      threeResponse,
      statusResponse,
    ] = await Promise.all([
      fetch(baseUrl),
      fetch(`${baseUrl}/css/interface.css`),
      fetch(`${baseUrl}/js/app.js`),
      fetch(`${baseUrl}/js/core.js`),
      fetch(`${baseUrl}/vendor/three/build/three.module.js`),
      fetch(`${baseUrl}/api/status`),
    ]);
    assert.equal(pageResponse.status, 200);
    const page = await pageResponse.text();
    assert.match(page, /NÚCLEO DE INTELIGÊNCIA/);
    assert.match(page, /VISUALIZAÇÃO SIMULADA/);
    assert.match(page, /reactor-mark brand-symbol/);
    assert.match(page, /voice-stop-button/);
    assert.doesNotMatch(page, /voice-toggle|FALAR RESPOSTAS/);
    assert.doesNotMatch(page, /98\.7|36\.8°C/);
    assert.equal(styleResponse.status, 200);
    assert.match(styleResponse.headers.get("content-type"), /text\/css/);
    const styles = await styleResponse.text();
    const fullscreenStyles = styles.split("/* Full-viewport command-center composition */")[1];
    assert.ok(fullscreenStyles, "full-viewport layout rules should be served");
    assert.match(fullscreenStyles, /\.dashboard\s*\{[^}]*width: 100%;[^}]*max-width: none;/s);
    assert.match(fullscreenStyles, /\.core-wrap\s*\{[^}]*flex: 1 1 0;/s);
    assert.match(fullscreenStyles, /@media \(min-width: 1700px\)/);
    assert.match(fullscreenStyles, /@media \(max-width: 1000px\)/);
    assert.match(fullscreenStyles, /@media \(max-width: 560px\)/);
    assert.match(fullscreenStyles, /\.left-column\s*\{/);
    assert.match(fullscreenStyles, /\.right-column\s*\{/);
    assert.equal(appResponse.status, 200);
    assert.equal(coreResponse.status, 200);
    assert.match(appResponse.headers.get("content-type"), /javascript/);
    assert.match(coreResponse.headers.get("content-type"), /javascript/);
    assert.equal(threeResponse.status, 200);
    assert.match(threeResponse.headers.get("content-type"), /javascript/);
    assert.equal(statusResponse.status, 200);
    assert.equal(statusResponse.headers.get("cache-control"), "no-store");
    const status = await statusResponse.json();
    assert.equal(status.ai.configured, true);
    assert.equal(status.ai.model, "test-model");
    assert.equal(status.voice.configured, true);
    assert.equal(JSON.stringify(status).includes("test-private"), false);
  });
});

test("chat sends context only in memory and reset clears it", async () => {
  const requests = [];
  const gemini = async (message, history, settings) => {
    requests.push({ message, history, settings });
    return `Resposta a ${message}`;
  };
  await withServer({
    env: TEST_ENV,
    gemini,
    speech: async () => "/api/audio/context-test",
  }, async (baseUrl) => {
    await resetConversation(baseUrl);
    const first = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Olá" }),
    });
    assert.deepEqual(await first.json(), {
      answer: "Resposta a Olá",
      state: "speaking",
      audioUrl: "/api/audio/context-test",
    });
    assert.equal(requests[0].history.length, 0);
    assert.equal(requests[0].settings.aiKey, TEST_ENV.AI_API_KEY);

    await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Como vai?" }),
    });
    assert.equal(requests[1].history.length, 2);

    const reset = await fetch(`${baseUrl}/api/reset`, { method: "POST" });
    assert.deepEqual(await reset.json(), { cleared: true });
    await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Nova conversa" }),
    });
    assert.equal(requests[2].history.length, 0);
  });
});

test("Fish Audio synthesis runs automatically while its API key stays server-side", async () => {
  const speechCalls = [];
  await withServer(
    {
      env: TEST_ENV,
      gemini: async () => "Olá, estou ouvindo.",
      speech: async (text, settings) => {
        speechCalls.push({ text, apiKey: settings.fishKey });
        return "/api/audio/test-audio-id";
      },
    },
    async (baseUrl) => {
      await resetConversation(baseUrl);
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Fale comigo" }),
      });
      assert.deepEqual(await response.json(), {
        answer: "Olá, estou ouvindo.",
        state: "speaking",
        audioUrl: "/api/audio/test-audio-id",
      });
      assert.equal(speechCalls[0].text, "Olá, estou ouvindo.");
      assert.equal(speechCalls[0].apiKey, TEST_ENV.FISH_AUDIO_API_KEY);
      assert.equal(response.headers.get("content-security-policy")?.includes("unsafe-inline"), false);
    },
  );
});

test("Fish Audio failure keeps the real text reply and exposes the synthesis error", async () => {
  await withServer(
    {
      env: { AI_PROVIDER: "Gemini", AI_API_KEY: "test-key" },
      gemini: async () => "Resposta disponível.",
      speech: async () => {
        throw new Error("Fish Audio não está configurado.");
      },
    },
    async (baseUrl) => {
      await resetConversation(baseUrl);
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Responda" }),
      });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        answer: "Resposta disponível.",
        state: "standby",
        voiceError: "Resposta recebida; não foi possível gerar voz: Fish Audio não está configurado.",
      });
    },
  );
});

test("empty AI responses are rejected instead of sent to speech synthesis", async () => {
  let speechCalled = false;
  await withServer(
    {
      env: TEST_ENV,
      gemini: async () => "   ",
      speech: async () => {
        speechCalled = true;
        return "/api/audio/unused";
      },
    },
    async (baseUrl) => {
      await resetConversation(baseUrl);
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Responda" }),
      });
      assert.equal(response.status, 502);
      assert.match((await response.json()).error, /resposta sem texto/);
      assert.equal(speechCalled, false);
    },
  );
});

test("reports invalid or unavailable requests instead of simulating success", async () => {
  await withServer(
    {
      env: { AI_PROVIDER: "Gemini" },
      gemini: async () => {
        throw new Error("Gemini não está configurado.");
      },
    },
    async (baseUrl) => {
      const invalid = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "  " }),
      });
      assert.equal(invalid.status, 400);

      const unavailable = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Teste" }),
      });
      assert.equal(unavailable.status, 502);
      assert.match((await unavailable.json()).error, /não está configurado/);
    },
  );
});

test("retries temporary 503 provider responses and stops after three attempts", async () => {
  const waits = [];
  let attempts = 0;
  const transientFailure = () =>
    new Response(JSON.stringify({ error: { message: "High demand" } }), {
      status: 503,
    });
  const successfulResponse = () =>
    new Response(JSON.stringify({ candidates: [] }), { status: 200 });

  const result = await postJsonWithRetry(
    "https://provider.test/generate",
    {},
    {},
    "Gemini",
    {
      fetcher: async () => {
        attempts += 1;
        return attempts === 1 ? transientFailure() : successfulResponse();
      },
      sleep: async (milliseconds) => waits.push(milliseconds),
    },
  );
  assert.equal(result.status, 200);
  assert.equal(attempts, 2);
  assert.deepEqual(waits, [1000]);

  attempts = 0;
  waits.length = 0;
  await assert.rejects(
    postJsonWithRetry(
      "https://provider.test/generate",
      {},
      {},
      "Gemini",
      {
        fetcher: async () => {
          attempts += 1;
          return transientFailure();
        },
        sleep: async (milliseconds) => waits.push(milliseconds),
      },
    ),
    /HTTP 503 após 3 tentativas: High demand/,
  );
  assert.equal(attempts, 3);
  assert.deepEqual(waits, [1000, 2000]);
});

test("redacts provider credentials from upstream error details", async () => {
  const secret = "secret-that-must-not-leak";
  await assert.rejects(
    postJsonWithRetry(
      "https://provider.test/generate",
      {},
      { "x-goog-api-key": secret },
      "Gemini",
      {
        fetcher: async () => new Response(
          JSON.stringify({ error: { message: `Invalid credential ${secret}` } }),
          { status: 401 },
        ),
        sleep: async () => assert.fail("Non-503 responses must not retry."),
      },
    ),
    (error) => {
      assert.match(error.message, /\[chave ocultada\]/);
      assert.equal(error.message.includes(secret), false);
      return true;
    },
  );
});
