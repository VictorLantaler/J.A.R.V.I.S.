import { gsap } from "/vendor/gsap/index.js";
import { createAmbientHologram } from "./ambient-hologram.js";
import { createInterfaceAtmosphere } from "./interface-atmosphere.js";
import { createIntelligenceLab } from "./intelligence-lab.js";
import { createPrecisionReactor } from "./precision-reactor.js";

const app = document.querySelector("#app");
const feed = document.querySelector("#conversation-feed");
const commandForm = document.querySelector("#command-form");
const commandInput = document.querySelector("#command-input");
const aiMode = document.querySelector("#ai-mode");
const sendButton = document.querySelector("#send-button");
const sidebarConversationList = document.querySelector("#sidebar-conversation-list");
const systemsButton = document.querySelector("#view-systems");
const systemsBackdrop = document.querySelector("#systems-backdrop");
const systemsCloseButton = document.querySelector("#systems-close");
const historySearch = document.querySelector("#history-search");
const settingsModal = document.querySelector("#settings-modal");
const themeSelect = document.querySelector("#theme-select");
const profileNameInput = document.querySelector("#profile-name");
const microphoneButton = document.querySelector("#microphone-button");
const voiceStatus = document.querySelector("#voice-status-label");
const voiceStatusText = document.querySelector("#voice-status-text");
const voiceStopButton = document.querySelector("#voice-stop-button");
const privacyModal = document.querySelector("#privacy-modal");
const notificationList = document.querySelector("#notification-list");
const notificationCount = document.querySelector("#notification-count");
const notificationToggle = document.querySelector("#notifications-toggle");
const notificationToggleCount = document.querySelector("#notification-toggle-count");
const brandName = document.querySelector(".brand-name");
const centerStage = document.querySelector(".center-stage");
const environmentTabs = document.querySelectorAll("[data-environment-target]");
const brandNames = document.querySelectorAll("[data-brand-name]");
const environmentPanels = document.querySelectorAll(".side-column .hud-panel");
const atmosphereCanvas = document.querySelector("#interface-atmosphere-canvas");
const ambientCanvas = document.querySelector("#ambient-canvas");
const taskCreateForm = document.querySelector("#task-create-form");
const taskAction = document.querySelector("#task-action");
const taskPayload = document.querySelector("#task-payload");
const taskList = document.querySelector("#task-list");
const taskHistory = document.querySelector("#task-history");
const taskServiceStatus = document.querySelector("#task-service-status");
const presentationSpeakButton = document.querySelector("#presentation-speak");
const startedAt = Date.now();
const LISBON_TIME_ZONE = "Europe/Lisbon";

let precisionReactor;
let ambientHologram;
let interfaceAtmosphere;
let intelligenceLab;
let currentState = "standby";
let currentEnvironment = "command";
let notificationsOpen = false;
let messageCount = 0;
let weatherLookupPending = false;
let weatherCoordinates = null;
let recognition = null;
let notificationTotal = 1;
let taskRefreshInFlight = false;
let taskRetryCount = 0;
let taskRetryAt = 0;
const TASK_RETRY_BASE_MS = 10_000;
const TASK_RETRY_MAX_MS = 60_000;
let reminderRefreshInFlight = false;
let reminderErrorReported = false;
let activeAudio = null;
let activeSpeechItem = null;
let activeNativeSpeech = null;
let activeNativeSpeechItem = null;
let jarvisSpeechRequest = null;
let speechStartTimer = null;
let presentationBriefing = "";
const speechQueue = [];
const sessionCommandHistory = [];
const conversationList = [];
let activeConversationId = "default";
const inFlightConversationIds = new Set();
let openConversationRequestSequence = 0;
const taskActionLabels = {
  research_fetch: "PESQUISAR URL",
  system_status: "ESTADO DO SISTEMA",
  system_processes: "PROCESSOS DO SISTEMA",
  memory_export: "EXPORTAR CONVERSA",
};
const taskStatusLabels = {
  pending: "PENDENTE",
  approved: "APROVADA",
  running: "EM EXECUÇÃO",
  completed: "CONCLUÍDA",
  failed: "ERRO",
  cancelled: "CANCELADA",
};
let currentLisbonDate = getLisbonDate();
let selectedCalendarDate = dateKey(currentLisbonDate);
let displayedCalendarMonth = new Date(Date.UTC(currentLisbonDate.year, currentLisbonDate.month - 1, 1));

const ENVIRONMENT_PANELS = {
  command: [
    "clock-panel",
    "calendar-panel",
    "reminders-panel",
    "memory-panel",
    "connectivity-panel",
    "identity-panel",
    "neural-processing-panel",
    "recent-activity-panel",
    "command-history-panel",
  ],
  weather: ["weather-panel"],
  intelligence: [
    "intelligence-panel",
    "diagnostics-panel",
    "intelligent-memory-panel",
    "learning-panel",
    "contextual-analysis-panel",
    "connectivity-panel",
    "security-panel",
  ],
  system: [
    "system-monitor-panel",
    "memory-panel",
    "task-manager-panel",
    "active-systems-panel",
    "performance-panel",
    "automation-panel",
  ],
  navigation: ["navigation-panel"],
};

function getLisbonDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: LISBON_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    month: Number(parts.find((part) => part.type === "month")?.value),
    day: Number(parts.find((part) => part.type === "day")?.value),
  };
}

function dateKey({ year, month, day }) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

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
      speaking: "Reproduzindo resposta",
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
  precisionReactor?.setState(state);
  interfaceAtmosphere?.setState(state);
  const activeOperation = state === "processing" ? "01 EM EXECUÇÃO" : "00 EM EXECUÇÃO";
  document.querySelector("#neural-state").textContent = state.toUpperCase();
  document.querySelector("#neural-live-status").textContent = {
    standby: "ESPERA",
    listening: "CAPTURA",
    processing: "ATIVO",
    speaking: "RESPOSTA",
    error: "ATENÇÃO",
  }[state];
  document.querySelector("#neural-operations").textContent = activeOperation;
  document.querySelector("#recent-operation").textContent = state.toUpperCase();
  document.querySelector("#recent-event").textContent = `ESTADO → ${state.toUpperCase()}`;
  document.querySelector("#contextual-operation").textContent = state.toUpperCase();
}

function updateSessionIndicators() {
  const count = String(messageCount).padStart(2, "0");
  document.querySelector("#intelligent-memory-count").textContent = count;
  document.querySelector("#intelligent-memory-state").textContent =
    messageCount ? "ATIVA" : "VAZIA";
  document.querySelector("#contextual-message-count").textContent = `${count} / VOLÁTIL`;
  document.querySelector("#contextual-mode").textContent =
    aiMode.selectedOptions[0]?.textContent.trim() || "N/D";
}

function renderCommandHistory() {
  const list = document.querySelector("#command-history-list");
  list.replaceChildren();
  if (!sessionCommandHistory.length) {
    const empty = document.createElement("li");
    empty.className = "session-list-empty";
    empty.textContent = "NENHUM COMANDO NESTA SESSÃO";
    list.append(empty);
    return;
  }
  sessionCommandHistory.forEach((command) => {
    const item = document.createElement("li");
    item.textContent = command;
    list.append(item);
  });
}

function recordSessionCommand(command) {
  sessionCommandHistory.unshift(command);
  sessionCommandHistory.length = Math.min(sessionCommandHistory.length, 4);
  renderCommandHistory();
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, { cache: "no-store", ...options });
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error("O servidor devolveu uma resposta inválida.");
  }
  if (!response.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : body?.detail?.message;
    throw new Error(body?.error || detail || `Falha HTTP ${response.status}`);
  }
  return body;
}

function renderSidebarConversations() {
  const search = historySearch.value.trim().toLocaleLowerCase("pt-PT");
  const visible = conversationList
    .filter((conversation) => conversation.messageCount > 0)
    .filter((conversation) => (
      !search
      || `${conversation.title} ${conversation.preview}`.toLocaleLowerCase("pt-PT").includes(search)
    ));
  sidebarConversationList.replaceChildren();
  if (!visible.length) {
    const empty = document.createElement("p");
    empty.className = "sidebar-empty";
    empty.textContent = search
      ? "Não foram encontradas conversas."
      : "As conversas desta sessão aparecerão aqui.";
    sidebarConversationList.append(empty);
    return;
  }
  for (const conversation of visible) {
    const item = document.createElement("button");
    item.className = "sidebar-conversation-item";
    item.type = "button";
    item.setAttribute("aria-current", conversation.id === activeConversationId ? "page" : "false");
    item.title = conversation.title;
    const title = document.createElement("strong");
    title.textContent = conversation.title;
    const preview = document.createElement("span");
    preview.textContent = conversation.preview;
    item.append(title, preview);
    item.addEventListener("click", () => {
      void openConversation(conversation.id);
      setSidebarOpen(false);
    });
    sidebarConversationList.append(item);
  }
}

async function refreshConversationList() {
  const result = await requestJson("/api/conversations");
  if (!Array.isArray(result.conversations)) {
    throw new Error("O servidor não devolveu a lista de conversas.");
  }
  conversationList.splice(0, conversationList.length, ...result.conversations);
  renderSidebarConversations();
}

function storePreference(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch (error) {
    showToast(`Não foi possível guardar a preferência neste navegador: ${error.message}`);
  }
}

function readPreference(key) {
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    showToast(`Não foi possível ler as preferências deste navegador: ${error.message}`);
    return null;
  }
}

function applyTheme(theme, persist = true) {
  const selectedTheme = theme === "light" ? "light" : "dark";
  app.dataset.theme = selectedTheme;
  themeSelect.value = selectedTheme;
  document.querySelector('meta[name="theme-color"]').content =
    selectedTheme === "light" ? "#f8f8f7" : "#212121";
  if (persist) storePreference("jarvis-theme", selectedTheme);
}

function applyProfileName(name, persist = true) {
  const normalizedName = name.trim().slice(0, 32) || "Utilizador";
  document.querySelector("#profile-display-name").textContent = normalizedName;
  document.querySelector(".profile-avatar").textContent = Array.from(normalizedName)[0].toLocaleUpperCase("pt-PT");
  profileNameInput.value = normalizedName;
  if (persist) storePreference("jarvis-profile-name", normalizedName);
}

async function openConversation(conversationId) {
  const openRequestSequence = ++openConversationRequestSequence;
  if (conversationId !== activeConversationId) {
    stopSpeech();
  }
  try {
    const result = await requestJson(`/api/conversations/${encodeURIComponent(conversationId)}`);
    if (openRequestSequence !== openConversationRequestSequence) return;
    const conversation = result.conversation;
    if (!conversation || !Array.isArray(conversation.messages)) {
      throw new Error("O servidor não devolveu o conteúdo da conversa.");
    }
    activeConversationId = conversation.id;
    sendButton.disabled = inFlightConversationIds.has(activeConversationId);
    closeSystemsPanel({ restoreFocus: false });
    storePreference("jarvis-active-conversation", activeConversationId);
    feed.replaceChildren();
    messageCount = 0;
    sessionCommandHistory.length = 0;
    for (const message of conversation.messages) {
      if (!["user", "assistant"].includes(message.role) || typeof message.content !== "string") {
        continue;
      }
      if (message.role === "user") recordSessionCommand(message.content);
      addEntry(message.role === "user" ? "VOCÊ" : "J.A.R.V.I.S.", message.content);
    }
    if (!conversation.messages.length) {
      feed.append(createEmptyState());
    }
    feed.scrollTop = feed.scrollHeight;
    updateSessionIndicators();
    renderSidebarConversations();
  } catch (error) {
    if (openRequestSequence !== openConversationRequestSequence) return;
    showToast(`Não foi possível abrir a conversa: ${error.message}`);
  }
}

async function initializeConversationWorkspace() {
  applyTheme(readPreference("jarvis-theme") || "dark", false);
  applyProfileName(readPreference("jarvis-profile-name") || "Utilizador", false);
  try {
    await refreshConversationList();
    const savedId = readPreference("jarvis-active-conversation");
    const active = conversationList.find((conversation) => conversation.id === savedId)
      || conversationList.find((conversation) => conversation.messageCount > 0)
      || conversationList.find((conversation) => conversation.id === "default");
    if (active) await openConversation(active.id);
  } catch (error) {
    sidebarConversationList.replaceChildren();
    const unavailable = document.createElement("p");
    unavailable.className = "sidebar-empty";
    unavailable.textContent = "Não foi possível carregar o histórico.";
    sidebarConversationList.append(unavailable);
    showToast(`Histórico indisponível: ${error.message}`);
  }
}

async function startNewConversation() {
  try {
    closeSystemsPanel({ restoreFocus: false });
    const result = await requestJson("/api/conversations", { method: "POST" });
    if (typeof result.conversation?.id !== "string") {
      throw new Error("O servidor não confirmou a criação da conversa.");
    }
    await refreshConversationList();
    await openConversation(result.conversation.id);
    commandInput.focus();
  } catch (error) {
    showToast(`Não foi possível iniciar uma conversa: ${error.message}`);
  }
}

function openSystemsPanel() {
  app.dataset.systemsOpen = "true";
  systemsBackdrop.hidden = false;
  systemsButton.setAttribute("aria-expanded", "true");
  setSidebarOpen(false);
  systemsCloseButton.focus();
}

function closeSystemsPanel({ restoreFocus = true } = {}) {
  app.dataset.systemsOpen = "false";
  systemsBackdrop.hidden = true;
  systemsButton.setAttribute("aria-expanded", "false");
  if (restoreFocus) {
    const focusTarget = window.matchMedia("(max-width: 760px)").matches
      ? document.querySelector("#sidebar-toggle")
      : systemsButton;
    focusTarget.focus();
  }
}

function setSidebarOpen(isOpen) {
  app.classList.toggle("sidebar-open", isOpen);
  document.querySelector("#sidebar-backdrop").hidden = !isOpen;
  const toggle = document.querySelector("#sidebar-toggle");
  toggle.setAttribute("aria-expanded", String(isOpen));
  toggle.setAttribute("aria-label", isOpen ? "Fechar barra lateral" : "Abrir barra lateral");
  toggle.title = isOpen ? "Fechar barra lateral" : "Abrir barra lateral";
}

function renderEnvironmentPanels({ animate = true } = {}) {
  const visiblePanels = new Set(ENVIRONMENT_PANELS[currentEnvironment]);
  if (notificationsOpen) visiblePanels.add("notifications-panel");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  app.dataset.environment = currentEnvironment;
  const activeBrand = currentEnvironment === "intelligence" ? "friday" : "jarvis";
  brandName.setAttribute("aria-label", activeBrand === "friday" ? "F.R.I.D.A.Y." : "J.A.R.V.I.S.");
  centerStage.setAttribute("aria-label", "Conversa e sistemas J.A.R.V.I.S.");
  brandNames.forEach((brandName) => {
    brandName.setAttribute("aria-hidden", String(brandName.dataset.brandName !== activeBrand));
  });
  environmentTabs.forEach((tab) => {
    tab.setAttribute("aria-pressed", String(tab.dataset.environmentTarget === currentEnvironment));
  });
  notificationToggle.setAttribute("aria-expanded", String(notificationsOpen));

  environmentPanels.forEach((panel) => {
    const shouldShow = [...visiblePanels].some((className) => panel.classList.contains(className));
    gsap.killTweensOf(panel);
    if (shouldShow) {
      if (!panel.hidden && panel.getAttribute("aria-hidden") !== "true") return;
      panel.hidden = false;
      panel.inert = false;
      panel.setAttribute("aria-hidden", "false");
      if (!animate || reducedMotion) {
        gsap.set(panel, { clearProps: "opacity,transform,visibility" });
        return;
      }
      gsap.fromTo(
        panel,
        { autoAlpha: 0, y: 12, scale: 0.985 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 0.38, ease: "power2.out", clearProps: "opacity,transform,visibility" },
      );
      return;
    }

    if (panel.hidden) return;
    panel.inert = true;
    panel.setAttribute("aria-hidden", "true");
    const hidePanel = () => {
      panel.hidden = true;
      gsap.set(panel, { clearProps: "opacity,transform,visibility" });
    };
    if (!animate || reducedMotion) {
      hidePanel();
      return;
    }
    gsap.to(panel, {
      autoAlpha: 0,
      y: -8,
      duration: 0.2,
      ease: "power1.in",
      onComplete: hidePanel,
    });
  });
  interfaceAtmosphere?.refresh();
}

function transitionSceneCanvas(canvas, setVisible, visible, targetOpacity, { animate, reducedMotion }) {
  gsap.killTweensOf(canvas);
  if (!animate || reducedMotion) {
    setVisible(visible);
    canvas.style.opacity = visible ? String(targetOpacity) : "0";
    return;
  }
  if (visible) {
    setVisible(true);
    gsap.to(canvas, { opacity: targetOpacity, duration: 0.48, ease: "power2.out" });
    return;
  }
  gsap.to(canvas, {
    opacity: 0,
    duration: 0.32,
    ease: "power1.in",
    onComplete: () => setVisible(false),
  });
}

function switchEnvironment(nextEnvironment, { animate = true } = {}) {
  if (!Object.hasOwn(ENVIRONMENT_PANELS, nextEnvironment)) {
    throw new Error(`Ambiente holográfico desconhecido: ${nextEnvironment}`);
  }
  notificationsOpen = false;
  currentEnvironment = nextEnvironment;
  ambientHologram?.setEnvironment(currentEnvironment);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const showCore = nextEnvironment === "command";
  const showGlobe = nextEnvironment === "navigation" || nextEnvironment === "weather";
  document.querySelector("#reactor-canvas")?.setAttribute("aria-hidden", String(!showCore));
  if (precisionReactor) {
    transitionSceneCanvas(
      document.querySelector("#reactor-canvas"),
      (visible) => precisionReactor.setVisible(visible),
      showCore,
      1,
      { animate, reducedMotion },
    );
  }
  if (ambientHologram) {
    transitionSceneCanvas(
      ambientCanvas,
      (visible) => ambientHologram.setVisible(visible),
      showGlobe,
      nextEnvironment === "navigation" ? 1 : 0.86,
      { animate, reducedMotion },
    );
  }
  renderEnvironmentPanels({ animate });
  if (nextEnvironment === "intelligence" && !intelligenceLab) {
    try {
      intelligenceLab = createIntelligenceLab(document.querySelector("#intelligence-lab"));
    } catch (error) {
      const status = document.querySelector("#intel-renderer-status");
      status.textContent = "LABORATÓRIO INDISPONÍVEL";
      console.error("Não foi possível iniciar o laboratório de inteligência.", error);
      showToast(`Laboratório de inteligência indisponível: ${error.message}`);
    }
  }
  intelligenceLab?.setActive(nextEnvironment === "intelligence");
  interfaceAtmosphere?.setEnvironment(currentEnvironment);
}

function setNotificationsOpen(isOpen) {
  notificationsOpen = isOpen;
  renderEnvironmentPanels();
}

function selectEnvironmentFromCommand(command) {
  const normalized = command.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const environmentIntents = [
    { environment: "weather", pattern: /\b(clima|tempo|meteorologia|previsao)\b/ },
    { environment: "weather", pattern: /\b(lembrete|lembretes|agenda|calendario)\b/ },
    { environment: "intelligence", pattern: /\b(inteligencia|assistente|modelo|provedor|ia)\b/ },
    { environment: "system", pattern: /\b(sistema|cpu|memoria|tarefas|processos|diagnostico)\b/ },
    { environment: "navigation", pattern: /\b(navegacao|mapa|mapas|rota|localizacao)\b/ },
  ];
  const intent = environmentIntents.find(({ pattern }) => pattern.test(normalized));
  if (intent) {
    openSystemsPanel();
    switchEnvironment(intent.environment);
  }
  if (/\b(notificacoes|avisos)\b/.test(normalized)) {
    openSystemsPanel();
    setNotificationsOpen(true);
  }
}

function updateClock() {
  const now = new Date();
  const today = getLisbonDate(now);
  const todayKey = dateKey(today);
  if (todayKey !== dateKey(currentLisbonDate) && selectedCalendarDate === dateKey(currentLisbonDate)) {
    displayedCalendarMonth = new Date(Date.UTC(today.year, today.month - 1, 1));
    selectedCalendarDate = todayKey;
  }
  if (todayKey !== dateKey(currentLisbonDate)) {
    currentLisbonDate = today;
    renderCalendar();
  }
  const time = new Intl.DateTimeFormat("pt-BR", {
    timeZone: LISBON_TIME_ZONE,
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
      timeZone: LISBON_TIME_ZONE,
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    })
      .format(now)
      .toUpperCase();
  document.querySelector("#clock-timezone").textContent = LISBON_TIME_ZONE.toUpperCase();
  document.querySelector("#timezone-label").textContent = LISBON_TIME_ZONE.toUpperCase();

  const elapsedSeconds = Math.floor((Date.now() - startedAt) / 1000);
  const hours = String(Math.floor(elapsedSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((elapsedSeconds % 3600) / 60)).padStart(2, "0");
  const secondsUptime = String(elapsedSeconds % 60).padStart(2, "0");
  document.querySelector("#uptime-clock").textContent =
    `SYS ${hours}:${minutes}:${secondsUptime}`;
}

function renderCalendar(focusSelected = false) {
  const year = displayedCalendarMonth.getUTCFullYear();
  const month = displayedCalendarMonth.getUTCMonth();
  document.querySelector("#calendar-month").textContent =
    new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" })
      .format(displayedCalendarMonth).toUpperCase();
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
  const firstDay = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  for (let index = 0; index < firstDay; index += 1) {
    const empty = document.createElement("span");
    empty.className = "calendar-day empty";
    empty.setAttribute("aria-hidden", "true");
    grid.append(empty);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const cell = document.createElement("button");
    const key = dateKey({ year, month: month + 1, day });
    const today = key === dateKey(currentLisbonDate);
    cell.type = "button";
    cell.className = `calendar-day${today ? " today" : ""}${key === selectedCalendarDate ? " selected" : ""}`;
    cell.textContent = String(day);
    cell.setAttribute("aria-label", new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "full",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(year, month, day))));
    if (today) cell.setAttribute("aria-current", "date");
    cell.setAttribute("aria-pressed", String(key === selectedCalendarDate));
    cell.addEventListener("click", () => {
      selectedCalendarDate = key;
      renderCalendar(true);
    });
    grid.append(cell);
  }
  document.querySelector("#calendar-events").textContent = "NÃO CONFIGURADO";
  if (focusSelected) grid.querySelector(".selected")?.focus({ preventScroll: true });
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
  notificationToggleCount.textContent = String(notificationTotal).padStart(2, "0");
}

function createEmptyState() {
  const empty = document.createElement("div");
  empty.className = "empty-state";
  const reactor = document.createElement("img");
  reactor.className = "empty-reactor";
  reactor.src = "/images/arc-reactor.png";
  reactor.alt = "";
  reactor.setAttribute("aria-hidden", "true");
  const heading = document.createElement("h1");
  heading.textContent = "Em que posso ajudar?";
  const description = document.createElement("p");
  description.textContent = "Sou o J.A.R.V.I.S. Faça uma pergunta ou escolha um ponto de partida.";
  const suggestions = document.createElement("div");
  suggestions.className = "prompt-suggestions";
  const prompts = [
    ["↗", "Explicar um conceito", "Explica-me um conceito de forma simples."],
    ["⌘", "Resolver um problema", "Ajuda-me a resolver este problema passo a passo."],
    ["✎", "Escrever ou rever", "Ajuda-me a escrever ou rever um texto."],
    ["{ }", "Analisar código", "Ajuda-me a analisar este código."],
  ];
  for (const [icon, label, prompt] of prompts) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.prompt = prompt;
    const marker = document.createElement("span");
    marker.textContent = icon;
    button.append(marker, document.createTextNode(` ${label}`));
    suggestions.append(button);
  }
  empty.append(reactor, heading, description, suggestions);
  return empty;
}

function appendInlineFormatting(container, text) {
  const formatting = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_)/g;
  let cursor = 0;
  for (const match of text.matchAll(formatting)) {
    const index = match.index ?? 0;
    if (index > cursor) container.append(document.createTextNode(text.slice(cursor, index)));
    const token = match[0];
    const isDouble = token.startsWith("**") || token.startsWith("__");
    const value = token.slice(isDouble ? 2 : 1, -(isDouble ? 2 : 1));
    const element = token.startsWith("`")
      ? document.createElement("code")
      : isDouble
        ? document.createElement("strong")
        : document.createElement("em");
    element.textContent = value;
    container.append(element);
    cursor = index + token.length;
  }
  if (cursor < text.length) container.append(document.createTextNode(text.slice(cursor)));
}

function renderFormattedMessage(container, text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = line.match(/^```([\w+-]*)\s*$/);
    if (fence) {
      const codeLines = [];
      index += 1;
      while (index < lines.length && !/^```\s*$/.test(lines[index])) {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      if (fence[1]) code.dataset.language = fence[1];
      code.textContent = codeLines.join("\n");
      const copyButton = document.createElement("button");
      copyButton.className = "code-copy-button";
      copyButton.type = "button";
      copyButton.textContent = "Copiar código";
      copyButton.addEventListener("click", () => void copyText(code.textContent, copyButton));
      pre.append(copyButton, code);
      container.append(pre);
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const element = document.createElement(heading[1].length === 1 ? "h2" : "h3");
      appendInlineFormatting(element, heading[2]);
      container.append(element);
      index += 1;
      continue;
    }

    const listMatch = line.match(/^\s*(?:[-*]\s+|\d+\.\s+)/);
    if (listMatch) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const list = document.createElement(ordered ? "ol" : "ul");
      while (index < lines.length) {
        const itemMatch = lines[index].match(/^\s*(?:[-*]\s+|\d+\.\s+)(.+)$/);
        if (!itemMatch || /^\s*\d+\.\s+/.test(lines[index]) !== ordered) break;
        const item = document.createElement("li");
        appendInlineFormatting(item, itemMatch[1]);
        list.append(item);
        index += 1;
      }
      container.append(list);
      continue;
    }

    const paragraphLines = [];
    while (
      index < lines.length
      && lines[index].trim()
      && !/^```/.test(lines[index])
      && !/^#{1,3}\s+/.test(lines[index])
      && !/^\s*(?:[-*]\s+|\d+\.\s+)/.test(lines[index])
    ) {
      paragraphLines.push(lines[index]);
      index += 1;
    }
    const paragraph = document.createElement("p");
    paragraphLines.forEach((paragraphLine, lineIndex) => {
      if (lineIndex) paragraph.append(document.createElement("br"));
      appendInlineFormatting(paragraph, paragraphLine);
    });
    container.append(paragraph);
  }
}

async function copyText(text, button) {
  try {
    if (!navigator.clipboard?.writeText) {
      throw new Error("A cópia não é suportada neste navegador.");
    }
    await navigator.clipboard.writeText(text);
    const previousLabel = button.textContent;
    button.textContent = "Copiado";
    window.setTimeout(() => {
      if (button.isConnected) button.textContent = previousLabel;
    }, 1400);
  } catch (error) {
    showToast(`Não foi possível copiar o texto: ${error.message}`);
  }
}

function addEntry(speaker, text, { isError = false } = {}) {
  const empty = feed.querySelector(".empty-state");
  empty?.remove();
  const entry = document.createElement("article");
  const isUser = speaker === "VOCÊ";
  entry.className = `chat-entry ${isUser ? "user" : "assistant"}${isError ? " error-entry" : ""}`;
  const label = document.createElement("span");
  label.className = "chat-speaker";
  label.textContent = isError ? "AVISO DO SISTEMA" : speaker;
  const content = document.createElement("div");
  content.className = "chat-content";
  if (isUser || isError) content.textContent = text;
  else renderFormattedMessage(content, text);
  const timestamp = document.createElement("time");
  timestamp.textContent = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
  entry.append(label, content, timestamp);
  if (!isUser && !isError) {
    const actions = document.createElement("div");
    actions.className = "message-actions";
    const copyButton = document.createElement("button");
    copyButton.className = "message-action-button";
    copyButton.type = "button";
    copyButton.textContent = "Copiar resposta";
    copyButton.setAttribute("aria-label", "Copiar resposta do J.A.R.V.I.S.");
    copyButton.addEventListener("click", () => void copyText(text, copyButton));
    actions.append(copyButton);
    entry.append(actions);
  }

  appendConversationEntry(entry);
  if (!isError) {
    messageCount += 1;
    document.querySelector("#message-count").textContent =
      `${String(messageCount).padStart(2, "0")} / VOLÁTIL`;
    updateSessionIndicators();
  }
  return entry;
}

function appendConversationEntry(entry) {
  const wasAtBottom = feed.scrollHeight - feed.scrollTop <= feed.clientHeight + 1;
  feed.append(entry);
  if (wasAtBottom) feed.scrollTop = feed.scrollHeight;
}

function addReminderConfirmation(entry, confirmation) {
  const actions = document.createElement("div");
  actions.className = "task-item-actions reminder-confirmation";
  const confirmButton = document.createElement("button");
  confirmButton.className = "task-action-button";
  confirmButton.type = "button";
  confirmButton.textContent = "CONFIRMAR";
  const cancelButton = document.createElement("button");
  cancelButton.className = "task-action-button";
  cancelButton.type = "button";
  cancelButton.textContent = "CANCELAR";
  actions.append(confirmButton, cancelButton);
  const wasAtBottom = feed.scrollHeight - feed.scrollTop <= feed.clientHeight + 1;
  entry.append(actions);
  if (wasAtBottom) feed.scrollTop = feed.scrollHeight;

  confirmButton.addEventListener("click", async () => {
    confirmButton.disabled = true;
    cancelButton.disabled = true;
    if (
      confirmation.action !== "remove"
      && "Notification" in window
      && Notification.permission === "default"
    ) {
      try {
        await Notification.requestPermission();
      } catch (error) {
        pushNotification("NOTIFICAÇÃO DO NAVEGADOR", error.message, "error");
      }
    }
    try {
      const response = await fetch(`/api/reminders/${encodeURIComponent(confirmation.token)}/confirm`, {
        method: "POST",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Falha HTTP ${response.status}`);
      actions.textContent = result.removed ? "LEMBRETE REMOVIDO" : "LEMBRETE CONFIRMADO";
      pushNotification(
        result.removed ? "LEMBRETE REMOVIDO" : "LEMBRETE CRIADO",
        `${result.reminder.text} · ${formatReminderDate(result.reminder.dueAt)}`,
      );
      void refreshReminders();
    } catch (error) {
      confirmButton.disabled = false;
      cancelButton.disabled = false;
      showToast(error.message);
    }
  });

  cancelButton.addEventListener("click", async () => {
    confirmButton.disabled = true;
    cancelButton.disabled = true;
    try {
      const response = await fetch(`/api/reminders/${encodeURIComponent(confirmation.token)}/cancel`, {
        method: "POST",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Falha HTTP ${response.status}`);
      actions.textContent = confirmation.action === "remove"
        ? "REMOÇÃO CANCELADA"
        : "LEMBRETE NÃO CRIADO";
    } catch (error) {
      confirmButton.disabled = false;
      cancelButton.disabled = false;
      showToast(error.message);
    }
  });
}

function formatReminderDate(value) {
  return new Intl.DateTimeFormat("pt-PT", {
    timeZone: LISBON_TIME_ZONE,
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function renderReminderPanel(reminders) {
  const list = document.querySelector("#reminder-list");
  const status = document.querySelector("#reminders-status");
  list.replaceChildren();
  if (reminders === null) {
    status.textContent = "NÃO DISPONÍVEL";
    const unavailable = document.createElement("li");
    unavailable.className = "session-list-empty";
    unavailable.textContent = "SERVIÇO DE LEMBRETES INDISPONÍVEL";
    list.append(unavailable);
    return;
  }
  const upcoming = reminders;
  status.textContent = `${String(upcoming.length).padStart(2, "0")} PENDENTE${upcoming.length === 1 ? "" : "S"}`;
  if (!upcoming.length) {
    const empty = document.createElement("li");
    empty.className = "session-list-empty";
    empty.textContent = "NENHUM LEMBRETE PENDENTE";
    list.append(empty);
    return;
  }
  upcoming.slice(0, 3).forEach((reminder) => {
    const item = document.createElement("li");
    const due = document.createElement("time");
    due.dateTime = reminder.dueAt;
    due.textContent = formatReminderDate(reminder.dueAt);
    const text = document.createElement("span");
    text.textContent = reminder.text;
    item.append(due, text);
    list.append(item);
  });
  if (upcoming.length > 3) {
    const more = document.createElement("li");
    more.className = "session-list-more";
    more.textContent = `+${upcoming.length - 3} LEMBRETE(S)`;
    list.append(more);
  }
}

async function refreshReminders() {
  if (reminderRefreshInFlight) return null;
  reminderRefreshInFlight = true;
  try {
    const response = await fetch("/api/reminders", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Falha HTTP ${response.status}`);
    reminderErrorReported = false;
    const reminders = Array.isArray(result.reminders) ? result.reminders : [];

    for (const reminder of reminders) {
      if (Date.parse(reminder.dueAt) > Date.now()) break;
      const notifyResponse = await fetch(`/api/reminders/${encodeURIComponent(reminder.id)}/notify`, {
        method: "POST",
      });
      const notificationResult = await notifyResponse.json();
      if (notifyResponse.status === 409) continue;
      if (!notifyResponse.ok) {
        throw new Error(notificationResult.error || `Falha HTTP ${notifyResponse.status}`);
      }
      if (notificationResult.alreadyNotified) {
        reminder.notifiedAt = notificationResult.reminder.notifiedAt;
        continue;
      }
      const dueReminder = notificationResult.reminder;
      reminder.notifiedAt = dueReminder.notifiedAt;
      if ("Notification" in window && Notification.permission === "granted") {
        try {
          new Notification("Lembrete J.A.R.V.I.S.", {
            body: dueReminder.text,
            tag: `jarvis-reminder-${dueReminder.id}`,
          });
        } catch {
          pushNotification("LEMBRETE", dueReminder.text);
        }
      } else {
        pushNotification("LEMBRETE", dueReminder.text);
      }
    }
    const pendingReminders = reminders
      .filter((reminder) => !reminder.notifiedAt)
      .sort((left, right) => Date.parse(left.dueAt) - Date.parse(right.dueAt));
    const nextReminder = pendingReminders[0];
    const upcomingReminder = document.querySelector("#upcoming-reminder");
    upcomingReminder.textContent = nextReminder
      ? `${formatReminderDate(nextReminder.dueAt)} · ${nextReminder.text}`
      : "NENHUM";
    upcomingReminder.title = nextReminder
      ? `${nextReminder.text} — ${formatReminderDate(nextReminder.dueAt)}`
      : "Nenhum lembrete pendente";
    renderReminderPanel(pendingReminders);
    return pendingReminders;
  } catch (error) {
    renderReminderPanel(null);
    if (!reminderErrorReported) {
      pushNotification("LEMBRETES INDISPONÍVEIS", error.message, "error");
      reminderErrorReported = true;
    }
    return null;
  } finally {
    reminderRefreshInFlight = false;
  }
}

function formatTaskTime(value) {
  if (!value) return "--:--";
  const timestamp = String(value).includes("T")
    ? String(value)
    : `${String(value).replace(" ", "T")}Z`;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "--:--";
  return new Intl.DateTimeFormat("pt-PT", {
    timeZone: LISBON_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function createTaskActionButton(label, action, taskId) {
  const button = document.createElement("button");
  button.className = "task-action-button";
  button.type = "button";
  button.textContent = label;
  button.dataset.taskAction = action;
  button.dataset.taskId = taskId;
  return button;
}

function renderTaskItem(task) {
  const item = document.createElement("article");
  item.className = "task-item";
  item.dataset.status = task.status;
  const heading = document.createElement("div");
  heading.className = "task-item-heading";
  const name = document.createElement("strong");
  name.textContent = taskActionLabels[task.action] || task.action;
  const status = document.createElement("span");
  status.className = "task-status";
  status.textContent = taskStatusLabels[task.status] || task.status.toUpperCase();
  heading.append(name, status);

  const meta = document.createElement("div");
  meta.className = "task-item-meta";
  const started = document.createElement("span");
  started.textContent = `${task.last_run ? "INÍCIO" : "CRIADA"} ${formatTaskTime(task.last_run || task.created_at)}`;
  meta.append(started);
  item.append(heading, meta);

  if (task.status === "pending" || task.status === "approved") {
    const actions = document.createElement("div");
    actions.className = "task-item-actions";
    actions.append(createTaskActionButton(
      task.status === "pending" ? "APROVAR" : "EXECUTAR",
      task.status === "pending" ? "approve" : "run",
      task.id,
    ));
    actions.append(createTaskActionButton("CANCELAR", "cancel", task.id));
    item.append(actions);
  }
  return item;
}

function renderTaskHistory(executions) {
  taskHistory.replaceChildren();
  if (!executions.length) {
    const empty = document.createElement("p");
    empty.className = "task-empty";
    empty.textContent = "Sem execuções registadas.";
    taskHistory.append(empty);
    return;
  }

  executions.forEach((execution) => {
    const item = document.createElement("article");
    item.className = "task-history-item";
    item.dataset.outcome = execution.outcome;
    const heading = document.createElement("div");
    heading.className = "task-history-heading";
    const name = document.createElement("strong");
    name.textContent = taskActionLabels[execution.action] || execution.action;
    const status = document.createElement("span");
    status.className = "task-status";
    status.textContent = execution.outcome === "success" ? "CONCLUÍDA" : "ERRO";
    heading.append(name, status);
    const meta = document.createElement("div");
    meta.className = "task-history-meta";
    meta.textContent = `CONCLUÍDA ${formatTaskTime(execution.created_at)}`;
    const result = document.createElement("pre");
    result.className = "task-history-result";
    result.textContent = JSON.stringify(execution.result, null, 2);
    item.append(heading, meta, result);
    taskHistory.append(item);
  });
}

async function readTaskResponse(response) {
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error || result.detail || `Serviço Python respondeu HTTP ${response.status}.`);
  }
  return result;
}

async function refreshTaskDashboard({ force = false } = {}) {
  if (taskRefreshInFlight || document.hidden) return null;
  if (!force && Date.now() < taskRetryAt) return null;
  taskRefreshInFlight = true;
  try {
    const response = await fetch("/api/automation/tasks", { cache: "no-store" });
    const dashboard = await readTaskResponse(response);
    const tasks = Array.isArray(dashboard.tasks) ? dashboard.tasks : [];
    const activeTasks = tasks.filter((task) => ["pending", "approved", "running"].includes(task.status));
    const stats = dashboard.stats || {};
    document.querySelector("#task-stat-total").textContent = String(stats.total ?? 0);
    document.querySelector("#task-stat-completed").textContent = String(stats.completed ?? 0);
    document.querySelector("#task-stat-pending").textContent = String(stats.pending ?? 0);
    document.querySelector("#task-stat-errors").textContent = String(stats.errors ?? 0);
    document.querySelector("#task-queue-count").textContent = String(activeTasks.length).padStart(2, "0");
    taskList.replaceChildren();
    if (activeTasks.length) {
      activeTasks.forEach((task) => taskList.append(renderTaskItem(task)));
    } else {
      const empty = document.createElement("p");
      empty.className = "task-empty";
      empty.textContent = "Nenhuma tarefa pendente ou em execução.";
      taskList.append(empty);
    }
    renderTaskHistory(Array.isArray(dashboard.history) ? dashboard.history : []);
    taskServiceStatus.textContent = "LIGADO";
    taskServiceStatus.classList.remove("task-service-error");
    document.querySelector("#active-task-status").textContent = "ONLINE";
    document.querySelector("#automation-service-status").textContent = "ONLINE";
    document.querySelector("#automation-running").textContent = String(activeTasks.length);
    document.querySelector("#automation-pending").textContent = String(stats.pending ?? 0);
    document.querySelector("#automation-errors").textContent = String(stats.errors ?? 0);
    taskRetryCount = 0;
    taskRetryAt = 0;
    return { available: true, tasks: activeTasks };
  } catch (error) {
    taskRetryCount += 1;
    const retryDelay = Math.min(
      TASK_RETRY_MAX_MS,
      TASK_RETRY_BASE_MS * (2 ** Math.min(taskRetryCount - 1, 3)),
    );
    taskRetryAt = Date.now() + retryDelay;
    taskServiceStatus.textContent = "PYTHON OFFLINE";
    taskServiceStatus.classList.add("task-service-error");
    document.querySelector("#active-task-status").textContent = "OFFLINE";
    document.querySelector("#automation-service-status").textContent = "OFFLINE";
    document.querySelector("#automation-running").textContent = "N/D";
    document.querySelector("#automation-pending").textContent = "N/D";
    document.querySelector("#automation-errors").textContent = "N/D";
    document.querySelector("#task-queue-count").textContent = "--";
    const empty = document.createElement("p");
    empty.className = "task-empty task-service-error";
    empty.textContent = error.message;
    const retry = document.createElement("button");
    retry.className = "task-action-button";
    retry.type = "button";
    retry.textContent = "TENTAR NOVAMENTE";
    retry.addEventListener("click", () => {
      void refreshTaskDashboard({ force: true });
    });
    taskList.replaceChildren(empty, retry);
    return { available: false, error: error.message };
  } finally {
    taskRefreshInFlight = false;
  }
}

taskCreateForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  let payload = {};
  if (taskPayload.value.trim()) {
    try {
      payload = JSON.parse(taskPayload.value);
    } catch {
      showToast("O payload da tarefa precisa ser um objeto JSON válido.");
      taskPayload.focus();
      return;
    }
    if (!payload || Array.isArray(payload) || typeof payload !== "object") {
      showToast("O payload da tarefa precisa ser um objeto JSON.");
      taskPayload.focus();
      return;
    }
  }

  const submitButton = taskCreateForm.querySelector("button[type='submit']");
  submitButton.disabled = true;
  try {
    const response = await fetch("/api/automation/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: taskAction.value, payload }),
    });
    await readTaskResponse(response);
    taskPayload.value = "";
    await refreshTaskDashboard({ force: true });
  } catch (error) {
    showToast(error.message);
  } finally {
    submitButton.disabled = false;
  }
});

taskList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-task-action]");
  if (!button || button.disabled) return;
  const { taskAction: action, taskId } = button.dataset;
  button.disabled = true;
  try {
    const response = await fetch(`/api/automation/tasks/${encodeURIComponent(taskId)}/${action}`, {
      method: "POST",
    });
    await readTaskResponse(response);
    await refreshTaskDashboard({ force: true });
  } catch (error) {
    showToast(error.message);
    await refreshTaskDashboard({ force: true });
  }
});

function setVoiceStatus(message, state = "") {
  voiceStatusText.textContent = message;
  voiceStatus.classList.remove("speaking", "generating", "unavailable");
  if (state) voiceStatus.classList.add(state);
}

function releaseSpeechItem(item) {
  item.cancelled = true;
  item.controller?.abort();
  if (item.objectUrl) {
    URL.revokeObjectURL(item.objectUrl);
    item.objectUrl = null;
  }
}

function playNextSpeech() {
  if (activeAudio || activeNativeSpeech) return;
  let item;
  let hadJarvisError = false;
  let hadFridayError = false;
  while (speechQueue.length) {
    item = speechQueue[0];
    if (!item.ready && !item.error && item.url) {
      if (item.owner !== "friday") setVoiceStatus("CARREGANDO ÁUDIO FISH AUDIO", "generating");
      return;
    }
    speechQueue.shift();
    if (item.error) {
      if (item.owner === "friday") hadFridayError = true;
      else hadJarvisError = true;
      releaseSpeechItem(item);
      if (item.owner === "friday") {
        item.onError?.(new Error("Não foi possível descarregar o áudio da F.R.I.D.A.Y."));
      } else {
        setVoiceStatus("FALHA AO OBTER ÁUDIO", "unavailable");
      }
      item = null;
      continue;
    }
    break;
  }
  if (!item) {
    if (hadFridayError && !hadJarvisError) return;
    voiceStopButton.disabled = true;
    if (!hadJarvisError) setVoiceStatus("FISH AUDIO PRONTO");
    if (currentState === "speaking") setAssistantState("standby");
    if (currentState !== "processing" && currentState !== "listening") setTelemetryActive(false);
    return;
  }
  if (item.nativeText) {
    const utterance = new SpeechSynthesisUtterance(item.nativeText);
    utterance.lang = item.lang || "pt-BR";
    utterance.rate = item.rate ?? 1;
    utterance.pitch = item.pitch ?? 1;
    utterance.volume = item.volume ?? 1;
    if (item.voice) utterance.voice = item.voice;
    activeNativeSpeech = utterance;
    activeNativeSpeechItem = item;
    if (item.owner !== "friday") {
      voiceStopButton.disabled = false;
      setVoiceStatus("REPRODUZINDO RESPOSTA LOCAL", "speaking");
    }
    const finish = () => {
      if (activeNativeSpeech !== utterance) return;
      window.clearTimeout(speechStartTimer);
      activeNativeSpeech = null;
      activeNativeSpeechItem = null;
      if (speechQueue.length) {
        if (item.owner !== "friday" && speechQueue[0].owner === "friday") {
          voiceStopButton.disabled = true;
          setVoiceStatus("VOZ DO NAVEGADOR PRONTA");
          if (currentState === "speaking") setAssistantState("standby");
          if (currentState !== "processing" && currentState !== "listening") setTelemetryActive(false);
        }
        playNextSpeech();
      }
      else if (item.owner !== "friday") {
        voiceStopButton.disabled = true;
        setVoiceStatus("VOZ DO NAVEGADOR PRONTA");
        if (currentState === "speaking") setAssistantState("standby");
        if (currentState !== "processing" && currentState !== "listening") setTelemetryActive(false);
      }
    };
    utterance.onstart = () => {
      window.clearTimeout(speechStartTimer);
      if (item.owner !== "friday") setAssistantState("speaking", "Resposta falada localmente");
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    speechStartTimer = window.setTimeout(() => {
      if (activeNativeSpeech === utterance && !window.speechSynthesis.speaking) finish();
    }, 6000);
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finish();
    }
    return;
  }
  const { objectUrl } = item;
  const player = document.createElement("audio");
  player.controls = false;
  player.preload = "none";
  player.src = objectUrl;
  activeAudio = player;
  activeSpeechItem = item;
  if (item.owner !== "friday") {
    setVoiceStatus(speechQueue.length ? `REPRODUZINDO · +${speechQueue.length} NA FILA` : "REPRODUZINDO RESPOSTA", "speaking");
    voiceStopButton.disabled = false;
  }
  player.addEventListener("play", () => {
    if (item.owner !== "friday") setAssistantState("speaking");
  });
  player.addEventListener("pause", () => {
    if (player !== activeAudio || player.ended) return;
    if (item.owner !== "friday") setVoiceStatus("ÁUDIO PAUSADO");
  });
  player.addEventListener("ended", () => {
    player.remove();
    releaseSpeechItem(item);
    activeAudio = null;
    activeSpeechItem = null;
    if (speechQueue.length) {
      if (item.owner !== "friday" && speechQueue[0].owner === "friday") {
        voiceStopButton.disabled = true;
        setVoiceStatus("FISH AUDIO PRONTO");
        if (currentState === "speaking") setAssistantState("standby");
      }
      playNextSpeech();
    }
    else if (item.owner !== "friday") {
      voiceStopButton.disabled = true;
      setVoiceStatus("FISH AUDIO PRONTO");
      if (currentState === "speaking") setAssistantState("standby");
    }
  });
  player.addEventListener("error", () => {
    player.remove();
    releaseSpeechItem(item);
    activeAudio = null;
    activeSpeechItem = null;
    if (item.owner === "friday") {
      item.onError?.(new Error("Não foi possível reproduzir o áudio da F.R.I.D.A.Y."));
    } else {
      setVoiceStatus("ERRO AO REPRODUZIR", "unavailable");
      showToast("Não foi possível reproduzir o áudio Fish Audio.");
    }
  });
  void player.play().catch(() => {
    if (player !== activeAudio) return;
    player.remove();
    releaseSpeechItem(item);
    activeAudio = null;
    activeSpeechItem = null;
    if (item.owner === "friday") {
      item.onError?.(new Error("O navegador bloqueou a reprodução da voz da F.R.I.D.A.Y."));
    } else {
      setVoiceStatus("REPRODUÇÃO BLOQUEADA", "unavailable");
    }
  });
}

function enqueueSpeech(url, owner = "jarvis", onError = null) {
  const item = {
    url,
    objectUrl: null,
    ready: false,
    error: null,
    cancelled: false,
    owner,
    onError,
    controller: new AbortController(),
  };
  speechQueue.push(item);
  if (owner !== "friday") {
    voiceStopButton.disabled = false;
    setVoiceStatus("CARREGANDO ÁUDIO FISH AUDIO", "generating");
  }
  void fetch(url, { cache: "no-store", signal: item.controller.signal })
    .then((response) => {
      if (!response.ok) throw new Error(`O servidor respondeu HTTP ${response.status}.`);
      return response.blob();
    })
    .then((blob) => {
      if (item.cancelled) return;
      item.objectUrl = URL.createObjectURL(blob);
      item.ready = true;
      if (!activeAudio && speechQueue[0] === item) playNextSpeech();
    })
    .catch((error) => {
      if (item.cancelled) return;
      item.error = error;
      if (!activeAudio && speechQueue[0] === item) playNextSpeech();
    });
}

function enqueueLocalSpeech(text, options = {}) {
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance !== "function") return false;
  speechQueue.push({
    nativeText: text,
    ready: true,
    error: null,
    cancelled: false,
    owner: options.owner || "jarvis",
    lang: options.lang,
    rate: options.rate,
    pitch: options.pitch,
    volume: options.volume,
    voice: options.voice,
  });
  if (options.owner !== "friday") voiceStopButton.disabled = false;
  if (!activeAudio && !activeNativeSpeech) playNextSpeech();
  return true;
}

async function speakJarvisText(text) {
  jarvisSpeechRequest?.abort();
  const request = new AbortController();
  jarvisSpeechRequest = request;
  try {
    const response = await fetch("/api/jarvis/voice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: request.signal,
    });
    const result = await response.json();
    if (jarvisSpeechRequest !== request) return;
    if (response.status === 503 && result.configured === false) {
      if (!enqueueLocalSpeech(text)) {
        if (currentState === "processing") setAssistantState("standby");
        setTelemetryActive(false);
      }
      return;
    }
    if (!response.ok) throw new Error(result.error || "Não foi possível gerar a voz do J.A.R.V.I.S.");
    if (typeof result.audioUrl !== "string") {
      throw new Error("O servidor não devolveu áudio do Fish Audio.");
    }
    setAssistantState("speaking", "Preparando áudio Fish Audio");
    setTelemetryActive(true);
    enqueueSpeech(result.audioUrl);
  } catch (error) {
    if (error.name === "AbortError") return;
    setVoiceStatus("FISH AUDIO INDISPONÍVEL", "unavailable");
    if (currentState === "speaking" || currentState === "processing") {
      setAssistantState("standby");
    }
    setTelemetryActive(false);
    showToast(error.message);
  } finally {
    if (jarvisSpeechRequest === request) jarvisSpeechRequest = null;
  }
}

function cancelSpeechOwner(owner) {
  for (let index = speechQueue.length - 1; index >= 0; index -= 1) {
    if (speechQueue[index].owner !== owner) continue;
    releaseSpeechItem(speechQueue.splice(index, 1)[0]);
  }
  if (activeNativeSpeechItem?.owner === owner && activeNativeSpeech) {
    activeNativeSpeech.onend = null;
    activeNativeSpeech.onerror = null;
    activeNativeSpeech = null;
    activeNativeSpeechItem = null;
    window.clearTimeout(speechStartTimer);
    window.speechSynthesis.cancel();
  }
  if (activeSpeechItem?.owner === owner && activeAudio) {
    const player = activeAudio;
    const item = activeSpeechItem;
    activeAudio = null;
    activeSpeechItem = null;
    player.pause();
    player.remove();
    releaseSpeechItem(item);
  }
  if (!activeAudio && !activeNativeSpeech && speechQueue.length) playNextSpeech();
}

function stopSpeech() {
  jarvisSpeechRequest?.abort();
  jarvisSpeechRequest = null;
  speechQueue.splice(0).forEach(releaseSpeechItem);
  if (activeNativeSpeech) {
    activeNativeSpeech.onend = null;
    activeNativeSpeech.onerror = null;
    activeNativeSpeech = null;
    activeNativeSpeechItem = null;
    window.clearTimeout(speechStartTimer);
    window.speechSynthesis.cancel();
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.remove();
    if (activeSpeechItem) releaseSpeechItem(activeSpeechItem);
    activeAudio = null;
    activeSpeechItem = null;
  }
  voiceStopButton.disabled = true;
  setVoiceStatus("ÁUDIO PARADO");
  if (currentState === "speaking") setAssistantState("standby");
}

window.jarvisSpeechCoordinator = Object.freeze({
  enqueueFriday(text, options) {
    return enqueueLocalSpeech(text, { ...options, owner: "friday" });
  },
  enqueueFridayAudio(url, onError) {
    enqueueSpeech(url, "friday", onError);
  },
  reportFridayError(message) {
    showToast(message);
  },
  cancelFriday() {
    cancelSpeechOwner("friday");
  },
});

function addThinkingIndicator() {
  const entry = document.createElement("div");
  entry.className = "thinking-indicator";
  entry.innerHTML = "<i></i><span>PROCESSANDO SOLICITAÇÃO</span>";
  appendConversationEntry(entry);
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
    document.querySelector("#neural-model").textContent = status.ai.model
      ? status.ai.model.toUpperCase()
      : "NÃO CONFIGURADO";
    const aiStatus = document.querySelector("#ai-status");
    aiStatus.textContent = status.ai.configured ? "CONFIGURADO" : "OFFLINE";
    aiStatus.className = `module-status ${status.ai.configured ? "ready" : "unavailable"}`;
    document.querySelector("#ai-orb").classList.toggle("configured", status.ai.configured);
    document.querySelector("#active-ai-status").textContent = status.ai.configured
      ? "CONFIGURADO"
      : "NÃO CONFIGURADO";

    document.querySelector("#voice-model").textContent = status.voice.model.toUpperCase();
    const voiceStatus = document.querySelector("#voice-status");
    voiceStatus.textContent = status.voice.configured ? "CONFIGURADO" : "OFFLINE";
    voiceStatus.className = `module-status ${status.voice.configured ? "ready" : "unavailable"}`;
    document.querySelector("#active-voice-status").textContent = status.voice.configured
      ? "CONFIGURADO"
      : "NÃO CONFIGURADO";
    document.querySelector("#voice-orb").classList.toggle("configured", status.voice.configured);
    setVoiceStatus(status.voice.configured ? "FISH AUDIO CONFIGURADO" : "FISH AUDIO NÃO CONFIGURADO", status.voice.configured ? "" : "unavailable");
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
    document.querySelector("#connectivity-server").textContent = "ONLINE";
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
    document.querySelector("#voice-model").textContent = "FISH AUDIO";
    document.querySelector("#voice-status").textContent = "SEM RESPOSTA";
    document.querySelector("#voice-status").className = "module-status unavailable";
    document.querySelector("#neural-model").textContent = "NÃO DISPONÍVEL";
    document.querySelector("#active-ai-status").textContent = "OFFLINE";
    document.querySelector("#active-voice-status").textContent = "OFFLINE";
    document.querySelector("#connectivity-server").textContent = "OFFLINE";
    setVoiceStatus("FISH AUDIO SEM CONEXÃO", "unavailable");
    showToast(error.message);
  }
}

const systemActivitySamples = [];

function updateBrowserNetworkStatus() {
  const networkStatus = navigator.onLine ? "ONLINE" : "OFFLINE";
  document.querySelector("#connectivity-network").textContent = networkStatus;
  setSystemNetworkStatus(networkStatus);
}

function setSystemNetworkStatus(status) {
  const network = document.querySelector("#system-network");
  const indicator = network.querySelector("i");
  network.replaceChildren(indicator, document.createTextNode(status));
  network.classList.toggle("is-online", status === "ONLINE");
  network.classList.toggle("is-offline", status === "OFFLINE");
}

function renderSystemActivity(cpuPercent) {
  const line = document.querySelector("#system-chart-line");
  const area = document.querySelector("#system-chart-area");
  const chart = line.closest("svg");
  if (typeof cpuPercent === "number" && Number.isFinite(cpuPercent)) {
    systemActivitySamples.push(Math.max(0, Math.min(100, cpuPercent)));
    if (systemActivitySamples.length > 32) systemActivitySamples.shift();
  }
  if (systemActivitySamples.length === 0) {
    line.setAttribute("d", "");
    area.setAttribute("d", "");
    chart.setAttribute("aria-label", "Atividade de CPU; à espera de dados reais");
    return;
  }

  const points = systemActivitySamples.map((sample, index) => {
    const x = systemActivitySamples.length === 1
      ? 200
      : (index / (systemActivitySamples.length - 1)) * 200;
    const y = 26 - (sample / 100) * 22;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  line.setAttribute("d", `M${points.join(" L")}`);
  area.setAttribute("d", `M${points[0]} L${points.join(" L")} L200,28 L0,28 Z`);
  chart.setAttribute(
    "aria-label",
    `Histórico real de utilização da CPU: ${systemActivitySamples.at(-1).toFixed(1)} por cento`,
  );
}

async function updateSystemMonitor() {
  const startedAt = performance.now();
  try {
    const response = await fetch("/api/system/metrics", {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error("Métricas indisponíveis.");
    const metrics = await response.json();
    const latency = Math.max(0, Math.round(performance.now() - startedAt));
    const cpuPercent = Number.isFinite(metrics.cpuPercent)
      ? Math.max(0, Math.min(100, metrics.cpuPercent))
      : null;
    const memoryIsValid = Number.isFinite(metrics.memoryUsedBytes)
      && Number.isFinite(metrics.memoryTotalBytes)
      && metrics.memoryTotalBytes > 0
      && metrics.memoryUsedBytes >= 0
      && metrics.memoryUsedBytes <= metrics.memoryTotalBytes;
    const memoryUsed = memoryIsValid
      ? metrics.memoryUsedBytes / (1000 ** 3)
      : null;
    const memoryTotal = memoryIsValid
      ? metrics.memoryTotalBytes / (1000 ** 3)
      : null;

    document.querySelector("#system-cpu").textContent =
      cpuPercent === null ? "N/D" : `${cpuPercent.toFixed(1)}%`;
    document.querySelector("#system-memory").textContent =
      memoryIsValid ? `${memoryUsed.toFixed(1)} / ${memoryTotal.toFixed(1)} GB` : "N/D";
    document.querySelector("#system-latency").textContent = `${latency} ms`;
    document.querySelector("#memory-used").textContent =
      memoryIsValid ? `${memoryUsed.toFixed(1)} GB` : "N/D";
    document.querySelector("#memory-available").textContent =
      memoryIsValid ? `${(memoryTotal - memoryUsed).toFixed(1)} GB` : "N/D";
    document.querySelector("#connectivity-latency").textContent = `${latency} ms`;
    document.querySelector("#performance-cpu").textContent =
      cpuPercent === null ? "N/D" : `${cpuPercent.toFixed(1)}%`;
    document.querySelector("#performance-memory").textContent =
      memoryIsValid ? `${memoryUsed.toFixed(1)} / ${memoryTotal.toFixed(1)} GB` : "N/D";
    document.querySelector("#performance-overall").textContent = "NÃO DISPONÍVEL";
    document.querySelector("#performance-status").textContent =
      cpuPercent !== null && memoryIsValid
        ? "AO VIVO"
        : cpuPercent === null && !memoryIsValid
          ? "N/D"
          : "PARCIAL";
    document.querySelector("#storage-status").textContent = "NÃO DISPONÍVEL";
    updateBrowserNetworkStatus();
    renderSystemActivity(cpuPercent);
  } catch {
    document.querySelector("#system-cpu").textContent = "N/D";
    document.querySelector("#system-memory").textContent = "N/D";
    document.querySelector("#system-latency").textContent = "N/D";
    document.querySelector("#memory-used").textContent = "N/D";
    document.querySelector("#memory-available").textContent = "N/D";
    document.querySelector("#connectivity-latency").textContent = "N/D";
    document.querySelector("#performance-cpu").textContent = "N/D";
    document.querySelector("#performance-memory").textContent = "N/D";
    document.querySelector("#performance-overall").textContent = "NÃO DISPONÍVEL";
    document.querySelector("#performance-status").textContent = "N/D";
    document.querySelector("#storage-status").textContent = "NÃO DISPONÍVEL";
    updateBrowserNetworkStatus();
    renderSystemActivity(null);
  }
}

async function submitCommand(message) {
  const userMessage = message.trim();
  if (!userMessage) return;
  if (inFlightConversationIds.has(activeConversationId)) return;
  const requestConversationId = activeConversationId;
  inFlightConversationIds.add(requestConversationId);
  document.querySelector("#recent-command").textContent = userMessage;
  document.querySelector("#recent-event").textContent = "COMANDO RECEBIDO";
  recordSessionCommand(userMessage);
  selectEnvironmentFromCommand(userMessage);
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
        mode: aiMode.value,
        conversationId: requestConversationId,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Falha HTTP ${response.status}`);
    if (typeof result.answer !== "string" || !result.answer.trim()) {
      throw new Error("O serviço de IA retornou uma resposta vazia.");
    }
    const isCurrentConversation = activeConversationId === requestConversationId;
    const assistantEntry = isCurrentConversation
      ? addEntry("J.A.R.V.I.S.", result.answer)
      : null;
    try {
      await refreshConversationList();
    } catch (error) {
      showToast(`Resposta recebida, mas o histórico não foi atualizado: ${error.message}`);
    }
    if (result.pendingConfirmation && assistantEntry) {
      addReminderConfirmation(assistantEntry, result.pendingConfirmation);
    }
    if (isCurrentConversation) {
      setDiagnostic("network-diagnostic", "ok", "RESPOSTA RECEBIDA");
      setServerStatus(result.local ? "PROCESSAMENTO LOCAL" : "RESPOSTA RECEBIDA", "ready");
      pushNotification(
        result.local ? "COMANDO LOCAL" : "RESPOSTA RECEBIDA",
        result.local
          ? "Comando processado localmente, sem modelo de IA; a voz pode ser gerada pelo Fish Audio."
          : "Solicitação processada nesta sessão.",
        "normal",
      );
      if (result.audioUrl) {
        setAssistantState("speaking", "Preparando reprodução Fish Audio");
        setTelemetryActive(true);
        enqueueSpeech(result.audioUrl);
      } else if (result.local) {
        void speakJarvisText(result.answer);
      } else {
        const voiceError = result.voiceError || "O servidor não devolveu áudio do Fish Audio.";
        setVoiceStatus("FISH AUDIO INDISPONÍVEL", "unavailable");
        setAssistantState("standby");
        setTelemetryActive(false);
        showToast(voiceError);
      }
    }
  } catch (error) {
    if (activeConversationId === requestConversationId) {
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
    }
  } finally {
    inFlightConversationIds.delete(requestConversationId);
    thinking.remove();
    sendButton.disabled = inFlightConversationIds.has(activeConversationId);
    if (activeConversationId === requestConversationId) {
      commandInput.style.height = "auto";
      commandInput.focus();
    }
  }
}

function initializeSpeechRecognition() {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    microphoneButton.disabled = true;
    microphoneButton.title = "Reconhecimento de fala não é suportado neste navegador.";
    setDiagnostic("mic-diagnostic", "warn", "NÃO SUPORTADO");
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
    setTelemetryActive(false);
    if (currentState !== "error") setDiagnostic("mic-diagnostic", "ok", "DISPONÍVEL");
    if (currentState === "listening") setAssistantState("standby");
  };
}

function renderWeather(current, daily, place) {
  const formatValue = (value, suffix) =>
    Number.isFinite(value) ? `${Math.round(value)}${suffix}` : `--${suffix}`;
  document.querySelector("#weather-value").textContent =
    formatValue(current.temperature_2m, "°");
  document.querySelector("#weather-condition").textContent =
    weatherDescriptions[current.weather_code] ?? "CONDIÇÃO ATUAL";
  document.querySelector("#weather-place").textContent = place;
  document.querySelector("#weather-humidity").textContent =
    formatValue(current.relative_humidity_2m, "%");
  document.querySelector("#weather-wind").textContent =
    formatValue(current.wind_speed_10m, " km/h");
  document.querySelector("#weather-range").textContent =
    `${formatValue(daily.temperature_2m_max?.[0], "°")} / ${formatValue(daily.temperature_2m_min?.[0], "°")}`;
}

async function lookupWeather(latitude, longitude) {
  if (weatherLookupPending) return null;
  weatherLookupPending = true;
  const button = document.querySelector("#weather-request");
  const place = document.querySelector("#weather-place");
  const status = document.querySelector("#weather-status");
  button.disabled = true;
  button.firstChild.textContent = "CONSULTANDO OPEN-METEO...";
  place.textContent = "Consultando Open-Meteo...";
  status.innerHTML = "<i></i> AUTOMÁTICA";
  status.classList.remove("offline");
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
    pushNotification("METEOROLOGIA ATUALIZADA", "Consulta autorizada ao Open-Meteo.");
    return {
      speechLocation: `${formatSpeechCoordinate(latitude)} de latitude e ${formatSpeechCoordinate(longitude)} de longitude`,
      temperature: Number.isFinite(result.current.temperature_2m)
        ? Math.round(result.current.temperature_2m)
        : null,
      condition: weatherDescriptions[result.current.weather_code] ?? "CONDIÇÃO ATUAL",
    };
  } catch (error) {
    place.textContent = "Consulta indisponível";
    status.innerHTML = "<i></i> INDISPONÍVEL";
    status.classList.add("offline");
    showToast(error.message);
    pushNotification("METEOROLOGIA", error.message, "error");
    return null;
  } finally {
    weatherLookupPending = false;
    button.disabled = false;
    button.firstChild.textContent = "CONSULTAR COM LOCALIZAÇÃO ";
  }
}

function requestWeather() {
  const status = document.querySelector("#weather-status");
  if (!navigator.geolocation) {
    document.querySelector("#weather-place").textContent = "Geolocalização indisponível";
    status.innerHTML = "<i></i> INDISPONÍVEL";
    status.classList.add("offline");
    showToast("Este navegador não oferece geolocalização.");
    return Promise.resolve(null);
  }
  const place = document.querySelector("#weather-place");
  place.textContent = "Aguardando autorização do navegador...";
  status.innerHTML = "<i></i> LOCALIZANDO";
  status.classList.remove("offline");
  return new Promise((resolve) => {
    try {
      navigator.geolocation.getCurrentPosition(
        async ({ coords }) => {
          weatherCoordinates = { latitude: coords.latitude, longitude: coords.longitude };
          resolve(await lookupWeather(coords.latitude, coords.longitude));
        },
        (error) => {
          place.textContent = "Localização não autorizada";
          status.innerHTML = "<i></i> AUTORIZAÇÃO";
          status.classList.add("offline");
          const message = error.code === error.PERMISSION_DENIED
            ? "Localização não autorizada. Nenhuma coordenada foi enviada."
            : "Não foi possível obter sua localização.";
          showToast(message);
          resolve(null);
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
      );
    } catch (error) {
      place.textContent = "Geolocalização indisponível";
      status.innerHTML = "<i></i> INDISPONÍVEL";
      status.classList.add("offline");
      showToast(`Não foi possível solicitar a localização: ${error.message}`);
      resolve(null);
    }
  });
}

function formatSpeechCoordinate(value) {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 })
    .format(value)
    .replace(/^-/, "menos ");
}

function createPresentationBriefing(weather, taskDashboard, reminders) {
  const parts = ["Olá. Aqui está o resumo do J.A.R.V.I.S."];
  if (weather) {
    const temperature = weather.temperature === null
      ? "A temperatura não está disponível."
      : `A temperatura é de ${weather.temperature} graus Celsius.`;
    parts.push(`A localização aproximada é ${weather.speechLocation}. O clima está ${weather.condition.toLowerCase()}. ${temperature}`);
  } else {
    parts.push("Não foi possível obter a localização e a previsão do tempo.");
  }

  const events = document.querySelector("#calendar-events").textContent.trim();
  parts.push(events && events !== "NÃO CONFIGURADO"
    ? `Eventos: ${events}.`
    : "O calendário ainda não tem eventos configurados.");

  if (!taskDashboard?.available) {
    parts.push(`Não foi possível consultar as tarefas${taskDashboard?.error ? `: ${taskDashboard.error}` : ""}.`);
  } else if (taskDashboard.tasks.length === 0) {
    parts.push("Não há tarefas pendentes ou em execução.");
  } else {
    const taskNames = taskDashboard.tasks
      .slice(0, 3)
      .map((task) => taskActionLabels[task.action] || task.action.replaceAll("_", " "));
    const additionalTasks = taskDashboard.tasks.length - taskNames.length;
    parts.push(
      `Há ${taskDashboard.tasks.length} tarefa${taskDashboard.tasks.length === 1 ? "" : "s"} pendente${taskDashboard.tasks.length === 1 ? "" : "s"} ou em execução: ${taskNames.join(", ")}${additionalTasks > 0 ? ` e mais ${additionalTasks}` : ""}.`,
    );
  }

  if (reminders === null) {
    parts.push("Não foi possível consultar os lembretes.");
  } else if (reminders.length === 0) {
    parts.push("Não há lembretes pendentes.");
  } else {
    const nextReminders = reminders.slice(0, 3)
      .map((reminder) => `${reminder.text}, para ${formatReminderDate(reminder.dueAt)}`);
    const additionalReminders = reminders.length - nextReminders.length;
    parts.push(
      `${reminders.length} lembrete${reminders.length === 1 ? "" : "s"} pendente${reminders.length === 1 ? "" : "s"}. ${nextReminders.join(". ")}${additionalReminders > 0 ? `. E mais ${additionalReminders}` : ""}.`,
    );
  }
  return parts.join(" ");
}

async function preparePresentationBriefing() {
  const [weather, tasks, reminders] = await Promise.all([
    requestWeather(),
    refreshTaskDashboard(),
    refreshReminders(),
  ]);
  presentationBriefing = createPresentationBriefing(weather, tasks, reminders);
  presentationSpeakButton.disabled = false;
  void speakJarvisText(presentationBriefing);
}

function speakPresentationBriefing() {
  if (!presentationBriefing) {
    showToast("O resumo da apresentação ainda está a ser preparado.");
    return;
  }
  stopSpeech();
  void speakJarvisText(presentationBriefing);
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
    if (event.key === "Escape" && app.dataset.systemsOpen === "true") {
      closeSystemsPanel();
    }
  });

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

function initializePrecisionReactor() {
  let coreStarted = false;
  try {
    interfaceAtmosphere = createInterfaceAtmosphere(atmosphereCanvas);
    interfaceAtmosphere.setState(currentState);
  } catch (error) {
    atmosphereCanvas.hidden = true;
    console.error("Não foi possível iniciar a atmosfera da interface.", error);
    showToast(`Atmosfera tecnológica indisponível: ${error.message}`);
  }
  try {
    precisionReactor = createPrecisionReactor(document.querySelector("#reactor-canvas"));
    coreStarted = true;
  } catch (error) {
    document.querySelector("#reactor-canvas").hidden = true;
    document.querySelector(".core-center-name").textContent = "CORE OFFLINE";
    setAssistantState("error", "Renderização 3D indisponível neste navegador");
    showToast(`Three.js não conseguiu iniciar: ${error.message}`);
  }
  try {
    ambientHologram = createAmbientHologram(ambientCanvas);
  } catch (error) {
    ambientCanvas.hidden = true;
    app.classList.add("ambient-fallback");
    if (coreStarted) showToast(`Fundo 3D indisponível: ${error.message}`);
  }
  switchEnvironment(currentEnvironment, { animate: false });
}

commandForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void submitCommand(commandInput.value);
});

commandInput.addEventListener("input", () => {
  commandInput.style.height = "auto";
  commandInput.style.height = `${Math.min(commandInput.scrollHeight, 220)}px`;
});

commandInput.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  commandForm.requestSubmit();
});

feed.addEventListener("click", (event) => {
  const promptButton = event.target.closest("[data-prompt]");
  if (!(promptButton instanceof HTMLButtonElement)) return;
  commandInput.value = promptButton.dataset.prompt || "";
  commandInput.dispatchEvent(new Event("input", { bubbles: true }));
  commandInput.focus();
});

historySearch.addEventListener("input", renderSidebarConversations);
document.querySelector("#new-conversation").addEventListener("click", () => {
  void startNewConversation();
});
document.querySelector("#sidebar-collapse").addEventListener("click", (event) => {
  const expanded = app.dataset.sidebarCollapsed !== "true";
  app.dataset.sidebarCollapsed = String(expanded);
  event.currentTarget.setAttribute("aria-expanded", String(!expanded));
  event.currentTarget.setAttribute(
    "aria-label",
    expanded ? "Expandir barra lateral" : "Recolher barra lateral",
  );
  event.currentTarget.title = expanded ? "Expandir barra lateral" : "Recolher barra lateral";
});
document.querySelector("#sidebar-toggle").addEventListener("click", () => {
  setSidebarOpen(true);
});
document.querySelector("#sidebar-backdrop").addEventListener("click", () => {
  setSidebarOpen(false);
});
systemsButton.addEventListener("click", () => {
  if (app.dataset.systemsOpen === "true") {
    closeSystemsPanel();
  } else {
    openSystemsPanel();
  }
});
systemsCloseButton.addEventListener("click", () => closeSystemsPanel());
systemsBackdrop.addEventListener("click", () => closeSystemsPanel());
const openSettings = (focusProfile = false) => {
  settingsModal.hidden = false;
  (focusProfile ? profileNameInput : themeSelect).focus();
};
document.querySelector("#settings-open").addEventListener("click", () => openSettings());
document.querySelector("#profile-open").addEventListener("click", () => openSettings(true));
document.querySelectorAll("[data-close-settings]").forEach((button) => {
  button.addEventListener("click", () => {
    settingsModal.hidden = true;
    document.querySelector("#settings-open").focus();
  });
});
settingsModal.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    settingsModal.hidden = true;
    document.querySelector("#settings-open").focus();
  }
});
themeSelect.addEventListener("change", () => applyTheme(themeSelect.value));
document.querySelector("#settings-save").addEventListener("click", () => {
  const name = profileNameInput.value.trim();
  if (!name) {
    showToast("Introduz um nome para o perfil local.");
    profileNameInput.focus();
    return;
  }
  applyProfileName(name);
  settingsModal.hidden = true;
  document.querySelector("#profile-open").focus();
});

document.addEventListener("keydown", (event) => {
  const target = event.target;
  const isEditing = target instanceof HTMLElement
    && (target.isContentEditable || target.matches("input, textarea, select"));
  if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || isEditing) return;
  event.preventDefault();
  historySearch.focus();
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

document.querySelector("#weather-request").addEventListener("click", () => void requestWeather());
window.addEventListener("online", updateBrowserNetworkStatus);
window.addEventListener("offline", updateBrowserNetworkStatus);
aiMode.addEventListener("change", updateSessionIndicators);
environmentTabs.forEach((tab) => {
  tab.addEventListener("click", () => switchEnvironment(tab.dataset.environmentTarget));
});
notificationToggle.addEventListener("click", () => setNotificationsOpen(!notificationsOpen));

document.querySelector("#calendar-previous").addEventListener("click", () => {
  displayedCalendarMonth = new Date(Date.UTC(
    displayedCalendarMonth.getUTCFullYear(),
    displayedCalendarMonth.getUTCMonth() - 1,
    1,
  ));
  renderCalendar();
});

document.querySelector("#calendar-next").addEventListener("click", () => {
  displayedCalendarMonth = new Date(Date.UTC(
    displayedCalendarMonth.getUTCFullYear(),
    displayedCalendarMonth.getUTCMonth() + 1,
    1,
  ));
  renderCalendar();
});

voiceStopButton.addEventListener("click", stopSpeech);
presentationSpeakButton.addEventListener("click", speakPresentationBriefing);

document.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key !== "p" || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  const target = event.target;
  if (
    target instanceof HTMLElement
    && (target.isContentEditable || target.matches("input, textarea, select"))
  ) return;
  const fullscreenTarget = app;
  if (!fullscreenTarget) return;
  event.preventDefault();
  let fullscreenRequest;
  if (document.fullscreenElement === fullscreenTarget) {
    fullscreenRequest = document.exitFullscreen();
  } else {
    fullscreenRequest = fullscreenTarget.requestFullscreen?.();
  }
  if (!fullscreenRequest) {
    showToast("O modo ecrã inteiro não é suportado neste ambiente.");
    return;
  }
  void fullscreenRequest.catch((error) => {
    showToast(`Não foi possível ativar o ecrã inteiro: ${error.message}`);
  });
});

document.addEventListener("fullscreenchange", () => {
  const fullscreenElement = document.fullscreenElement;
  const isAppFullscreen = fullscreenElement === app;
  document.querySelector("#core-coordinates").textContent =
    isAppFullscreen ? "INTERFACE EM ECRÃ INTEIRO · P / ESC" : "PROJEÇÃO TRIDIMENSIONAL";
  document.querySelector(".fullscreen-hint").textContent = "P / ESC";
});

document.querySelector("#clear-conversation").addEventListener("click", async () => {
  try {
    await requestJson(`/api/conversations/${encodeURIComponent(activeConversationId)}/reset`, {
      method: "POST",
    });
    stopSpeech();
    document.querySelector("#recent-command").textContent = "NENHUM";
    document.querySelector("#recent-event").textContent = "CONTEXTO LIMPO";
    await refreshConversationList();
    await openConversation(activeConversationId);
    pushNotification("CONTEXTO LIMPO", "Histórico apagado da memória da sessão.");
  } catch (error) {
    showToast(error.message);
  }
});

initializePrecisionReactor();
initializeTelemetry();
initializeSpeechRecognition();
renderCalendar();
updateSessionIndicators();
renderCommandHistory();
updateClock();
updateBrowserNetworkStatus();
window.setInterval(updateClock, 1000);
window.setInterval(() => {
  if (weatherCoordinates && !document.hidden) {
    void lookupWeather(weatherCoordinates.latitude, weatherCoordinates.longitude);
  }
}, 15 * 60 * 1000);
setupPrivacyDialog();
void initializeConversationWorkspace();
initializeBootSequence();
void loadSystemStatus();
void updateSystemMonitor();
void preparePresentationBriefing();
void refreshReminders();
window.setInterval(() => {
  void refreshTaskDashboard();
}, 4000);
window.setInterval(() => {
  if (!document.hidden) void refreshReminders();
}, 15000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void refreshReminders();
});
window.setInterval(() => {
  if (!document.hidden) void updateSystemMonitor();
}, 5000);
