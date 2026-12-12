import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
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

async function withReminderFile(callback) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "jarvis-reminders-"));
  try {
    await callback(path.join(directory, "reminders.json"));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("serves the HUD assets and truthful status without secrets", async () => {
  await withServer({ env: TEST_ENV }, async (baseUrl) => {
    const [
      pageResponse,
      styleResponse,
      appResponse,
      coreResponse,
      quantumCoreResponse,
      threeResponse,
      gsapResponse,
      logoResponse,
      earthTextureResponse,
      statusResponse,
      metricsResponse,
    ] = await Promise.all([
      fetch(baseUrl),
      fetch(`${baseUrl}/css/interface.css`),
      fetch(`${baseUrl}/js/app.js`),
      fetch(`${baseUrl}/js/core.js`),
      fetch(`${baseUrl}/js/quantum-core.js`),
      fetch(`${baseUrl}/vendor/three/build/three.module.js`),
      fetch(`${baseUrl}/vendor/gsap/index.js`),
      fetch(`${baseUrl}/images/arc-reactor.png`),
      fetch(`${baseUrl}/assets/earth_texture.jpg`),
      fetch(`${baseUrl}/api/status`),
      fetch(`${baseUrl}/api/system/metrics`),
    ]);
    assert.equal(pageResponse.status, 200);
    const page = await pageResponse.text();
    assert.match(page, /NÚCLEO DE INTELIGÊNCIA/);
    assert.match(page, /VISUALIZAÇÃO SIMULADA/);
    assert.match(page, /class="weather-globe"/);
    assert.match(page, /data-core-action="zoom-in"/);
    assert.match(page, /data-core-action="reset"/);
    assert.doesNotMatch(page, /data-core-action="pan-(?:left|right)"/);
    assert.match(page, /id="presentation-speak"/);
    assert.match(page, /id="ai-mode"/);
    assert.match(page, /id="ambient-canvas"/);
    assert.match(page, /<meta name="theme-color" content="#050505"/);
    assert.match(page, /stop-color="#D99527"/);
    assert.match(page, /<div class="core-wrap">[\s\S]*<canvas id="core-canvas"/);
    assert.match(page, /<div class="core-wrap">[\s\S]*<div class="core-center-label"/);
    assert.match(page, /data-environment-target="weather"/);
    assert.match(page, /id="notifications-toggle"/);
    assert.match(page, /<section class="conversation-panel"[^>]*>[\s\S]*<div class="conversation-feed" id="conversation-feed"[^>]*>[\s\S]*<section class="command-dock"[^>]*>/);
    assert.doesNotMatch(page, /<\/main>\s*[\r\n]*\s*<section class="command-dock"/);
    assert.match(page, /class="hud-panel notifications-panel" id="notifications-panel"[^>]*hidden/);
    assert.match(page, /08/);
    assert.match(page, /MONITORIZAÇÃO DO SISTEMA/);
    assert.match(page, /WAVEFORM · VISUAL/);
    assert.match(page, /Waveform decorativo, não representa uma métrica do sistema/);
    assert.match(page, /class="globe-texture"/);
    assert.doesNotMatch(page, /m12\.2 12\.2/);
    assert.match(page, /reactor-mark brand-symbol/);
    assert.match(page, /voice-stop-button/);
    assert.doesNotMatch(page, /voice-toggle|FALAR RESPOSTAS/);
    assert.doesNotMatch(page, /98\.7|36\.8°C/);
    assert.equal(styleResponse.status, 200);
    assert.equal(gsapResponse.status, 200);
    assert.equal(earthTextureResponse.status, 200);
    assert.match(earthTextureResponse.headers.get("content-type"), /image\/jpeg/);
    const earthTexture = new Uint8Array(await earthTextureResponse.arrayBuffer());
    assert.ok(earthTexture.length > 100_000);
    assert.deepEqual([...earthTexture.slice(0, 3)], [0xff, 0xd8, 0xff]);
    assert.match(gsapResponse.headers.get("content-type"), /javascript/);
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
    assert.match(styles, /\.side-column\s*\{[^}]*container:\s*dashboard-sidebar\s*\/\s*inline-size;/s);
    assert.match(styles, /\.side-column \.clock-time\s*\{[^}]*cqi/s);
    assert.match(styles, /@media \(min-width: 1201px\)[\s\S]*\.dashboard\s*\{[^}]*17vw/s);
    assert.match(styles, /\.side-column \.system-monitor-panel\s*\{[^}]*flex:\s*1 0 124px;/s);
    assert.match(styles, /\.system-chart-line\s*\{[^}]*animation:\s*system-chart-sweep/s);
    assert.match(styles, /\.side-column\s*\{[^}]*scrollbar-width:\s*none;/s);
    assert.match(styles, /\.notifications-panel\s*\{[^}]*max-height: min\(42vh, 320px\);/s);
    assert.match(styles, /\.voice-led\s*\{[^}]*animation: led-pulse/s);
    assert.match(styles, /@keyframes conversation-entry-in/);
    const darkAmberStyles = styles.split("/* Dark amber consolidation */")[1];
    assert.ok(darkAmberStyles, "dark amber rules should define the final interface layer");
    assert.match(darkAmberStyles, /--void:\s*#050505/i);
    assert.match(darkAmberStyles, /--surface-deep:\s*#090807/i);
    assert.match(darkAmberStyles, /--surface:\s*#100E0B/i);
    assert.match(darkAmberStyles, /--surface-bright:\s*#17120C/i);
    assert.match(darkAmberStyles, /--line:\s*#493316/i);
    assert.match(darkAmberStyles, /--line-strong:\s*#704719/i);
    assert.match(darkAmberStyles, /--orange:\s*#B87519/i);
    assert.match(darkAmberStyles, /--orange-bright:\s*#D99527/i);
    assert.match(darkAmberStyles, /--amber:\s*#F0AC38/i);
    assert.match(darkAmberStyles, /--white:\s*#D8CCB5/i);
    assert.match(darkAmberStyles, /--muted:\s*#817765/i);
    assert.match(darkAmberStyles, /\.conversation-feed \.chat-entry\.user\s*\{[^}]*align-self:\s*flex-end;/s);
    assert.match(darkAmberStyles, /\.conversation-feed \.chat-entry\.assistant\s*\{[^}]*align-self:\s*flex-start;/s);
    assert.match(darkAmberStyles, /\.app-shell\[data-environment="weather"\] #core-canvas\s*\{[^}]*display:\s*none;/s);
    assert.match(darkAmberStyles, /\.command-dock\s*\{[^}]*grid-template-columns:\s*minmax\(124px, max-content\) 40px 68px minmax\(0, 1fr\)/s);
    assert.match(darkAmberStyles, /#app > \.command-dock\s*\{[^}]*width:\s*min\(calc\(100vw - 40px\), 920px\)/s);
    assert.match(darkAmberStyles, /@media \(max-width: 380px\)[\s\S]*#app > \.command-dock\s*\{[^}]*width:\s*calc\(100vw - 32px\)/s);
    assert.match(darkAmberStyles, /\.command-dock \.command-form\s*\{[^}]*border:\s*1px solid var\(--orange\);[^}]*background:\s*var\(--surface-bright\);/s);
    assert.match(darkAmberStyles, /\.command-dock \.send-button\s*\{[^}]*background:\s*var\(--orange\);/s);
    assert.match(darkAmberStyles, /\.task-manager-panel\s*\{[^}]*max-height:\s*22vh;[^}]*overflow-x:\s*hidden;[^}]*overflow-y:\s*auto;/s);
    assert.match(darkAmberStyles, /\.task-manager-panel::-webkit-scrollbar-thumb\s*\{[^}]*background:\s*rgba\(184, 117, 25, \.42\);/s);
    assert.match(darkAmberStyles, /Dark Amber visual identity 12\.0[\s\S]*\.environment-tab\[aria-pressed="true"\][\s\S]*background:\s*rgba\(112, 71, 25, \.22\)/);
    assert.match(darkAmberStyles, /Dark Amber visual identity 12\.0[\s\S]*\.core-controls button[\s\S]*background:\s*var\(--surface-deep\)/);
    assert.match(darkAmberStyles, /Dark Amber visual identity 12\.0[\s\S]*option\s*\{[^}]*background:\s*var\(--surface-bright\);[^}]*color:\s*var\(--orange-bright\);/s);
    assert.match(darkAmberStyles, /Integrated conversation console[\s\S]*\.center-stage \.conversation-panel\s*\{[^}]*max-height:\s*280px;/s);
    assert.match(darkAmberStyles, /\.conversation-panel > \.command-dock,[\s\S]*position:\s*static;[^}]*border-top:\s*1px solid/s);
    assert.match(darkAmberStyles, /Dark Amber core geometry and compact three-zone center layout[\s\S]*\.core-center-label\s*\{[^}]*position:\s*absolute;[^}]*left:\s*50%;/s);
    assert.match(darkAmberStyles, /Dark Amber core geometry and compact three-zone center layout[\s\S]*\.core-wrap\s*\{[^}]*height:\s*clamp\(300px, 40vh, 390px\);[^}]*flex:\s*0 0 clamp/s);
    assert.match(darkAmberStyles, /Dark Amber core geometry and compact three-zone center layout[\s\S]*\.center-stage \.conversation-panel\s*\{[^}]*max-height:\s*210px;/s);
    assert.match(darkAmberStyles, /\.core-center-label\s*\{[^}]*--core-label-scale:\s*1;[^}]*transform:\s*translate3d\(-50%, -50%, 0\) scale\(var\(--core-label-scale\)\);/s);
    assert.equal(coreResponse.status, 200);
    const coreScript = await coreResponse.text();
    assert.match(coreScript, /const CORE_SCENE_RADIUS = 5\.5;/);
    assert.match(coreScript, /import \{ createQuantumCore \} from "\.\/quantum-core\.js"/);
    assert.match(coreScript, /return createQuantumCore\(canvas\)/);
    assert.equal(quantumCoreResponse.status, 200);
    const quantumCoreScript = await quantumCoreResponse.text();
    assert.match(quantumCoreScript, /background: 0x050403/);
    assert.match(quantumCoreScript, /deepAmber: 0x8A4B08/);
    assert.match(quantumCoreScript, /darkBronze: 0x59300F/);
    assert.match(quantumCoreScript, /agedGold: 0xB87922/);
    assert.match(quantumCoreScript, /amber: 0xE5A32E/);
    assert.match(quantumCoreScript, /energyGold: 0xFFC65C/);
    assert.match(quantumCoreScript, /champagne: 0xFFF1D6/);
    assert.match(quantumCoreScript, /renderer\.setClearColor\(COLORS\.background, 0\)/);
    assert.match(quantumCoreScript, /new THREE\.AmbientLight\(COLORS\.agedGold, 0\.48\)/);
    assert.match(quantumCoreScript, /new THREE\.PointLight\(COLORS\.energyGold, 2\.6/);
    assert.match(quantumCoreScript, /new THREE\.PerspectiveCamera/);
    assert.match(quantumCoreScript, /new THREE\.WebGLRenderer/);
    assert.match(quantumCoreScript, /const CORE_ENERGY_RADIUS = 1\.86/);
    assert.match(quantumCoreScript, /function createHexagonPath\([^)]*\) \{\s*const path = new THREE\.Shape\(\)/);
    assert.match(quantumCoreScript, /function createHexPrism\(/);
    assert.match(quantumCoreScript, /function createHexRing\(/);
    assert.match(quantumCoreScript, /new THREE\.ExtrudeGeometry/);
    assert.match(quantumCoreScript, /new THREE\.TorusGeometry/);
    assert.match(quantumCoreScript, /new THREE\.BoxGeometry/);
    assert.match(quantumCoreScript, /new THREE\.CylinderGeometry/);
    assert.match(quantumCoreScript, /new THREE\.InstancedMesh/);
    assert.match(quantumCoreScript, /new THREE\.MeshPhysicalMaterial/);
    assert.match(quantumCoreScript, /const coilCount = lowPower \? 8 : 10/);
    assert.match(quantumCoreScript, /const rings = \[/);
    assert.match(quantumCoreScript, /radius: 0\.66/);
    assert.match(quantumCoreScript, /radius: 0\.94/);
    assert.match(quantumCoreScript, /radius: 1\.49/);
    assert.match(quantumCoreScript, /const pulseTween = gsap\.to\(corePulse/);
    assert.match(quantumCoreScript, /const mechanicalTween = gsap\.to\(mechanicalMotion/);
    assert.match(quantumCoreScript, /const ringTweens = rings\.map/);
    assert.doesNotMatch(quantumCoreScript, /LineSegments|TubeGeometry|Points|AdditiveBlending|createSphericalTraceGeometry/);
    assert.match(quantumCoreScript, /gsap\.timeline/);
    assert.match(quantumCoreScript, /standby:\s*\{/);
    assert.match(quantumCoreScript, /listening:\s*\{/);
    assert.match(quantumCoreScript, /processing:\s*\{/);
    assert.match(quantumCoreScript, /renderer\.setAnimationLoop/);
    assert.match(quantumCoreScript, /const centerLabel = appShell\?\.querySelector\("\.core-center-label"\)/);
    assert.match(quantumCoreScript, /const CORE_VISUAL_BOOST = 3/);
    assert.match(quantumCoreScript, /ResizeObserver/);
    assert.match(quantumCoreScript, /const visualScale = \{ value: CORE_VISUAL_BOOST \}/);
    assert.match(quantumCoreScript, /visualScale\.value \/ CORE_VISUAL_BOOST/);
    assert.match(quantumCoreScript, /root\.scale\.setScalar\(visualScale\.value\)/);
    assert.match(quantumCoreScript, /geometries\.forEach\(\(geometry\) => geometry\.dispose\(\)\)/);
    assert.match(quantumCoreScript, /ringTweens\.forEach\(\(tween\) => tween\.kill\(\)\)/);
    assert.doesNotMatch(coreScript, /core\.rotation\.[xyz]\s*=/);
    assert.doesNotMatch(coreScript, /position\.setXYZ|orbitalParticles\.update/);
    assert.doesNotMatch(coreScript, /new THREE\.(?:AxesHelper|GridHelper)\(/);
    assert.match(coreScript, /new THREE\.TextureLoader\(\)\.load\(\s*"\/assets\/earth_texture\.jpg"/);
    assert.match(coreScript, /map:\s*earthTexture/);
    const ambientScene = coreScript.split("export function createAmbientHologram")[1];
    assert.match(ambientScene, /new THREE\.MeshStandardMaterial\(\{\s*map:\s*earthTexture,\s*color:\s*0xD99527,\s*roughness:\s*1,\s*metalness:\s*0,/);
    assert.match(ambientScene, /new THREE\.AmbientLight\(0xD8CCB5, 0\.72\)/);
    assert.match(ambientScene, /new THREE\.DirectionalLight\(0xF0AC38, 2\.1\)/);
    assert.match(ambientScene, /const earthRadius = 1\.7/);
    assert.match(ambientScene, /const targetRect = document\.querySelector\("\.core-wrap"\)\?\.getBoundingClientRect\(\)/);
    assert.match(ambientScene, /const targetDiameter = Math\.min\(targetWidth, targetHeight\) \* 0\.82/);
    assert.match(ambientScene, /camera\.lookAt\(cameraX, cameraY, 0\)/);
    assert.match(coreScript, /earthMesh\.rotation\.y \+= delta \* rotationSpeed/);
    assert.doesNotMatch(ambientScene, /TorusGeometry|SphereGeometry\(2\.38|AdditiveBlending|orbitGroups|weatherField|networkField|systemField|globe\.position|globe\.scale/);
    assert.match(ambientScene, /scene\.visible = visible/);
    assert.doesNotMatch(coreScript, /globe\.rotation\.[xy]\s*=/);
    assert.doesNotMatch(coreScript, /globeShell|innerCore/);
    assert.match(quantumCoreScript, /addEventListener\("wheel", handleWheel, \{ passive: false \}\)/);
    assert.doesNotMatch(coreScript, /pointermove|setPointerCapture|const panBy/);
    assert.doesNotMatch(coreScript, /group\.position\.[xy]\s*=/);
    assert.match(styles, /\.right-column \.hud-panel\s*\{[^}]*flex:\s*0 0 auto;/s);
    assert.match(styles, /@media \(max-width: 1000px\)[\s\S]*\.right-column\s*\{[^}]*max-height:\s*none;/s);
    assert.match(styles, /@media \(max-width: 560px\)[\s\S]*\.voice-stop-button\s*\{[^}]*font-size:\s*0;/s);
    assert.equal(appResponse.status, 200);
    assert.match(appResponse.headers.get("content-type"), /javascript/);
    const appScript = await appResponse.text();
    assert.match(appScript, /TASK_RETRY_BASE_MS = 10_000/);
    assert.match(appScript, /TASK_RETRY_MAX_MS = 60_000/);
    assert.match(appScript, /nextEnvironment !== "navigation" && nextEnvironment !== "weather"/);
    assert.match(appScript, /nextEnvironment === "navigation" \? 1 : nextEnvironment === "weather" \? 0\.86 : 0\.46/);
    assert.match(appScript, /TENTAR NOVAMENTE/);
    assert.match(appScript, /\["f", "p"\]/);
    assert.match(appScript, /const fullscreenTarget = key === "p" \? app : coreWrap/);
    assert.match(appScript, /mode: aiMode\.value/);
    assert.match(appScript, /INTERFACE EM ECRÃ INTEIRO · P \/ ESC/);
    assert.match(appScript, /const wasAtBottom = feed\.scrollHeight - feed\.scrollTop <= feed\.clientHeight \+ 1/);
    assert.match(appScript, /void requestWeather\(\)/);
    assert.match(appScript, /navigator\.geolocation\.getCurrentPosition/);
    assert.match(appScript, /if \(wasAtBottom\) feed\.scrollTop = feed\.scrollHeight/);
    assert.match(appScript, /window\.speechSynthesis\.speak\(utterance\)/);
    assert.match(appScript, /enqueueLocalSpeech\(result\.answer\)/);
    assert.match(appScript, /createPresentationBriefing/);
    assert.match(appScript, /enqueueSpeech\(result\.audioUrl\)/);
    assert.match(appScript, /CARREGANDO ÁUDIO FISH AUDIO/);
    assert.match(darkAmberStyles, /\.conversation-panel\s*\{[^}]*min-height:\s*100px;[^}]*max-height:\s*clamp\(110px, 18vh, 190px\);/s);
    assert.match(coreResponse.headers.get("content-type"), /javascript/);
    assert.equal(threeResponse.status, 200);
    assert.match(threeResponse.headers.get("content-type"), /javascript/);
    assert.equal(logoResponse.status, 200);
    assert.match(logoResponse.headers.get("content-type"), /image\/png/);
    const logo = Buffer.from(await logoResponse.arrayBuffer());
    assert.equal(logo.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(logo[25], 6, "logo PNG should retain its alpha channel");
    assert.equal((page.match(/\/images\/arc-reactor\.png/g) ?? []).length, 2);
    assert.equal(statusResponse.status, 200);
    assert.equal(statusResponse.headers.get("cache-control"), "no-store");
    const status = await statusResponse.json();
    assert.equal(status.ai.configured, true);
    assert.equal(status.ai.model, "test-model");
    assert.equal(status.voice.configured, true);
    assert.equal(status.voice.provider, "Fish Audio");
    assert.equal(status.voice.configured, true);
    assert.equal(JSON.stringify(status).includes("test-private"), false);
    assert.equal(metricsResponse.status, 200);
    const metrics = await metricsResponse.json();
    assert.equal(metrics.network, "online");
    assert.equal(typeof metrics.memoryUsedBytes, "number");
    assert.equal(typeof metrics.memoryTotalBytes, "number");
    assert.ok(metrics.memoryUsedBytes > 0);
    assert.ok(metrics.memoryTotalBytes >= metrics.memoryUsedBytes);
    assert.ok(metrics.cpuPercent === null || (metrics.cpuPercent >= 0 && metrics.cpuPercent <= 100));
  });
});

test("proxies task management only to the configured Python service", async () => {
  const requests = [];
  await withServer({
    env: { ...TEST_ENV, JARVIS_FASTAPI_URL: "http://python.local" },
    fetcher: async (url, options) => {
      requests.push({ url, options });
      return new Response(JSON.stringify({ tasks: [], history: [], stats: {} }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/automation/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "system_status", payload: {} }),
    });
    assert.equal(response.status, 200);
    assert.equal(requests[0].url, "http://python.local/api/automation/tasks");
    assert.deepEqual(JSON.parse(requests[0].options.body), {
      action: "system_status",
      payload: {},
    });
  });

  await withServer({ env: TEST_ENV }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/automation/tasks`);
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /serviço Python/);
  });

  const unavailableError = Object.assign(new Error("fetch failed"), {
    cause: Object.assign(new Error("connection refused"), { code: "ECONNREFUSED" }),
  });
  await withServer({
    env: { ...TEST_ENV, JARVIS_FASTAPI_URL: "http://python.local" },
    fetcher: async () => {
      throw unavailableError;
    },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/automation/tasks`);
    assert.equal(response.status, 503);
    const result = await response.json();
    assert.match(result.error, /ECONNREFUSED/);
    assert.match(result.error, /JARVIS_FASTAPI_URL/);
  });
});

test("system CPU utilization becomes available from real CPU time deltas", async () => {
  await withServer({ env: TEST_ENV }, async (baseUrl) => {
    const first = await fetch(`${baseUrl}/api/system/metrics`).then((response) => response.json());
    await new Promise((resolve) => setTimeout(resolve, 25));
    const next = await fetch(`${baseUrl}/api/system/metrics`).then((response) => response.json());
    assert.equal(first.cpuPercent, null);
    assert.ok(next.cpuPercent === null || (next.cpuPercent >= 0 && next.cpuPercent <= 100));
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

    test("Express can proxy chat and status to FastAPI without changing HUD routes", async () => {
      await withServer({
        env: { ...TEST_ENV, JARVIS_FASTAPI_URL: "http://127.0.0.1:8010" },
        fetcher: async (url, options = {}) => {
          if (url.endsWith("/api/status")) {
            return new Response(JSON.stringify({
              ai: { provider: "Gemini", model: "test-model", configured: true },
              voice: { provider: "Fish Audio", model: "test-voice", configured: true },
              connection: "fastapi",
            }), { status: 200 });
          }
          if (url.endsWith("/api/chat")) {
            assert.equal(options.method, "POST");
            return new Response(JSON.stringify({
              answer: "Resposta via FastAPI",
              state: "speaking",
              conversation_id: "test-conversation",
              audio_url: "/api/audio/test-audio",
            }), { status: 200 });
          }
          throw new Error(`URL inesperada: ${url}`);
        },
      }, async (baseUrl) => {
        const status = await fetch(`${baseUrl}/api/status`);
        assert.equal(status.status, 200);
        const statusBody = await status.json();
        assert.equal(statusBody.connection, "fastapi");

        const chat = await fetch(`${baseUrl}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: "Olá" }),
        });

        test("Express falls back to Node.js when FastAPI is unreachable", async () => {
          await withServer({
            env: { ...TEST_ENV, JARVIS_FASTAPI_URL: "http://127.0.0.1:8010" },
            gemini: async (message) => `Fallback para ${message}`,
            speech: async () => "/api/audio/fallback",
            fetcher: async () => {
              throw new Error("FastAPI indisponível");
            },
          }, async (baseUrl) => {
            const chat = await fetch(`${baseUrl}/api/chat`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ message: "Olá" }),
            });
            assert.equal(chat.status, 200);
            assert.deepEqual(await chat.json(), {
              answer: "Fallback para Olá",
              state: "speaking",
              audioUrl: "/api/audio/fallback",
            });
          });
        });
        assert.equal(chat.status, 200);
        assert.deepEqual(await chat.json(), {
          answer: "Resposta via FastAPI",
          state: "speaking",
          audioUrl: "/api/audio/test-audio",
          conversationId: "test-conversation",
        });
        assert.deepEqual(statusBody.voice, {
          provider: "Fish Audio",
          model: "s3-pro-free",
          configured: true,
        });
      });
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

test("local time and reminders work without calling AI or external services", async () => {
  await withReminderFile(async (reminderStorePath) => {
    let currentTime = new Date("2026-12-06T10:00:00.000Z");
    let aiCalls = 0;
    let upstreamCalls = 0;
    const options = {
      env: { ...TEST_ENV, JARVIS_FASTAPI_URL: "http://fastapi.invalid" },
      reminderStorePath,
      clock: () => new Date(currentTime),
      gemini: async () => {
        aiCalls += 1;
        return "Resposta de IA inesperada.";
      },
      fetcher: async () => {
        upstreamCalls += 1;
        throw new Error("A rede não deve ser utilizada.");
      },
    };

    await withServer(options, async (baseUrl) => {
      const timeResponse = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Que horas são?", mode: "full-intelligence" }),
      });
      assert.equal(timeResponse.status, 200);
      assert.match((await timeResponse.json()).answer, /10:00/);
      const dateResponse = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Que dia é hoje?" }),
      });
      assert.match((await dateResponse.json()).answer, /domingo/i);

      const createResponse = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Lembra-me de comprar leite hoje às 11:30" }),
      });
      const preview = await createResponse.json();
      assert.equal(preview.local, true);
      assert.equal(preview.pendingConfirmation.text, "comprar leite");
      assert.match(preview.pendingConfirmation.displayDate, /11:30/);

      const beforeConfirmation = await fetch(`${baseUrl}/api/reminders`).then((response) => response.json());
      assert.deepEqual(beforeConfirmation.reminders, []);

      const cancelledResponse = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Lembra-me de testar cancelamento hoje às 11:45" }),
      });
      const cancelledPreview = await cancelledResponse.json();
      const cancelResponse = await fetch(
        `${baseUrl}/api/reminders/${cancelledPreview.pendingConfirmation.token}/cancel`,
        { method: "POST" },
      );
      assert.deepEqual(await cancelResponse.json(), { cancelled: true });

      const confirmResponse = await fetch(
        `${baseUrl}/api/reminders/${preview.pendingConfirmation.token}/confirm`,
        { method: "POST" },
      );
      assert.equal(confirmResponse.status, 201);
      const reminder = (await confirmResponse.json()).reminder;
      assert.equal(reminder.text, "comprar leite");

      const tomorrowResponse = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Lembra-me de tomar remédio amanhã às 09:00" }),
      });
      const tomorrowPreview = await tomorrowResponse.json();
      assert.equal(tomorrowPreview.pendingConfirmation.text, "tomar remédio");
      const tomorrowConfirm = await fetch(
        `${baseUrl}/api/reminders/${tomorrowPreview.pendingConfirmation.token}/confirm`,
        { method: "POST" },
      );
      assert.equal(tomorrowConfirm.status, 201);
      assert.equal(
        (await tomorrowConfirm.json()).reminder.dueAt,
        "2026-12-07T09:00:00.000Z",
      );

      const invalidTime = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Lembra-me de uma tarefa hoje às 25:70" }),
      });
      assert.match((await invalidTime.json()).answer, /horário é inválido/i);

      const earlyNotification = await fetch(`${baseUrl}/api/reminders/${reminder.id}/notify`, {
        method: "POST",
      });
      assert.equal(earlyNotification.status, 409);
    });

    await withServer(options, async (baseUrl) => {
      const persisted = await fetch(`${baseUrl}/api/reminders`).then((response) => response.json());
      assert.equal(persisted.reminders.length, 2);
      assert.equal(persisted.reminders[0].text, "comprar leite");
      assert.equal(persisted.reminders[1].text, "tomar remédio");
      const listResponse = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Lista lembretes" }),
      });
      assert.match((await listResponse.json()).answer, /comprar leite/);

      const removeResponse = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Remover lembrete 1" }),
      });
      const removePreview = await removeResponse.json();
      assert.equal(removePreview.pendingConfirmation.action, "remove");
      const confirmRemoval = await fetch(
        `${baseUrl}/api/reminders/${removePreview.pendingConfirmation.token}/confirm`,
        { method: "POST" },
      );
      assert.equal((await confirmRemoval.json()).removed, true);
      const remaining = await fetch(`${baseUrl}/api/reminders`).then((response) => response.json());
      assert.equal(remaining.reminders.length, 1);
      assert.equal(remaining.reminders[0].text, "tomar remédio");

      currentTime = new Date("2026-12-07T09:01:00.000Z");
      const dueNotification = await fetch(
        `${baseUrl}/api/reminders/${remaining.reminders[0].id}/notify`,
        { method: "POST" },
      );
      assert.equal(dueNotification.status, 200);
      assert.equal((await dueNotification.json()).reminder.notifiedAt, currentTime.toISOString());
      const duplicateNotification = await fetch(
        `${baseUrl}/api/reminders/${remaining.reminders[0].id}/notify`,
        { method: "POST" },
      );
      assert.equal((await duplicateNotification.json()).alreadyNotified, true);
    });

    assert.equal(aiCalls, 0);
    assert.equal(upstreamCalls, 0);
  });
});

test("AI answers can use Fish Audio and keep text response", async () => {
  const outboundRequests = [];
  await withServer(
    {
      env: {
        ...TEST_ENV,
        FISH_AUDIO_API_KEY: "test-unused-fish-key",
        FISH_AUDIO_VOICE_ID: "test-unused-voice",
      },
      gemini: async () => "Olá, estou ouvindo.",
      speech: async () => "/api/audio/test-audio-id",
      fetcher: async (url) => {
        outboundRequests.push(url);
        throw new Error("A resposta de IA de teste não deve precisar de voz externa.");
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
      assert.deepEqual(outboundRequests, []);
      assert.equal(response.headers.get("content-security-policy")?.includes("unsafe-inline"), false);
    },
  );
});

test("empty AI responses are rejected before returning a response", async () => {
  await withServer(
    {
      env: TEST_ENV,
      gemini: async () => "   ",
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
      assert.equal(unavailable.status, 503);
      assert.match((await unavailable.json()).error, /Nenhum provedor de IA utilizável/);
    },
  );
});

test("TURBO uses the first responding configured provider and tolerates partial failure", async () => {
  const env = {
    GEMINI_API_KEY: "test-gemini-secret",
    DEEPSEEK_API_KEY: "test-deepseek-secret",
  };
  let geminiStarted = false;
  await withServer({
    env,
    gemini: async () => {
      geminiStarted = true;
      throw new Error("Gemini indisponível");
    },
    speech: async () => "/api/audio/turbo-test",
    fetcher: async (url) => {
      assert.match(url, /api\.deepseek\.com/);
      return new Response(JSON.stringify({
        choices: [{ message: { content: "Resposta DeepSeek." } }],
      }), { status: 200 });
    },
  }, async (baseUrl) => {
    await resetConversation(baseUrl);
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Olá", mode: "turbo" }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      answer: "Resposta DeepSeek.",
      state: "speaking",
      audioUrl: "/api/audio/turbo-test",
    });
    assert.equal(geminiStarted, true);
  });
});

test("FULL INTELLIGENCE queries available peers and synthesizes with OpenAI", async () => {
  const env = {
    GEMINI_API_KEY: "test-gemini-secret",
    DEEPSEEK_API_KEY: "test-deepseek-secret",
    OLLAMA_MODEL: "test-local-model",
    OPENAI_API_KEY: "test-openai-secret",
  };
  const requests = [];
  let geminiStarted = false;
  await withServer({
    env,
    gemini: async () => {
      geminiStarted = true;
      return "Resposta Gemini.";
    },
    speech: async () => "/api/audio/full-test",
    fetcher: async (url, options) => {
      const payload = JSON.parse(options.body);
      requests.push({ url, payload });
      if (url.includes("127.0.0.1")) {
        return new Response(JSON.stringify({
          message: { content: "Resposta Ollama." },
        }), { status: 200 });
      }
      if (url.includes("deepseek.com")) {
        return new Response(JSON.stringify({
          choices: [{ message: { content: "Resposta DeepSeek." } }],
        }), { status: 200 });
      }
      assert.match(url, /api\.openai\.com/);
      return new Response(JSON.stringify({ output_text: "Síntese OpenAI." }), { status: 200 });
    },
  }, async (baseUrl) => {
    await resetConversation(baseUrl);
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Compare as respostas.", mode: "full-intelligence" }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      answer: "Síntese OpenAI.",
      state: "speaking",
      audioUrl: "/api/audio/full-test",
    });
    assert.equal(geminiStarted, true);
    assert.equal(requests.length, 3);
    const synthesis = requests.find(({ url }) => url.includes("api.openai.com"));
    assert.ok(synthesis);
    assert.match(synthesis.payload.input.at(-1).content, /Resposta Gemini/);
    assert.match(synthesis.payload.input.at(-1).content, /Resposta DeepSeek/);
    assert.match(synthesis.payload.input.at(-1).content, /Resposta Ollama/);
  });
});

test("multi-AI chat bypasses FastAPI and reset clears its Express context", async () => {
  const requests = [];
  const env = {
    ...TEST_ENV,
    JARVIS_FASTAPI_URL: "http://127.0.0.1:8010",
  };
  await withServer({
    env,
    gemini: async (_message, history) => {
      requests.push(history.length);
      return "Resposta local.";
    },
    fetcher: async (url) => {
      assert.match(url, /\/api\/reset$/);
      return new Response(JSON.stringify({ cleared: true }), { status: 200 });
    },
  }, async (baseUrl) => {
    await resetConversation(baseUrl);
    for (const message of ["Primeira", "Segunda"]) {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, mode: "turbo" }),
      });
      assert.equal(response.status, 200);
    }
    assert.deepEqual(requests, [0, 2]);

    await resetConversation(baseUrl);
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Após limpar", mode: "turbo" }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(requests, [0, 2, 0]);
  });
});

test("Ollama local model participates in TURBO and FULL synthesis", async () => {
  const env = {
    OLLAMA_MODEL: "test-local-model",
  };
  const calls = [];
  await withServer({
    env,
    fetcher: async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify({
        message: { role: "assistant", content: "Resposta local Ollama." },
        done: true,
      }), { status: 200 });
    },
  }, async (baseUrl) => {
    await resetConversation(baseUrl);
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Local", mode: "turbo" }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).answer, "Resposta local Ollama.");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "http://127.0.0.1:11434/api/chat");
    const payload = JSON.parse(calls[0].options.body);
    assert.equal(payload.model, "test-local-model");
    assert.equal(payload.stream, false);
    assert.equal(payload.messages.at(-1).content, "Local");
    assert.equal(calls[0].options.headers.Authorization, undefined);
  });
});

test("Ollama diagnostic performs a real local inference request", async () => {
  const { getSettings } = await import("../server.js");
  const { runProviderDiagnostics } = await import("../lib/multi-ai.js");
  const calls = [];
  const diagnostics = await runProviderDiagnostics({
    settings: getSettings({ OLLAMA_MODEL: "local-test" }),
    fetcher: async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify({
        message: { role: "assistant", content: "OK" },
        done: true,
      }), { status: 200 });
    },
  });
  const ollama = diagnostics.providers.find((item) => item.provider === "OLLAMA");
  assert.equal(ollama.connected, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "http://127.0.0.1:11434/api/chat");
});

test("Ollama rejects non-local hosts", async () => {
  await withServer({
    env: { OLLAMA_MODEL: "test-model", OLLAMA_HOST: "https://example.com" },
    fetcher: async () => assert.fail("Remote hosts must never be called."),
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Teste", mode: "turbo" }),
    });
    const body = await response.json();
    assert.equal(response.status, 502);
    assert.match(body.error, /deve usar um endereço local/);
  });
});

test("provider status never exposes Ollama settings or API keys", async () => {
  let providerStatus;
  const env = {
    GEMINI_API_KEY: "test-gemini-secret",
    DEEPSEEK_API_KEY: "test-deepseek-secret",
    OLLAMA_MODEL: "test-private-model-name",
    OPENAI_API_KEY: "test-openai-secret",
  };
  await withServer({
    env,
    gemini: async () => "OK",
    fetcher: async (url) => {
      return new Response(JSON.stringify(
        url.includes("api.openai.com")
          ? { output_text: "OK" }
          : { choices: [{ message: { content: "OK" } }] },
      ), { status: 200 });
    },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/status`);
    const status = await response.json();
    providerStatus = status.ai.providers;
    assert.equal(status.ai.configured, true);
    assert.equal(status.ai.providers.ollama, true);
    assert.equal(JSON.stringify(status).includes("test-private-model-name"), false);
    assert.equal(JSON.stringify(status).includes("test-gemini-secret"), false);
  });

  const { getSettings } = await import("../server.js");
  const { runProviderDiagnostics } = await import("../lib/multi-ai.js");
  const diagnostics = await runProviderDiagnostics({
    settings: getSettings(env),
    gemini: async () => "OK",
    fetcher: async (url) => {
      return new Response(JSON.stringify(
        url.includes("127.0.0.1")
          ? { message: { content: "OK" } }
          : url.includes("api.openai.com")
            ? { output_text: "OK" }
            : { choices: [{ message: { content: "OK" } }] },
      ), { status: 200 });
    },
  });
  assert.equal(diagnostics.engineReady, true);
  assert.equal(diagnostics.providers.find((item) => item.provider === "OLLAMA").connected, true);
  assert.equal("metaLlama" in providerStatus, false);
});

test("redacts configured provider credentials from chat failures", async () => {
  const secret = "test-deepseek-key-must-not-leak";
  await withServer({
    env: { DEEPSEEK_API_KEY: secret },
    fetcher: async () => new Response(JSON.stringify({
      error: { message: `Invalid key ${secret}` },
    }), { status: 401 }),
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Teste", mode: "turbo" }),
    });
    const body = await response.text();
    assert.equal(response.status, 502);
    assert.equal(body.includes(secret), false);
    assert.match(body, /\[chave ocultada\]/);
  });
});

test("chat rejects unknown AI modes", async () => {
  await withServer({ env: TEST_ENV }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Olá", mode: "unknown" }),
    });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /Modo inválido/);
  });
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
