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
      roomEnvironmentResponse,
      atmosphereResponse,
      ambientHologramResponse,
      reactorResponse,
      retiredCoreResponse,
      retiredQuantumCoreResponse,
      threeResponse,
      gsapResponse,
      triangleLogoResponse,
      earthTextureResponse,
      statusResponse,
      metricsResponse,
    ] = await Promise.all([
      fetch(baseUrl),
      fetch(`${baseUrl}/css/interface.css`),
      fetch(`${baseUrl}/js/app.js`),
      fetch(`${baseUrl}/vendor/three/examples/jsm/environments/RoomEnvironment.js`),
      fetch(`${baseUrl}/js/interface-atmosphere.js`),
      fetch(`${baseUrl}/js/ambient-hologram.js`),
      fetch(`${baseUrl}/js/precision-reactor.js`),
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
    assert.match(page, /id="interface-atmosphere-canvas" aria-hidden="true"/);
    assert.match(page, /data-brand-name="jarvis" aria-hidden="false">J\.A\.R\.V\.I\.S\./);
    assert.match(page, /data-brand-name="friday" aria-hidden="true">F\.R\.I\.D\.A\.Y\./);
    assert.match(page, /class="intel-lab-title"[\s\S]*LABORATÓRIO <span>\/\/\/ EXPLORAÇÃO 3D/);
    assert.match(page, /id="calendar-previous"[^>]*>&lt;<\/button>/);
    assert.match(page, /id="calendar-next"[^>]*>&gt;<\/button>/);
    for (const panel of [
      "neural-processing-panel",
      "memory-panel",
      "active-systems-panel",
      "connectivity-panel",
      "performance-panel",
      "security-panel",
      "recent-activity-panel",
      "automation-panel",
      "reminders-panel",
      "intelligent-memory-panel",
      "learning-panel",
      "contextual-analysis-panel",
      "command-history-panel",
    ]) {
      assert.match(page, new RegExp(`class="hud-panel status-card-panel [^"]*${panel}`));
    }
    const leftColumn = page.match(/<aside class="side-column left-column"[^>]*>([\s\S]*?)<\/aside>/)?.[1];
    const rightColumn = page.match(/<aside class="side-column right-column"[^>]*>([\s\S]*?)<\/aside>/)?.[1];
    assert.ok(leftColumn && rightColumn, "dashboard should retain both side columns");
    for (const panel of ["clock-panel", "calendar-panel", "reminders-panel", "recent-activity-panel"]) {
      assert.match(leftColumn, new RegExp(`${panel}`));
    }
    for (const panel of ["identity-panel", "neural-processing-panel", "memory-panel", "connectivity-panel", "command-history-panel"]) {
      assert.match(rightColumn, new RegExp(`${panel}`));
    }
    assert.doesNotMatch(leftColumn, /neural-processing-panel|memory-panel|connectivity-panel/);
    assert.doesNotMatch(rightColumn, /recent-activity-panel/);
    assert.match(page, /id="reminder-list" aria-live="polite"/);
    assert.match(page, /id="command-history-list" aria-live="polite"/);
    assert.match(page, /APRENDIZAGEM CONTÍNUA<\/span><strong>NÃO IMPLEMENTADA/);
    assert.match(page, /ANALISADOR DEDICADO<\/span><strong>NÃO CONFIGURADO/);
    assert.match(page, /aria-label="Barra de conversa, comandos e controlo de áudio"/);
    assert.match(page, /<meta name="theme-color" content="#212121"/);
    assert.match(page, /stop-color="#D99527"/);
    assert.match(page, /<div class="core-wrap">[\s\S]*<canvas id="reactor-canvas"/);
    assert.match(page, /<div class="core-wrap">[\s\S]*<div class="core-center-label"/);
    assert.doesNotMatch(page, /core-grid|core-vignette|core-tick/);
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
    assert.doesNotMatch(page, /data-view="systems"|data-arc-reactor-mark/);
    assert.equal((page.match(/\/images\/arc-reactor\.png/g) ?? []).length, 4);
    assert.match(page, /class="jarvis-reactor-image" src="\/images\/arc-reactor\.png"/);
    assert.match(page, /id="systems-close"/);
    assert.match(page, /id="systems-backdrop"/);
    assert.doesNotMatch(page, /friday-reactor/);
    assert.match(page, /voice-stop-button/);
    assert.doesNotMatch(page, /98\.7|36\.8°C/);
    assert.equal(styleResponse.status, 200);
    assert.equal(roomEnvironmentResponse.status, 200);
    assert.equal(atmosphereResponse.status, 200);
    assert.equal(gsapResponse.status, 200);
    assert.equal(triangleLogoResponse.status, 200);
    assert.match(triangleLogoResponse.headers.get("content-type"), /image\/png/);
    const logo = new Uint8Array(await triangleLogoResponse.arrayBuffer());
    assert.equal(logo[25], 6, "legacy logo PNG should retain its alpha channel");
    assert.equal(earthTextureResponse.status, 200);
    assert.match(earthTextureResponse.headers.get("content-type"), /image\/jpeg/);
    const earthTexture = new Uint8Array(await earthTextureResponse.arrayBuffer());
    assert.ok(earthTexture.length > 100_000);
    assert.deepEqual([...earthTexture.slice(0, 3)], [0xff, 0xd8, 0xff]);
    assert.match(gsapResponse.headers.get("content-type"), /javascript/);
    assert.match(styleResponse.headers.get("content-type"), /text\/css/);
    assert.match(roomEnvironmentResponse.headers.get("content-type"), /javascript/);
    const atmosphereScript = await atmosphereResponse.text();
    assert.match(atmosphereScript, /export function createInterfaceAtmosphere/);
    assert.match(atmosphereScript, /requestAnimationFrame\(animate\)/);
    assert.match(atmosphereScript, /STATE_PROFILES/);
    assert.match(atmosphereScript, /PROCESSAMENTO NEURAL/);
    assert.match(atmosphereScript, /SESSÃO ATIVA/);
    assert.match(atmosphereScript, /prefers-reduced-motion/);
    assert.match(atmosphereScript, /visibilitychange/);
    const styles = await styleResponse.text();
    assert.match(styles, /\.reactor-mark\.brand-symbol,\s*\.reactor-mark\.identity-glyph\s*\{[^}]*border:\s*0;[^}]*background:\s*none;[^}]*box-shadow:\s*none;/s);
    assert.match(styles, /\.reactor-mark \.jarvis-reactor-image\s*\{[^}]*display:\s*block;/s);
    assert.match(styles, /\.reactor-mark \.arc-reactor-canvas\s*\{[^}]*background:\s*transparent;/s);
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
    const cinematicStyles = styles.split("/* Cinematic black and amber background */")[1];
    assert.ok(cinematicStyles, "cinematic background rules should define the final interface layer");
    assert.match(cinematicStyles, /--void:\s*#050505/i);
    assert.match(cinematicStyles, /--surface-deep:\s*#0A0907/i);
    assert.match(cinematicStyles, /--surface:\s*rgba\(10, 9, 7, \.9\)/i);
    assert.match(cinematicStyles, /--surface-bright:\s*rgba\(14, 12, 9, \.94\)/i);
    assert.match(darkAmberStyles, /--line:\s*#493316/i);
    assert.match(darkAmberStyles, /--line-strong:\s*#704719/i);
    assert.match(cinematicStyles, /--orange:\s*#D99520/i);
    assert.match(cinematicStyles, /--orange-bright:\s*#D99520/i);
    assert.match(cinematicStyles, /--amber:\s*#FFB000/i);
    assert.match(cinematicStyles, /--white:\s*#D8D2C5/i);
    assert.match(styles, /#interface-atmosphere-canvas\s*\{[^}]*position:\s*fixed;[^}]*pointer-events:\s*none;/s);
    assert.match(cinematicStyles, /\.app-shell\s*\{[^}]*background-image:\s*none;/s);
    assert.match(darkAmberStyles, /--muted:\s*#817765/i);
    assert.match(darkAmberStyles, /\.conversation-feed \.chat-entry\.user\s*\{[^}]*align-self:\s*flex-end;/s);
    assert.match(darkAmberStyles, /\.conversation-feed \.chat-entry\.assistant\s*\{[^}]*align-self:\s*flex-start;/s);
    assert.match(darkAmberStyles, /\.app-shell\[data-environment="weather"\] #reactor-canvas\s*\{[^}]*display:\s*none;/s);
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
    assert.match(darkAmberStyles, /\.status-card-panel\s*\{[^}]*flex:\s*0 0 auto;/s);
    assert.match(cinematicStyles, /\.app-shell\s*\{[^}]*background-color:\s*#050505;[^}]*background-image:\s*none;/s);
    assert.match(cinematicStyles, /\.core-wrap::before\s*\{[^}]*rgba\(255, 176, 0, \.08\)[\s\S]*transparent 62%/s);
    assert.match(cinematicStyles, /\.app-shell:not\(\[data-environment="command"\]\) \.core-wrap > :not\(#reactor-canvas\)\s*\{\s*display:\s*none;/s);
    assert.match(cinematicStyles, /\.app-shell:not\(\[data-environment="command"\]\) \.center-meta\s*\{\s*visibility:\s*hidden;/s);
    const titaniumStyles = styles.split("/* Dark titanium finish for existing controls and panels */")[1];
    assert.ok(titaniumStyles, "metallic styles should finish the existing interface layer");
    assert.match(titaniumStyles, /--surface-deep:\s*#101010/i);
    assert.match(titaniumStyles, /--surface-bright:\s*rgba\(25, 25, 25, \.96\)/i);
    assert.match(titaniumStyles, /--amber:\s*#FFB000/i);
    assert.match(titaniumStyles, /--white:\s*#E5DFD2/i);
    assert.match(titaniumStyles, /--muted:\s*#8C8578/i);
    assert.match(titaniumStyles, /\.topbar,[\s\S]*\.hud-panel,[\s\S]*\.command-dock,[\s\S]*background-image:[\s\S]*linear-gradient\(135deg, rgba\(229, 223, 210, \.035\)/);
    assert.match(titaniumStyles, /\.app-shell \.side-column > \.hud-panel\s*\{[^}]*background:\s*[\s\S]*linear-gradient\(180deg, rgba\(25, 25, 25, \.96\), rgba\(7, 7, 7, \.98\)\)/);
    assert.match(titaniumStyles, /\.app-shell button:not\(:disabled\):active\s*\{[^}]*transform:\s*translateY\(1px\)/s);
    const compositionStyles = styles.split("/* Integrated dashboard composition and minimal calendar controls */")[1];
    assert.ok(compositionStyles, "composition refinements should be the final dashboard style layer");
    assert.match(compositionStyles, /\.app-shell \.topbar\s*\{[^}]*min-height:\s*clamp\(44px, 5vh, 54px\);[^}]*border:\s*0;[^}]*border-bottom:\s*1px/s);
    assert.match(compositionStyles, /\.app-shell \.side-column > \.hud-panel\s*\{[^}]*border-width:\s*1px;[^}]*padding:\s*clamp\(12px, 1\.1vw, 16px\)/s);
    assert.match(compositionStyles, /\.app-shell \.calendar-title > \.calendar-nav:hover\s*\{[^}]*border:\s*0;[^}]*box-shadow:\s*none;[^}]*text-shadow:/s);
    assert.match(compositionStyles, /\.app-shell \.calendar-grid \.calendar-day\.selected\s*\{[^}]*border:\s*1px solid[^}]*border-radius:\s*4px;/s);
    const navigationStyles = styles.split("/* Keep the top navigation as separate controls on the unbroken black canvas. */")[1];
    assert.ok(navigationStyles, "isolated navigation styles should be the final navigation layer");
    assert.match(navigationStyles, /\.app-shell \.center-stage > \.environment-nav\s*\{[^}]*border:\s*0;[^}]*background:\s*transparent;[^}]*background-image:\s*none;[^}]*box-shadow:\s*none;/s);
    assert.match(navigationStyles, /\.app-shell \.center-stage > \.environment-nav > \.environment-tabs\s*\{[^}]*border:\s*0;[^}]*background:\s*transparent;[^}]*background-image:\s*none;[^}]*box-shadow:\s*none;/s);
    const cornerLayerStyles = styles.split("/* Keep the corner guides above the header without moving or resizing them. */")[1];
    assert.ok(cornerLayerStyles, "corner visibility should be corrected in the final style layer");
    assert.match(cornerLayerStyles, /\.app-shell > \.corner-mark\s*\{\s*z-index:\s*11;/);
    const alignmentAndFridayStyles = styles.split("/* Shared alignment references for the dashboard's outer grid and corner marks. */")[1];
    assert.ok(alignmentAndFridayStyles, "dashboard grid alignment should use shared layout tokens");
    assert.match(alignmentAndFridayStyles, /--dashboard-grid-edge:\s*clamp\(18px, 2vw, 40px\)/);
    assert.match(alignmentAndFridayStyles, /--dashboard-grid-column-gap:\s*clamp\(16px, 1\.5vw, 36px\)/);
    assert.match(alignmentAndFridayStyles, /@media \(min-width: 1700px\)[\s\S]*--dashboard-grid-edge:\s*clamp\(32px, 2\.4vw, 56px\)/);
    assert.match(alignmentAndFridayStyles, /\.app-shell > \.corner-top-left,[\s\S]*left:\s*var\(--dashboard-grid-edge\)/);
    assert.match(alignmentAndFridayStyles, /\.app-shell \.dashboard\s*\{[^}]*column-gap:\s*var\(--dashboard-grid-column-gap\);[^}]*row-gap:\s*var\(--dashboard-grid-row-gap\);/s);
    assert.match(styles, /\.intel-lab-header\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*var\(--intel-library-track\) var\(--intel-viewer-track\) var\(--intel-analysis-track\)/s);
    assert.match(styles, /\.intel-workspace\s*\{[^}]*grid-template-columns:\s*var\(--intel-library-track\) var\(--intel-viewer-track\) var\(--intel-analysis-track\)/s);
    assert.match(styles, /\.intelligence-lab\s*\{[^}]*--intel-library-track:\s*minmax\(0,\s*1fr\);[^}]*--intel-viewer-track:\s*minmax\(0,\s*1fr\);[^}]*--intel-analysis-track:\s*minmax\(0,\s*1fr\);/s);
    assert.match(alignmentAndFridayStyles, /\.app-shell\[data-environment="intelligence"\]\s*\{[^}]*--orange-bright:\s*#43dfff/s);
    assert.match(styles, /\.app-shell\[data-environment="intelligence"\] #intelligence-lab\s*\{\s*margin-top:\s*-36px;/);
    assert.match(alignmentAndFridayStyles, /\.app-shell\[data-environment="intelligence"\] > \.corner-mark::before/);
    assert.match(darkAmberStyles, /Dark Amber core geometry and compact three-zone center layout[\s\S]*\.center-stage \.conversation-panel\s*\{[^}]*max-height:\s*210px;/s);
    assert.match(darkAmberStyles, /\.core-center-label\s*\{[^}]*--core-label-scale:\s*1;[^}]*transform:\s*translate3d\(-50%, -50%, 0\) scale\(var\(--core-label-scale\)\);/s);
    assert.equal(ambientHologramResponse.status, 200);
    const ambientHologramScript = await ambientHologramResponse.text();
    assert.match(ambientHologramScript, /export function createAmbientHologram/);
    assert.doesNotMatch(ambientHologramScript, /createPrecisionReactor|createQuantumCore/);
    assert.equal(retiredCoreResponse.status, 404);
    assert.equal(retiredQuantumCoreResponse.status, 404);
    assert.equal(reactorResponse.status, 200);
    const reactorScript = await reactorResponse.text();
    assert.match(reactorScript, /export function createPrecisionReactor/);
    assert.match(reactorScript, /const activeReactors = new WeakMap\(\)/);
    assert.match(reactorScript, /if \(activeReactors\.has\(canvas\)\)/);
    assert.match(reactorScript, /activeReactors\.delete\(canvas\)/);
    assert.match(reactorScript, /background: 0x050505/);
    assert.match(reactorScript, /amber: 0xFFB000/);
    assert.match(reactorScript, /energyGold: 0xFFB000/);
    assert.match(reactorScript, /champagne: 0xFFF4DC/);
    assert.match(reactorScript, /renderer\.setClearColor\(COLORS\.background, 0\)/);
    assert.match(reactorScript, /new THREE\.PerspectiveCamera/);
    assert.match(reactorScript, /new THREE\.WebGLRenderer/);
    assert.equal((reactorScript.match(/new THREE\.WebGLRenderer\(/g) ?? []).length, 1);
    assert.match(reactorScript, /const CORE_ENERGY_RADIUS = 2\.08/);
    assert.match(reactorScript, /new THREE\.Points\(particleGeometry, particleMaterial\)/);
    assert.match(reactorScript, /new THREE\.ShaderMaterial/);
    assert.match(reactorScript, /const particleCount = lowPower \? 7_200 : 17_000/);
    assert.match(reactorScript, /68\.0 \/ max\(1\.0, -viewPosition\.z\)/);
    assert.match(reactorScript, /uBrightness: \{ value: 0\.94 \}/);
    assert.match(reactorScript, /aSeed/);
    assert.match(reactorScript, /aColor/);
    assert.match(reactorScript, /radialWave/);
    assert.match(reactorScript, /uDispersion/);
    assert.match(reactorScript, /THREE\.AdditiveBlending/);
    assert.doesNotMatch(reactorScript, /earth|globe/i);
    assert.doesNotMatch(reactorScript, /outerHousing|coilLayer|coilCount|housingBolts|coilBoltTransforms/);
    assert.match(reactorScript, /const pulseTween = gsap\.to\(corePulse/);
    assert.doesNotMatch(
      reactorScript,
      /TorusGeometry|IcosahedronGeometry|OctahedronGeometry|EdgesGeometry|LineSegments|InstancedMesh|MeshPhysicalMaterial|wireframe|createOrbitalRing|Math\.random/,
    );
    assert.match(reactorScript, /speaking:\s*\{/);
    assert.match(reactorScript, /error:\s*\{/);
    assert.match(reactorScript, /gsap\.timeline/);
    assert.match(reactorScript, /standby:\s*\{/);
    assert.match(reactorScript, /listening:\s*\{/);
    assert.match(reactorScript, /processing:\s*\{/);
    assert.match(reactorScript, /renderer\.setAnimationLoop/);
    assert.match(reactorScript, /renderer\.setAnimationLoop\(null\)/);
    assert.match(reactorScript, /const centerLabel = appShell\?\.querySelector\("\.core-center-label"\)/);
    assert.match(reactorScript, /const CORE_VISUAL_BOOST = 3/);
    assert.match(reactorScript, /ResizeObserver/);
    assert.match(reactorScript, /const visualScale = \{ value: CORE_VISUAL_BOOST \}/);
    assert.match(reactorScript, /visualScale\.value \/ CORE_VISUAL_BOOST/);
    assert.match(reactorScript, /root\.scale\.setScalar\(visualScale\.value\)/);
    assert.match(reactorScript, /particleGeometry\.dispose\(\)/);
    assert.doesNotMatch(reactorScript, /new THREE\.(?:AxesHelper|GridHelper)\(/);
    assert.match(ambientHologramScript, /new THREE\.TextureLoader\(\)\.load\(\s*"\/assets\/earth_texture\.jpg"/);
    assert.match(ambientHologramScript, /map:\s*earthTexture/);
    const ambientScene = ambientHologramScript.split("export function createAmbientHologram")[1];
    assert.match(ambientScene, /new THREE\.MeshStandardMaterial\(\{\s*map:\s*earthTexture,\s*color:\s*0xD99527,\s*roughness:\s*1,\s*metalness:\s*0,/);
    assert.match(ambientScene, /new THREE\.AmbientLight\(0xD8CCB5, 0\.72\)/);
    assert.match(ambientScene, /new THREE\.DirectionalLight\(0xF0AC38, 2\.1\)/);
    assert.match(ambientScene, /const earthRadius = 1\.7/);
    assert.match(ambientScene, /const targetRect = document\.querySelector\("\.core-wrap"\)\?\.getBoundingClientRect\(\)/);
    assert.match(ambientScene, /const targetDiameter = Math\.min\(targetWidth, targetHeight\) \* 0\.82/);
    assert.match(ambientScene, /camera\.lookAt\(cameraX, cameraY, 0\)/);
    assert.match(ambientHologramScript, /earthMesh\.rotation\.y \+= delta \* rotationSpeed/);
    assert.doesNotMatch(ambientScene, /TorusGeometry|SphereGeometry\(2\.38|AdditiveBlending|orbitGroups|weatherField|networkField|systemField|globe\.position|globe\.scale/);
    assert.match(ambientScene, /scene\.visible = visible/);
    assert.doesNotMatch(ambientHologramScript, /globe\.rotation\.[xy]\s*=/);
    assert.doesNotMatch(ambientHologramScript, /globeShell|innerCore/);
    assert.match(reactorScript, /addEventListener\("wheel", handleWheel, \{ passive: false \}\)/);
    assert.doesNotMatch(ambientHologramScript, /pointermove|setPointerCapture|const panBy/);
    assert.doesNotMatch(ambientHologramScript, /group\.position\.[xy]\s*=/);
    assert.match(styles, /\.right-column \.hud-panel\s*\{[^}]*flex:\s*0 0 auto;/s);
    assert.match(styles, /@media \(max-width: 1000px\)[\s\S]*\.right-column\s*\{[^}]*max-height:\s*none;/s);
    assert.match(styles, /@media \(max-width: 560px\)[\s\S]*\.voice-stop-button\s*\{[^}]*font-size:\s*0;/s);
    assert.equal(appResponse.status, 200);
    assert.match(appResponse.headers.get("content-type"), /javascript/);
    const appScript = await appResponse.text();
    assert.match(appScript, /import \{ createPrecisionReactor \} from "\.\/precision-reactor\.js"/);
    assert.match(appScript, /createPrecisionReactor\(document\.querySelector\("#reactor-canvas"\)\)/);
    assert.doesNotMatch(appScript, /createHolographicCore|quantum-core\.js|#core-canvas/);
    assert.match(appScript, /TASK_RETRY_BASE_MS = 10_000/);
    assert.match(appScript, /TASK_RETRY_MAX_MS = 60_000/);
    assert.match(appScript, /const showCore = nextEnvironment === "command"/);
    assert.match(appScript, /const showGlobe = nextEnvironment === "navigation" \|\| nextEnvironment === "weather"/);
    assert.match(appScript, /setAttribute\("aria-hidden", String\(!showCore\)\)/);
    assert.match(appScript, /nextEnvironment === "navigation" \? 1 : 0\.86/);
    assert.match(appScript, /"neural-processing-panel",\s*"recent-activity-panel",\s*"command-history-panel"/);
    assert.match(appScript, /command:\s*\[[\s\S]*?"calendar-panel",\s*"reminders-panel",\s*"memory-panel",\s*"connectivity-panel"[\s\S]*?"command-history-panel"/);
    assert.match(appScript, /weather:\s*\["weather-panel"\]/);
    assert.match(appScript, /"active-systems-panel",\s*"performance-panel",\s*"automation-panel"/);
    assert.match(appScript, /function renderReminderPanel\(reminders\)/);
    assert.match(appScript, /pendingReminders\s*=\s*reminders[\s\S]*Date\.parse\(left\.dueAt\) - Date\.parse\(right\.dueAt\)/);
    assert.match(appScript, /formatReminderDate\(reminder\.dueAt\)/);
    assert.match(appScript, /sessionCommandHistory\.unshift\(command\)/);
    assert.match(appScript, /item\.textContent = command/);
    assert.match(appScript, /function updateSessionIndicators\(\)/);
    assert.match(appScript, /listening:\s*"CAPTURA"[\s\S]*processing:\s*"ATIVO"[\s\S]*speaking:\s*"RESPOSTA"/);
    assert.match(appScript, /navigator\.onLine/);
    assert.match(appScript, /"#performance-overall"\)\.textContent = "NÃO DISPONÍVEL"/);
    assert.match(appScript, /createInterfaceAtmosphere/);
    assert.match(appScript, /interfaceAtmosphere\?\.setState\(state\)/);
    assert.match(appScript, /interfaceAtmosphere\?\.setEnvironment\(currentEnvironment\)/);
    assert.match(appScript, /TENTAR NOVAMENTE/);
    assert.match(appScript, /key !== "p"/);
    assert.match(appScript, /const fullscreenTarget = app/);
    assert.match(appScript, /mode: aiMode\.value/);
    assert.match(appScript, /const inFlightConversationIds = new Set\(\)/);
    assert.match(appScript, /const requestConversationId = activeConversationId/);
    assert.match(appScript, /conversationId: requestConversationId/);
    assert.match(appScript, /activeConversationId === requestConversationId/);
    assert.match(appScript, /openConversationRequestSequence/);
    assert.match(appScript, /INTERFACE EM ECRÃ INTEIRO · P \/ ESC/);
    assert.match(appScript, /const wasAtBottom = feed\.scrollHeight - feed\.scrollTop <= feed\.clientHeight \+ 1/);
    assert.match(appScript, /void requestWeather\(\)/);
    assert.match(appScript, /navigator\.geolocation\.getCurrentPosition/);
    assert.match(appScript, /if \(wasAtBottom\) feed\.scrollTop = feed\.scrollHeight/);
    assert.match(appScript, /window\.speechSynthesis\.speak\(utterance\)/);
    assert.match(appScript, /void speakJarvisText\(result\.answer\)/);
    assert.match(appScript, /createPresentationBriefing/);
    assert.match(appScript, /enqueueSpeech\(result\.audioUrl\)/);
    assert.match(appScript, /CARREGANDO ÁUDIO FISH AUDIO/);
    assert.match(darkAmberStyles, /\.conversation-panel\s*\{[^}]*min-height:\s*100px;[^}]*max-height:\s*clamp\(110px, 18vh, 190px\);/s);
    assert.match(ambientHologramResponse.headers.get("content-type"), /javascript/);
    assert.equal(threeResponse.status, 200);
    assert.match(threeResponse.headers.get("content-type"), /javascript/);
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

test("serves the J.A.R.V.I.S. chat workspace and its theme stylesheet", async () => {
  await withServer({ env: TEST_ENV }, async (baseUrl) => {
    const [pageResponse, stylesheetResponse] = await Promise.all([
      fetch(baseUrl),
      fetch(`${baseUrl}/css/chat.css`),
    ]);
    assert.equal(pageResponse.status, 200);
    assert.equal(stylesheetResponse.status, 200);
    const page = await pageResponse.text();
    const stylesheet = await stylesheetResponse.text();
    assert.match(page, /J\.A\.R\.V\.I\.S\./);
    assert.match(page, /id="new-conversation"/);
    assert.match(page, /id="sidebar-conversation-list"/);
    assert.match(page, /id="history-search"/);
    assert.match(page, /id="theme-select"/);
    assert.match(page, /id="command-input"[^>]*placeholder="Pergunta qualquer coisa ao J\.A\.R\.V\.I\.S\.\.\."/);
    assert.match(stylesheet, /\.app-shell\[data-view="chat"\]/);
    assert.match(stylesheet, /#app\.app-shell\[data-view="chat"\] \.conversation-panel/);
    assert.doesNotMatch(stylesheet, /\.app-shell\[data-view="systems"\]/);
    assert.match(stylesheet, /\.app-shell\[data-view="chat"\] \.chat-entry\.assistant[\s\S]*border-radius:\s*16px/);
    assert.match(stylesheet, /\.app-shell\[data-view="chat"\] \.chat-entry\.assistant \.chat-content[\s\S]*border:\s*0;[\s\S]*border-radius:\s*0;[\s\S]*padding:\s*0;/);
    assert.match(stylesheet, /\.app-shell\[data-view="chat"\] \.command-form[\s\S]*min-height:\s*92px/);
    assert.match(stylesheet, /\.app-shell\[data-view="chat"\] \.fullscreen-hint[\s\S]*display:\s*none/);
    assert.match(stylesheet, /\.app-shell\[data-view="chat"\] \.mic-button[\s\S]*border-radius:\s*50%/);
    assert.match(stylesheet, /\.app-shell\[data-view="chat"\] \.send-button[\s\S]*border-radius:\s*50%[\s\S]*linear-gradient/);
    assert.match(stylesheet, /\.conversation-panel\s*\{\s*display:\s*flex;\s*width:\s*100%/);
    assert.match(stylesheet, /#app\.app-shell\[data-view="chat"\] \.conversation-panel\s*\{\s*background:\s*var\(--chat-bg\)/);
    assert.match(stylesheet, /\.app-shell\[data-theme="light"\]/);
    assert.match(stylesheet, /@media \(max-width: 760px\)/);
  });
});

test("serves the isolated F.R.I.D.A.Y. 3D intelligence lab", async () => {
  await withServer({}, async (baseUrl) => {
    const [
      pageResponse,
      styleResponse,
      appResponse,
      labResponse,
      loaderResponse,
      dracoLoaderResponse,
      ktx2LoaderResponse,
      orbitControlsResponse,
      skeletonUtilsResponse,
      meshoptDecoderResponse,
      composerResponse,
      ssaoPassResponse,
    ] = await Promise.all([
      fetch(baseUrl),
      fetch(`${baseUrl}/css/interface.css`),
      fetch(`${baseUrl}/js/app.js`),
      fetch(`${baseUrl}/js/intelligence-lab.js`),
      fetch(`${baseUrl}/vendor/three/examples/jsm/loaders/GLTFLoader.js`),
      fetch(`${baseUrl}/vendor/three/examples/jsm/loaders/DRACOLoader.js`),
      fetch(`${baseUrl}/vendor/three/examples/jsm/loaders/KTX2Loader.js`),
      fetch(`${baseUrl}/vendor/three/examples/jsm/controls/OrbitControls.js`),
      fetch(`${baseUrl}/vendor/three/examples/jsm/utils/SkeletonUtils.js`),
      fetch(`${baseUrl}/vendor/three/examples/jsm/libs/meshopt_decoder.module.js`),
      fetch(`${baseUrl}/vendor/three/examples/jsm/postprocessing/EffectComposer.js`),
      fetch(`${baseUrl}/vendor/three/examples/jsm/postprocessing/SSAOPass.js`),
    ]);

    for (const response of [
      pageResponse,
      styleResponse,
      appResponse,
      labResponse,
      loaderResponse,
      dracoLoaderResponse,
      ktx2LoaderResponse,
      orbitControlsResponse,
      skeletonUtilsResponse,
      meshoptDecoderResponse,
      composerResponse,
      ssaoPassResponse,
    ]) {
      assert.equal(response.status, 200);
    }
    assert.match(
      pageResponse.headers.get("content-security-policy"),
      /script-src 'self' 'sha256-9SMvWTcZgwNZHmRAmFtTb\/lia2rn328UzcbSL1NRmso='/,
    );
    assert.match(
      pageResponse.headers.get("content-security-policy"),
      /connect-src 'self' blob: https:\/\/api\.open-meteo\.com/,
    );

    const [page, styles, appScript, labScript] = await Promise.all([
      pageResponse.text(),
      styleResponse.text(),
      appResponse.text(),
      labResponse.text(),
    ]);
    assert.match(page, /id="intelligence-lab"[^>]*hidden/);
    assert.match(page, /type="importmap"[\s\S]*"three": "\/vendor\/three\/build\/three\.module\.js"/);
    assert.match(page, /INTELIGÊNCIA ARTIFICIAL|F\.R\.I\.D\.A\.Y\./);
    assert.doesNotMatch(page, /<svg class="friday-reactor"/);
    assert.match(page, /\/images\/arc-reactor\.png/);
    assert.match(page, /id="intel-model-search"/);
    assert.match(page, /id="intel-category-filter"/);
    assert.match(page, /id="intel-assistant-form"/);
    assert.match(page, /id="intel-voice-toggle"[^>]*aria-pressed="true"/);
    assert.match(page, /Fish Audio próprio quando configurado; sem credenciais, usa voz local/);
    assert.match(page, /id="intelligence-model-import" type="file" accept="\.glb,\.gltf,model\/gltf-binary,model\/gltf\+json" multiple hidden/);
    assert.match(page, /data-intel-action="mode-realistic"/);
    assert.match(page, /data-intel-action="mode-technical"/);
    assert.match(page, /data-intel-action="mode-wireframe"/);
    assert.match(page, /data-intel-action="mode-xray"/);
    assert.match(page, /data-intel-action="mode-exploded"/);
    assert.match(page, /data-intel-action="fullscreen"/);
    assert.match(appScript, /import \{ createIntelligenceLab \} from "\.\/intelligence-lab\.js"/);
    assert.match(appScript, /async function speakJarvisText\(text\)/);
    assert.match(appScript, /fetch\("\/api\/jarvis\/voice"/);
    assert.match(appScript, /else if \(result\.local\) \{\s*void speakJarvisText\(result\.answer\)/);
    assert.match(appScript, /void speakJarvisText\(presentationBriefing\)/);
    assert.match(appScript, /intelligenceLab\?\.setActive\(nextEnvironment === "intelligence"\)/);
    assert.match(appScript, /const activeBrand = currentEnvironment === "intelligence" \? "friday" : "jarvis"/);
    assert.match(appScript, /brandName\.setAttribute\("aria-hidden", String\(brandName\.dataset\.brandName !== activeBrand\)\)/);
    assert.match(appScript, /brandName\.setAttribute\("aria-label", activeBrand === "friday" \? "F\.R\.I\.D\.A\.Y\." : "J\.A\.R\.V\.I\.S\."\)/);
    assert.match(appScript, /centerStage\.setAttribute\("aria-label", "Conversa e sistemas J\.A\.R\.V\.I\.S\."\)/);
    assert.match(labScript, /new THREE\.WebGLRenderer/);
    assert.match(labScript, /new THREE\.Raycaster/);
    assert.match(labScript, /new OrbitControls\(camera, ui\.canvas\)/);
    assert.match(labScript, /new EffectComposer\(renderer\)/);
    assert.match(labScript, /new SSAOPass\(scene, camera, 1, 1\)/);
    assert.match(labScript, /new UnrealBloomPass/);
    assert.match(labScript, /new RoomEnvironment\(\)/);
    assert.match(labScript, /setDRACOLoader\(dracoLoader\)/);
    assert.match(labScript, /setKTX2Loader\(ktx2Loader\)/);
    assert.match(labScript, /setMeshoptDecoder\(MeshoptDecoder\)/);
    assert.match(labScript, /requestAnimationFrame\(frame\)/);
    assert.match(labScript, /modelLoader\.parse\(parseData, "", resolve, reject\)/);
    assert.match(labScript, /100 \* 1024 \* 1024/);
    assert.match(labScript, /manager\.setURLModifier/);
    assert.match(labScript, /available: false/);
    assert.match(labScript, /Este registo não tem um modelo 3D real associado/);
    assert.doesNotMatch(labScript, /new THREE\.(?:Box|Sphere|Cylinder|Torus)Geometry/);
    assert.match(labScript, /O ficheiro não declara materiais disponíveis/);
    assert.match(labScript, /KHR_materials_pbrSpecularGlossiness/);
    assert.match(labScript, /function analyzeModelScene/);
    assert.match(labScript, /function setCameraView/);
    assert.match(labScript, /function isolateSelectedComponent/);
    assert.match(page, /id="intel-technical-summary"/);
    assert.match(page, /id="intel-isolate-component"/);
    assert.match(labScript, /function speakFriday\(message\)/);
    assert.match(labScript, /window\.jarvisSpeechCoordinator\.enqueueFriday\(message, \{/);
    assert.match(labScript, /lang: "pt-PT"/);
    assert.match(labScript, /fetch\("\/api\/friday\/voice"/);
    assert.match(labScript, /enqueueFridayAudio\(/);
    assert.match(appScript, /enqueueFridayAudio\(url, onError\)/);
    assert.match(labScript, /if \(speaker === "F\.R\.I\.D\.A\.Y\."\) speakFriday\(message\)/);
    assert.match(labScript, /window\.jarvisSpeechCoordinator\.cancelFriday\(\)/);
    assert.doesNotMatch(labScript, /window\.speechSynthesis\.(speak|cancel)\(/);
    assert.match(appScript, /window\.jarvisSpeechCoordinator = Object\.freeze\(/);
    assert.match(appScript, /cancelSpeechOwner\(owner\)/);
    assert.match(appScript, /if \(item\.owner !== "friday"\) setAssistantState\("speaking"/);

    const intelligenceStyles = styles.split("/* The blue holographic treatment is restricted to the Intelligence workspace. */")[1];
    assert.ok(intelligenceStyles, "the Intelligence-only visual layer should be present");
    assert.match(intelligenceStyles, /\.app-shell\[data-environment="intelligence"\]/);
    assert.match(intelligenceStyles, /--intel-cyan:\s*#3bd9ff/i);
    assert.match(intelligenceStyles, /\.app-shell\[data-environment="intelligence"\] \.brand-symbol \.arc-reactor-canvas/);
    assert.match(intelligenceStyles, /\.app-shell\[data-environment="intelligence"\] \.brand-symbol \.jarvis-reactor-image\s*\{\s*display:\s*none;/);
    assert.match(intelligenceStyles, /@media \(max-width: 680px\)/);
    assert.match(intelligenceStyles, /@media \(prefers-reduced-motion: reduce\)/);
    const fridayAlignmentStyles = intelligenceStyles.split("/* Shared alignment references for the dashboard's outer grid and corner marks. */")[1];
    assert.ok(fridayAlignmentStyles, "the F.R.I.D.A.Y. theme should include its scoped global-grid integration");
    assert.match(fridayAlignmentStyles, /\.app-shell\[data-environment="intelligence"\] \.side-column > \.hud-panel/);
    assert.match(fridayAlignmentStyles, /\.app-shell\[data-environment="intelligence"\] \.environment-tab\[aria-pressed="true"\]/);
    assert.match(fridayAlignmentStyles, /\.app-shell\[data-environment="intelligence"\] \.topbar/);
    assert.match(fridayAlignmentStyles, /\.app-shell\[data-environment="intelligence"\] \.brand-name \[data-brand-name="friday"\]/);
    assert.match(fridayAlignmentStyles, /\.app-shell\[data-environment="intelligence"\] \.dashboard\s*\{[^}]*grid-template-columns:\s*minmax\(0, 3\.4fr\) minmax\(220px, 1fr\)/);
    assert.match(fridayAlignmentStyles, /\.app-shell\[data-environment="intelligence"\] \.left-column\s*\{\s*display:\s*none;/);
    assert.match(fridayAlignmentStyles, /\.app-shell\[data-environment="intelligence"\] #interface-atmosphere-canvas\s*\{[^}]*hue-rotate\(155deg\)/);
  });
});

test("serves the added anatomy GLB models", async () => {
  await withServer({}, async (baseUrl) => {
    const modelFiles = [
      "ecorche_-_anatomy_study.glb",
      "encefalo_humano.glb",
      "eve3d_sistema_digestivo_humano.glb",
    ];
    const responses = await Promise.all(
      modelFiles.map((fileName) => fetch(`${baseUrl}/models/${fileName}`, { method: "HEAD" })),
    );

    for (const response of responses) {
      assert.equal(response.status, 200);
      assert.ok(Number(response.headers.get("content-length")) > 0);
    }
  });
});

test("J.A.R.V.I.S. Fish Audio route uses its own profile", async () => {
  let receivedSpeech;
  await withServer({
    env: {
      FISH_AUDIO_API_KEY: "jarvis-private-key",
      FISH_AUDIO_VOICE_ID: "jarvis-voice",
      FRIDAY_FISH_AUDIO_API_KEY: "friday-private-key",
      FRIDAY_FISH_AUDIO_VOICE_ID: "friday-voice",
    },
    speech: async (text, settings) => {
      receivedSpeech = { text, settings };
      return "/api/audio/00000000-0000-4000-8000-000000000002";
    },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/jarvis/voice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Resposta local do J.A.R.V.I.S." }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      audioUrl: "/api/audio/00000000-0000-4000-8000-000000000002",
    });
    assert.equal(receivedSpeech.text, "Resposta local do J.A.R.V.I.S.");
    assert.equal(receivedSpeech.settings.fishKey, "jarvis-private-key");
    assert.equal(receivedSpeech.settings.voiceId, "jarvis-voice");
    assert.equal(receivedSpeech.settings.fishModel, "s3-pro-free");
    assert.equal(receivedSpeech.settings.fridayFishKey, "friday-private-key");
  });
});

test("J.A.R.V.I.S. voice route reports missing main profile instead of using F.R.I.D.A.Y. credentials", async () => {
  let speechCalled = false;
  await withServer({
    env: {
      FRIDAY_FISH_AUDIO_API_KEY: "friday-private-key",
      FRIDAY_FISH_AUDIO_VOICE_ID: "friday-voice",
    },
    speech: async () => {
      speechCalled = true;
      return "/api/audio/unexpected";
    },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/jarvis/voice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Resposta local." }),
    });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      configured: false,
      error: "Fish Audio do J.A.R.V.I.S. não está configurado.",
    });
    assert.equal(speechCalled, false);
  });
});

test("F.R.I.D.A.Y. Fish Audio uses separate server credentials", async () => {
  let receivedSpeech;
  await withServer({
    env: {
      FISH_AUDIO_API_KEY: "jarvis-private-key",
      FISH_AUDIO_VOICE_ID: "jarvis-voice",
      FRIDAY_FISH_AUDIO_API_KEY: "friday-private-key",
      FRIDAY_FISH_AUDIO_VOICE_ID: "friday-voice",
      FRIDAY_FISH_AUDIO_MODEL: "friday-model",
    },
    fridaySpeech: async (text, settings) => {
      receivedSpeech = { text, settings };
      return "/api/friday/audio/00000000-0000-4000-8000-000000000001";
    },
  }, async (baseUrl) => {
    const status = await fetch(`${baseUrl}/api/friday/voice`);
    assert.deepEqual(await status.json(), { configured: true });

    const response = await fetch(`${baseUrl}/api/friday/voice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Resposta contextual da F.R.I.D.A.Y." }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      audioUrl: "/api/friday/audio/00000000-0000-4000-8000-000000000001",
    });
    assert.deepEqual(receivedSpeech, {
      text: "Resposta contextual da F.R.I.D.A.Y.",
      settings: {
        fishKey: "friday-private-key",
        voiceId: "friday-voice",
        fishModel: "friday-model",
      },
    });

    const empty = await fetch(`${baseUrl}/api/friday/voice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: " " }),
    });
    assert.equal(empty.status, 400);
    const oversized = await fetch(`${baseUrl}/api/friday/voice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "x".repeat(4001) }),
    });
    assert.equal(oversized.status, 413);
  });
});

test("F.R.I.D.A.Y. synthesis sends its own Fish Audio credentials and audio route", async () => {
  const requests = [];
  await withServer({
    env: {
      FRIDAY_FISH_AUDIO_API_KEY: "friday-private-key",
      FRIDAY_FISH_AUDIO_VOICE_ID: "friday-voice",
      FRIDAY_FISH_AUDIO_MODEL: "friday-model",
    },
    fetcher: async (url, options) => {
      requests.push({ url, options });
      return new Response(Buffer.from("friday-audio"), {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/friday/voice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Resposta privada da F.R.I.D.A.Y." }),
    });
    assert.equal(response.status, 200);
    const { audioUrl } = await response.json();
    assert.match(audioUrl, /^\/api\/friday\/audio\/[\da-f-]{36}$/i);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, "https://api.fish.audio/v1/tts");
    assert.equal(requests[0].options.headers.Authorization, "Bearer friday-private-key");
    assert.equal(requests[0].options.headers.model, "friday-model");
    assert.deepEqual(JSON.parse(requests[0].options.body), {
      text: "Resposta privada da F.R.I.D.A.Y.",
      reference_id: "friday-voice",
      format: "mp3",
    });

    const audio = await fetch(new URL(audioUrl, baseUrl));
    assert.equal(audio.status, 200);
    assert.equal(audio.headers.get("content-type"), "audio/mpeg");
    assert.equal(await audio.text(), "friday-audio");

    const status = await fetch(`${baseUrl}/api/status`);
    const statusText = await status.text();
    assert.doesNotMatch(statusText, /friday-private-key|friday-voice/);
  });
});

test("J.A.R.V.I.S. audio falls back to the local cache when FastAPI returns 404", async () => {
  const requests = [];
  await withServer({
    env: { ...TEST_ENV, JARVIS_FASTAPI_URL: "http://python.local" },
    gemini: async () => "Resposta de teste do J.A.R.V.I.S.",
    fetcher: async (url, options) => {
      requests.push({ url, options });
      if (url === "https://api.fish.audio/v1/tts") {
        return new Response(Buffer.from("jarvis-audio"), {
          status: 200,
          headers: { "Content-Type": "audio/mpeg" },
        });
      }
      if (url.startsWith("http://python.local/api/audio/")) {
        return new Response(JSON.stringify({ detail: "Not Found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }
      throw new Error(`URL inesperada: ${url}`);
    },
  }, async (baseUrl) => {
    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Faz um teste breve de voz.", mode: "turbo" }),
    });
    assert.equal(chat.status, 200);
    const result = await chat.json();
    assert.equal(result.audioUrl?.startsWith("/api/audio/"), true);

    const audio = await fetch(new URL(result.audioUrl, baseUrl));
    assert.equal(audio.status, 200);
    assert.equal(audio.headers.get("content-type"), "audio/mpeg");
    assert.equal(await audio.text(), "jarvis-audio");
    assert.equal(requests[0].options.headers.Authorization, `Bearer ${TEST_ENV.FISH_AUDIO_API_KEY}`);
    assert.equal(
      JSON.parse(requests[0].options.body).reference_id,
      TEST_ENV.FISH_AUDIO_VOICE_ID,
    );
    assert.equal(requests[1].url.startsWith("http://python.local/api/audio/"), true);
  });
});

test("F.R.I.D.A.Y. voice reports missing dedicated credentials", async () => {
  let speechCalled = false;
  await withServer({
    env: {},
    fridaySpeech: async () => {
      speechCalled = true;
      return "/api/friday/audio/unexpected";
    },
  }, async (baseUrl) => {
    const status = await fetch(`${baseUrl}/api/friday/voice`);
    assert.deepEqual(await status.json(), { configured: false });

    const response = await fetch(`${baseUrl}/api/friday/voice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Resposta de teste." }),
    });
    assert.equal(response.status, 503);
    assert.equal(speechCalled, false);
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

test("conversation workspace keeps separate histories and can clear one conversation", async () => {
  const requests = [];
  await withServer({
    env: TEST_ENV,
    gemini: async (message, history) => {
      requests.push({ message, history });
      return `Resposta a ${message}`;
    },
    speech: async () => "/api/audio/context-test",
  }, async (baseUrl) => {
    const firstCreated = await fetch(`${baseUrl}/api/conversations`, { method: "POST" });
    const firstConversation = (await firstCreated.json()).conversation;
    const secondCreated = await fetch(`${baseUrl}/api/conversations`, { method: "POST" });
    const secondConversation = (await secondCreated.json()).conversation;
    assert.equal(firstCreated.status, 201);
    assert.equal(secondCreated.status, 201);

    const send = async (conversationId, message) => fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, mode: "turbo", conversationId }),
    });

    const firstResponse = await send(firstConversation.id, "Primeira conversa");
    assert.equal(firstResponse.status, 200);
    assert.equal((await firstResponse.json()).conversationId, firstConversation.id);
    await send(firstConversation.id, "Continua aqui");
    await send(secondConversation.id, "Outra conversa");

    assert.deepEqual(requests.map(({ history }) => history.length), [0, 2, 0]);
    const loaded = await fetch(`${baseUrl}/api/conversations/${firstConversation.id}`);
    const loadedConversation = (await loaded.json()).conversation;
    assert.equal(loadedConversation.title, "Primeira conversa");
    assert.deepEqual(
      loadedConversation.messages.map(({ role }) => role),
      ["user", "assistant", "user", "assistant"],
    );

    const cleared = await fetch(
      `${baseUrl}/api/conversations/${firstConversation.id}/reset`,
      { method: "POST" },
    );
    assert.deepEqual(await cleared.json(), { cleared: true });
    const afterClear = await fetch(`${baseUrl}/api/conversations/${firstConversation.id}`);
    assert.deepEqual((await afterClear.json()).conversation.messages, []);

    const missing = await fetch(`${baseUrl}/api/conversations/not-a-conversation`);
    assert.equal(missing.status, 404);
  });
});
