import { createHolographicCore } from "./core.js";

const app = document.querySelector("#app");
const feed = document.querySelector("#conversation-feed");
const commandForm = document.querySelector("#command-form");
const commandInput = document.querySelector("#command-input");
const sendButton = document.querySelector("#send-button");
const microphoneButton = document.querySelector("#microphone-button");
const voiceStatus = document.querySelector("#voice-status-label");
const voiceStatusText = document.querySelector("#voice-status-text");
const privacyModal = document.querySelector("#privacy-modal");
const notificationList = document.querySelector("#notification-list");
const notificationCount = document.querySelector("#notification-count");
const startedAt = Date.now();

let holographicCore;
let currentState = "standby";
let messageCount = 0;
let weatherLookupPending = false;
let recognition = null;
let notificationTotal = 1;

const weatherDescriptions = {
  0: "CÉU LIMPO",
  1: "MAJORITARIAMENTE LIMPO",
  2: "PARCIALMENTE NUBLADO",
  3: "NUBLADO",
  45: "NEVOEIRO",
  48: "NEVOEIRO GELADO",
  51: "GAROA LEVE",
  53: "GAROA MODERADA",
  55: "GAROA DENSA",
  61: "CHUVA LEVE",
  63: "CHUVA MODERADA",
  65: "CHUVA FORTE",
  71: "NEVE LEVE",
  73: "NEVE MODERADA",
  75: "NEVE FORTE",
  80: "PANCADAS LEVES",
  81: "PANCADAS MODERADAS",
  82: "PANCADAS FORTES",
  95: "TROVOADA",
  96: "TROVOADA / GRANIZO",
  99: "TROVOADA INTENSA",
};

function setAssistantState(state, description = "") {
  currentState = state;
  app.classList.remove(
    "state-standby",
    "state-listening",
    "state-processing",
    "state-speaking",
    "state-error",
  );
  app.classList.add(`state-${state}`);
  document.querySelector("#assistant-state").textContent = state.toUpperCase();
  document.querySelector("#state-subtitle").textContent =
    description || {
      standby: "Aguardando comando",
      listening: "Capturando fala — Web Speech API",
      processing: "Consultando modelo configurado",
      speaking: "Reproduzindo resposta Fish Audio",
      error: "Verifique o aviso de sessão",
    }[state];
  document.querySelector("#energy-readout").textContent =
    {
      standby: "NOMINAL",
      listening: "OUVINDO",
      processing: "PROCESSANDO",
      speaking: "RESPONDENDO",
      error: "ATENÇÃO",
    }[state];
  holographicCore?.setState(state);
}

function updateClock() {
  const now = new Date();
  const time = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const hourMinute = time
    .filter((part) => part.type === "hour" || part.type === "minute")
    .map((part) => part.value)
    .join(":");
  const seconds = time.find((part) => part.type === "second")?.value ?? "--";
  document.querySelector("#clock-time").innerHTML =
    `${hourMinute}<span>:${seconds}</span>`;
  document.querySelector("#clock-date").textContent =
    new Intl.DateTimeFormat("pt-BR", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    })
      .format(now)
      .toUpperCase();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "LOCAL";
  document.querySelector("#clock-timezone").textContent = timezone.toUpperCase();
  document.querySelector("#timezone-label").textContent = timezone.toUpperCase();

  const elapsedSeconds = Math.floor((Date.now() - startedAt) / 1000);
  const hours = String(Math.floor(elapsedSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((elapsedSeconds % 3600) / 60)).padStart(2, "0");
  const secondsUptime = String(elapsedSeconds % 60).padStart(2, "0");
  document.querySelector("#uptime-clock").textContent =
    `SYS ${hours}:${minutes}:${secondsUptime}`;
}

function renderCalendar() {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  document.querySelector("#calendar-month").textContent =
    new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(today).toUpperCase();
  document.querySelector("#calendar-year").textContent = String(year);
  const grid = document.querySelector("#calendar-grid");
  grid.replaceChildren();
  ["D", "S", "T", "Q", "Q", "S", "S"].forEach((name, index) => {
    const weekday = document.createElement("span");
    weekday.className = "calendar-day-name";
    weekday.textContent = name;
    weekday.setAttribute("aria-label", ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][index]);
    grid.append(weekday);
  });
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let index = 0; index < firstDay; index += 1) {
    const empty = document.createElement("span");
    empty.className = "calendar-day empty";
    empty.setAttribute("aria-hidden", "true");
    grid.append(empty);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const cell = document.createElement("span");
    cell.className = `calendar-day${day === today.getDate() ? " today" : ""}`;
    cell.textContent = String(day);
    if (day === today.getDate()) cell.setAttribute("aria-current", "date");
    grid.append(cell);
  }
}

function initializeTelemetry() {
  const waveform = document.querySelector("#waveform");
  for (let index = 0; index < 58; index += 1) {
    const bar = document.createElement("i");
    const height = 16 + Math.round(Math.random() * 78);
    bar.style.setProperty("--bar-height", `${height}%`);
    bar.style.setProperty("--wave-max", `${0.28 + Math.random() * 0.72}`);
    bar.style.setProperty("--wave-speed", `${0.36 + Math.random() * 0.9}s`);
    bar.style.setProperty("--wave-delay", `${Math.random() * -1.5}s`);
    waveform.append(bar);
  }
}

function setTelemetryActive(active) {
  document.querySelector("#waveform").classList.toggle("is-active", active);
  document.querySelector("#telemetry-level").textContent = active ? "FLUXO ATIVO" : "NOMINAL";
}

function setDiagnostic(elementId, status, label) {
  const element = document.querySelector(`#${elementId}`);
  const led = element.querySelector(".diagnostic-led");
  led.className = `diagnostic-led ${status}`;
  element.lastChild.textContent = ` ${label}`;
}

function setServerStatus(label, status) {
  document.querySelector("#top-connection").textContent = label;
  const indicator = document.querySelector("#connection-indicator");
  indicator.classList.remove("is-checking", "is-ready", "is-warning", "is-error");
  indicator.classList.add(`is-${status}`);
}

function pushNotification(title, message, kind = "normal") {
  const item = document.createElement("div");
  item.className = "notification-item";
  const dot = document.createElement("i");
  dot.className = "notification-dot";
  if (kind === "error") dot.style.background = "var(--red)";
  const content = document.createElement("div");
  const heading = document.createElement("strong");
  heading.textContent = title;
  const body = document.createElement("span");
  body.textContent = message;
  const time = document.createElement("time");
  time.textContent = "AGORA";
  content.append(heading, body, time);
  item.append(dot, content);
  notificationList.prepend(item);
  while (notificationList.children.length > 4) {
    notificationList.lastElementChild.remove();
  }
  notificationTotal += 1;
  notificationCount.textContent = String(notificationTotal).padStart(2, "0");
}

function addEntry(speaker, text, { audioUrl = null, isError = false } = {}) {
  const empty = feed.querySelector(".empty-state");
  empty?.remove();
  const entry = document.createElement("article");
  const isUser = speaker === "VOCÊ";
  entry.className = `chat-entry ${isUser ? "user" : "assistant"}${isError ? " error-entry" : ""}`;
  const label = document.createElement("span");
  label.className = "chat-speaker";
  label.textContent = isError ? "AVISO DO SISTEMA" : speaker;
  const content = document.createElement("p");
  content.textContent = text;
  const timestamp = document.createElement("time");
  timestamp.textContent = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
  entry.append(label, content, timestamp);

  if (audioUrl) {
    const player = document.createElement("audio");
    player.className = "chat-audio";
    player.controls = true;
    player.autoplay = true;
    player.src = audioUrl;
    player.addEventListener("play", () => {
      setAssistantState("speaking");
      setTelemetryActive(true);
    });
    player.addEventListener("ended", () => {
      setAssistantState("standby");
      setTelemetryActive(false);
    });
    player.addEventListener("error", () => {
      setAssistantState("error", "Não foi possível reproduzir o áudio");
      setTelemetryActive(false);
      pushNotification("ÁUDIO INDISPONÍVEL", "Não foi possível reproduzir esta fala.", "error");
    });
    entry.append(player);
  }
  feed.append(entry);
  feed.scrollTop = feed.scrollHeight;
  if (!isError) {
    messageCount += 1;
    document.querySelector("#message-count").textContent =
      `${String(messageCount).padStart(2, "0")} / VOLÁTIL`;
  }
  return entry;
}

function addThinkingIndicator() {
  const entry = document.createElement("div");
  entry.className = "thinking-indicator";
  entry.innerHTML = "<i></i><span>PROCESSANDO SOLICITAÇÃO</span>";
  feed.append(entry);
  feed.scrollTop = feed.scrollHeight;
  return entry;
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.querySelector("#toast-region").append(toast);
  window.setTimeout(() => toast.remove(), 6500);
}

async function loadSystemStatus() {
  try {
    const response = await fetch("/api/status", { cache: "no-store" });
    if (!response.ok) throw new Error("Status do backend indisponível.");
    const status = await response.json();

    document.querySelector("#ai-provider").textContent =
      (status.ai.provider || "Gemini").toUpperCase();
    document.querySelector("#ai-model").textContent = status.ai.model.toUpperCase();
    const aiStatus = document.querySelector("#ai-status");
    aiStatus.textContent = status.ai.configured ? "CONFIGURADO" : "OFFLINE";
    aiStatus.className = `module-status ${status.ai.configured ? "ready" : "unavailable"}`;
    document.querySelector("#ai-orb").classList.toggle("configured", status.ai.configured);

    document.querySelector("#voice-model").textContent = status.voice.model.toUpperCase();
    const voiceStatus = document.querySelector("#voice-status");
    voiceStatus.textContent = status.voice.configured ? "CONFIGURADO" : "OFFLINE";
    voiceStatus.className = `module-status ${status.voice.configured ? "ready" : "unavailable"}`;
    document.querySelector("#voice-orb").classList.toggle("configured", status.voice.configured);
    document.querySelector("#voice-toggle").disabled = !status.voice.configured;
    document.querySelector("#provider-note").textContent = status.ai.configured
      ? "Credenciais presentes no servidor; conexão real será verificada ao enviar um comando."
      : "IA não configurada. O assistente não simula respostas quando o serviço está indisponível.";

    if (status.ai.configured) {
      setServerStatus("SERVIDOR ATIVO · IA CONFIGURADA", "ready");
      setDiagnostic("network-diagnostic", "ok", "SERVIDOR LOCAL");
    } else {
      setServerStatus("IA NÃO CONFIGURADA", "warning");
      setDiagnostic("network-diagnostic", "warn", "SEM CREDENCIAIS");
      pushNotification("GEMINI NÃO CONFIGURADO", "Configure a API no arquivo .env.", "error");
    }
  } catch (error) {
    setServerStatus("SERVIDOR INDISPONÍVEL", "error");
    setDiagnostic("network-diagnostic", "error", "SEM CONEXÃO");
    document.querySelector("#provider-note").textContent = "Servidor local não respondeu; a IA não está disponível.";
    for (const id of ["ai-status", "voice-status"]) {
      const status = document.querySelector(`#${id}`);
      status.textContent = "SEM RESPOSTA";
      status.className = "module-status unavailable";
    }
    document.querySelector("#ai-orb").classList.remove("configured");
    document.querySelector("#voice-orb").classList.remove("configured");
    document.querySelector("#voice-toggle").disabled = true;
    showToast(error.message);
  }
}

async function submitCommand(message) {
  const userMessage = message.trim();
  if (!userMessage || sendButton.disabled) return;
  addEntry("VOCÊ", userMessage);
  commandInput.value = "";
  sendButton.disabled = true;
  setAssistantState("processing");
  setTelemetryActive(true);
  setServerStatus("SOLICITAÇÃO EM CURSO", "checking");
  const thinking = addThinkingIndicator();

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: userMessage,
        voice: document.querySelector("#voice-toggle").checked,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Falha HTTP ${response.status}`);
    const assistantEntry = addEntry("J.A.R.V.I.S.", result.answer, {
      audioUrl: result.audioUrl,
    });
    setDiagnostic("network-diagnostic", "ok", "RESPOSTA RECEBIDA");
    setServerStatus("RESPOSTA RECEBIDA", "ready");
    pushNotification("RESPOSTA RECEBIDA", "Solicitação processada nesta sessão.", "normal");
    if (result.voiceError) {
      showToast(result.voiceError);
      pushNotification("SÍNTESE INDISPONÍVEL", result.voiceError, "error");
    }
    if (result.audioUrl) {
      const player = assistantEntry.querySelector("audio");
      setAssistantState("speaking");
      setTelemetryActive(true);
      void player.play().catch(() => {
        setAssistantState("standby", "Resposta pronta — use o controle de áudio");
        setTelemetryActive(false);
        showToast("A reprodução automática foi bloqueada. Pressione reproduzir no player.");
      });
    } else {
      setAssistantState("standby");
      setTelemetryActive(false);
    }
  } catch (error) {
    addEntry("SISTEMA", error.message, { isError: true });
    setAssistantState("error");
    setTelemetryActive(false);
    setServerStatus("SERVIÇO INDISPONÍVEL", "error");
    setDiagnostic("network-diagnostic", "error", "REQUISIÇÃO FALHOU");
    pushNotification("SERVIÇO INDISPONÍVEL", error.message, "error");
    showToast(error.message);
    window.setTimeout(() => {
      if (currentState === "error") setAssistantState("standby");
    }, 3500);
  } finally {
    thinking.remove();
    sendButton.disabled = false;
    commandInput.focus();
  }
}

function initializeSpeechRecognition() {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    microphoneButton.disabled = true;
    microphoneButton.title = "Reconhecimento de fala não é suportado neste navegador.";
    setDiagnostic("mic-diagnostic", "warn", "NÃO SUPORTADO");
    document.querySelector("#voice-status-text").textContent = "RECONHECIMENTO INDISPONÍVEL";
    return;
  }
  setDiagnostic("mic-diagnostic", "ok", "DISPONÍVEL");
  recognition = new SpeechRecognition();
  recognition.lang = "pt-BR";
  recognition.interimResults = true;
  recognition.continuous = false;

  recognition.onstart = () => {
    microphoneButton.classList.add("listening");
    microphoneButton.setAttribute("aria-pressed", "true");
    microphoneButton.setAttribute("aria-label", "Parar reconhecimento de voz");
    voiceStatus.classList.add("listening");
    voiceStatusText.textContent = "OUVINDO — PT-BR";
    setAssistantState("listening");
    setTelemetryActive(true);
    setDiagnostic("mic-diagnostic", "ok", "CAPTANDO");
  };
  recognition.onresult = (event) => {
    let transcript = "";
    let finalTranscript = "";
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      transcript += result[0].transcript;
      if (result.isFinal) finalTranscript += result[0].transcript;
    }
    commandInput.value = transcript.trim();
    if (finalTranscript.trim()) {
      recognition.stop();
      commandForm.requestSubmit();
    }
  };
  recognition.onerror = (event) => {
    const message = event.error === "not-allowed"
      ? "Permita o acesso ao microfone nas permissões do navegador."
      : `Reconhecimento de fala falhou: ${event.error}.`;
    showToast(message);
    pushNotification("MICROFONE", message, "error");
    setDiagnostic("mic-diagnostic", "error", "ERRO DE ACESSO");
    setAssistantState("error", "Reconhecimento de fala indisponível");
    window.setTimeout(() => {
      if (currentState === "error") setAssistantState("standby");
    }, 3500);
  };
  recognition.onend = () => {
    microphoneButton.classList.remove("listening");
    microphoneButton.setAttribute("aria-pressed", "false");
    microphoneButton.setAttribute("aria-label", "Iniciar reconhecimento de voz");
    voiceStatus.classList.remove("listening");
    voiceStatusText.textContent = "ENTRADA DE TEXTO ATIVA";
    setTelemetryActive(false);
    if (currentState !== "error") setDiagnostic("mic-diagnostic", "ok", "DISPONÍVEL");
    if (currentState === "listening") setAssistantState("standby");
  };
}

function renderWeather(current, daily, place) {
  document.querySelector("#weather-value").textContent =
    `${Math.round(current.temperature_2m)}°`;
  document.querySelector("#weather-condition").textContent =
    weatherDescriptions[current.weather_code] ?? "CONDIÇÃO ATUAL";
  document.querySelector("#weather-place").textContent = place;
  document.querySelector("#weather-humidity").textContent =
    `${current.relative_humidity_2m}%`;
  document.querySelector("#weather-wind").textContent =
    `${Math.round(current.wind_speed_10m)} km/h`;
  document.querySelector("#weather-range").textContent =
    `${Math.round(daily.temperature_2m_max[0])}° / ${Math.round(daily.temperature_2m_min[0])}°`;
}

async function lookupWeather(latitude, longitude) {
  if (weatherLookupPending) return;
  weatherLookupPending = true;
  const button = document.querySelector("#weather-request");
  const place = document.querySelector("#weather-place");
  button.disabled = true;
  button.firstChild.textContent = "CONSULTANDO OPEN-METEO...";
  try {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
      daily: "temperature_2m_max,temperature_2m_min",
      timezone: "auto",
    });
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
    if (!response.ok) throw new Error(`Open-Meteo respondeu HTTP ${response.status}.`);
    const result = await response.json();
    if (!result.current || !result.daily) {
      throw new Error("A previsão não veio na resposta do serviço.");
    }
    const approximatePlace = `${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°`;
    renderWeather(result.current, result.daily, approximatePlace);
    document.querySelector("#clock-timezone").textContent =
      (result.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone).toUpperCase();
    pushNotification("METEOROLOGIA ATUALIZADA", "Consulta autorizada ao Open-Meteo.");
  } catch (error) {
    place.textContent = "Consulta indisponível";
    showToast(error.message);
    pushNotification("METEOROLOGIA", error.message, "error");
  } finally {
    weatherLookupPending = false;
    button.disabled = false;
    button.firstChild.textContent = "CONSULTAR COM LOCALIZAÇÃO ";
  }
}

function requestWeather() {
  if (!navigator.geolocation) {
    showToast("Este navegador não oferece geolocalização.");
    return;
  }
  const place = document.querySelector("#weather-place");
  place.textContent = "Aguardando autorização do navegador...";
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => lookupWeather(coords.latitude, coords.longitude),
    (error) => {
      place.textContent = "Localização não autorizada";
      const message = error.code === error.PERMISSION_DENIED
        ? "Localização não autorizada. Nenhuma coordenada foi enviada."
        : "Não foi possível obter sua localização.";
      showToast(message);
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
  );
}

function setupPrivacyDialog() {
  const openButton = document.querySelector("#privacy-open");
  const closeButtons = document.querySelectorAll("[data-close-privacy]");
  const closeDialog = () => {
    privacyModal.hidden = true;
    openButton.focus();
  };
  openButton.addEventListener("click", () => {
    privacyModal.hidden = false;
    privacyModal.querySelector(".modal-close").focus();
  });
  closeButtons.forEach((button) => button.addEventListener("click", closeDialog));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !privacyModal.hidden) closeDialog();
  });
}

function initializeBootSequence() {
  const bootScreen = document.querySelector("#boot-screen");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.setTimeout(() => {
    app.classList.remove("is-booting");
    bootScreen.classList.add("is-complete");
    bootScreen.addEventListener("transitionend", () => bootScreen.remove(), { once: true });
  }, reducedMotion ? 30 : 1700);
}

function initializeCore() {
  try {
    holographicCore = createHolographicCore(document.querySelector("#core-canvas"));
  } catch (error) {
    document.querySelector("#core-canvas").hidden = true;
    document.querySelector(".core-center-name").textContent = "CORE OFFLINE";
    setAssistantState("error", "Renderização 3D indisponível neste navegador");
    showToast(`Three.js não conseguiu iniciar: ${error.message}`);
  }
}

commandForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void submitCommand(commandInput.value);
});

microphoneButton.addEventListener("click", () => {
  if (!recognition) return;
  try {
    if (microphoneButton.classList.contains("listening")) {
      recognition.stop();
    } else {
      recognition.start();
    }
  } catch (error) {
    showToast(`Não foi possível iniciar o microfone: ${error.message}`);
  }
});

document.querySelector("#weather-request").addEventListener("click", requestWeather);

document.querySelector("#voice-toggle").addEventListener("change", (event) => {
  if (event.target.checked) {
    pushNotification("VOZ DE SAÍDA ATIVADA", "Texto das respostas será enviado à Fish Audio.");
  }
});

document.querySelector("#clear-conversation").addEventListener("click", async () => {
  try {
    const response = await fetch("/api/reset", { method: "POST" });
    if (!response.ok) throw new Error("Servidor não confirmou a limpeza da conversa.");
    feed.replaceChildren();
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Contexto apagado da memória desta sessão.";
    feed.append(empty);
    messageCount = 0;
    document.querySelector("#message-count").textContent = "00 / VOLÁTIL";
    pushNotification("CONTEXTO LIMPO", "Histórico apagado da memória da sessão.");
  } catch (error) {
    showToast(error.message);
  }
});

initializeCore();
initializeTelemetry();
initializeSpeechRecognition();
renderCalendar();
updateClock();
window.setInterval(updateClock, 1000);
setupPrivacyDialog();
initializeBootSequence();
void loadSystemStatus();
