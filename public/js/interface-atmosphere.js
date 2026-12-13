const STATE_PROFILES = {
  standby: { activity: 0.32, brightness: 0.62, pulse: 0.35 },
  listening: { activity: 0.72, brightness: 0.86, pulse: 0.68 },
  processing: { activity: 1.5, brightness: 1.05, pulse: 0.9 },
  speaking: { activity: 0.9, brightness: 0.94, pulse: 1 },
  error: { activity: 0.42, brightness: 0.82, pulse: 0.25 },
};

const ENVIRONMENT_LABELS = {
  command: "COMANDO",
  weather: "METEOROLOGIA",
  intelligence: "INTELIGÊNCIA",
  system: "SISTEMA",
  navigation: "NAVEGAÇÃO",
};

const CIRCUIT_COLOR = "217, 149, 32";
const TWO_PI = Math.PI * 2;
const FRAME_INTERVAL = 1000 / 30;
const PULSE_RATES = {
  standby: 0.0007,
  listening: 0.0026,
  processing: 0.0045,
  speaking: 0.0075,
  error: 0.012,
};

export function createInterfaceAtmosphere(canvas) {
  if (!canvas) throw new Error("Canvas da atmosfera da interface não encontrado.");
  const context = canvas.getContext("2d", { alpha: true });
  if (!context) throw new Error("Canvas 2D da atmosfera da interface indisponível.");

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let lowPower = window.matchMedia("(max-width: 720px)").matches;
  const appShell = document.querySelector("#app");
  let state = "standby";
  let environment = "command";
  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let coreBounds = null;
  let particles = [];
  let circuits = [];
  let projections = [];
  let animationFrame = 0;
  let lastFrame = 0;
  let elapsed = 0;
  let visible = !document.hidden;
  let destroyed = false;
  let seed = 746_531;

  const random = () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return (seed - 1) / 2_147_483_646;
  };

  function isInsideCore(x, y, padding = 44) {
    return coreBounds
      && x >= coreBounds.left - padding
      && x <= coreBounds.right + padding
      && y >= coreBounds.top - padding
      && y <= coreBounds.bottom + padding;
  }

  function createParticles() {
    const count = lowPower ? 14 : Math.min(34, Math.round((width * height) / 34_000));
    particles = [];
    for (let index = 0; index < count; index += 1) {
      let x = random() * width;
      let y = random() * height;
      for (let attempt = 0; attempt < 8 && isInsideCore(x, y); attempt += 1) {
        x = random() * width;
        y = random() * height;
      }
      particles.push({
        x,
        y,
        radius: 0.55 + random() * 0.8,
        alpha: 0.08 + random() * 0.11,
        phase: random() * TWO_PI,
        driftX: (random() - 0.5) * 2.4,
        driftY: (random() - 0.5) * 2.4,
      });
    }
  }

  function createCircuit(sideColumn, side) {
    const bounds = sideColumn?.getBoundingClientRect();
    if (!bounds || bounds.width < 80 || bounds.height < 50) return null;

    const direction = side === "left" ? 1 : -1;
    const edge = side === "left" ? bounds.left + 2 : bounds.right - 2;
    const branch = edge + direction * Math.min(34, bounds.width * 0.16);
    const y = Math.max(70, bounds.top + 10);
    const spacing = Math.max(46, Math.min(112, bounds.height * 0.27));
    const points = [
      { x: edge, y },
      { x: branch, y },
      { x: branch, y: y + spacing * 0.5 },
      { x: branch + direction * 13, y: y + spacing * 0.5 },
      { x: branch + direction * 13, y: y + spacing },
    ];
    const lengths = [];
    let totalLength = 0;
    for (let index = 1; index < points.length; index += 1) {
      const length = Math.hypot(
        points[index].x - points[index - 1].x,
        points[index].y - points[index - 1].y,
      );
      totalLength += length;
      lengths.push(totalLength);
    }
    return { points, lengths, totalLength, phase: side === "left" ? 0 : 0.48 };
  }

  function measureProjections() {
    projections = [];
    const columns = [
      { element: document.querySelector(".left-column"), label: "PROCESSAMENTO NEURAL", value: state.toUpperCase() },
      { element: document.querySelector(".right-column"), label: "SESSÃO ATIVA", value: ENVIRONMENT_LABELS[environment] ?? environment.toUpperCase() },
    ];
    const panelSelector = ":scope > .hud-panel:not([hidden])";
    const cardHeight = 32;

    for (const { element, label, value } of columns) {
      const bounds = element?.getBoundingClientRect();
      if (!bounds || bounds.width < 150 || bounds.height < cardHeight + 8) continue;

      const occupied = [...element.querySelectorAll(panelSelector)]
        .map((panel) => panel.getBoundingClientRect())
        .filter((panel) => panel.height > 0)
        .map((panel) => ({ top: panel.top, bottom: panel.bottom }))
        .sort((first, second) => first.top - second.top);
      let cursor = Math.max(0, bounds.top + 4);
      const bottom = Math.min(height, bounds.bottom - 4);
      let bestGap = null;

      for (const panel of occupied) {
        if (panel.top - cursor > (bestGap?.height ?? cardHeight + 8)) {
          bestGap = { top: cursor, height: panel.top - cursor };
        }
        cursor = Math.max(cursor, panel.bottom + 5);
      }
      if (bottom - cursor > (bestGap?.height ?? cardHeight + 8)) {
        bestGap = { top: cursor, height: bottom - cursor };
      }
      if (!bestGap || bestGap.height < cardHeight + 8) continue;

      projections.push({
        x: bounds.left + 7,
        y: bestGap.top + Math.min(12, (bestGap.height - cardHeight) / 2),
        width: bounds.width - 14,
        height: cardHeight,
        label,
        value,
        phase: projections.length * 0.48,
      });
    }
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    lowPower = window.matchMedia("(max-width: 720px)").matches;
    pixelRatio = Math.min(window.devicePixelRatio || 1, lowPower ? 1 : 1.35);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    updateLayout();
    createParticles();
    draw(elapsed, 0);
  }

  function updateLayout() {
    coreBounds = document.querySelector(".core-wrap")?.getBoundingClientRect() ?? null;
    circuits = [
      createCircuit(document.querySelector(".left-column"), "left"),
      createCircuit(document.querySelector(".right-column"), "right"),
    ].filter(Boolean);
    measureProjections();
    if (reducedMotion.matches || !visible) draw(elapsed, 0);
  }

  function sampleCircuit(circuit, distance) {
    let segment = 0;
    while (segment < circuit.lengths.length - 1 && distance > circuit.lengths[segment]) segment += 1;
    const startDistance = segment === 0 ? 0 : circuit.lengths[segment - 1];
    const segmentLength = circuit.lengths[segment] - startDistance;
    const progress = segmentLength === 0 ? 0 : (distance - startDistance) / segmentLength;
    const start = circuit.points[segment];
    const end = circuit.points[segment + 1];
    return {
      x: start.x + (end.x - start.x) * progress,
      y: start.y + (end.y - start.y) * progress,
    };
  }

  function drawCircuit(circuit, time, profile) {
    const errorPulse = state === "error" ? 0.48 + Math.sin(time * 0.008) * 0.22 : 1;
    const lineAlpha = (0.075 + profile.brightness * 0.018) * errorPulse;
    const accent = state === "error" ? "255, 104, 58" : CIRCUIT_COLOR;
    context.beginPath();
    context.moveTo(circuit.points[0].x, circuit.points[0].y);
    for (let index = 1; index < circuit.points.length; index += 1) {
      context.lineTo(circuit.points[index].x, circuit.points[index].y);
    }
    context.strokeStyle = `rgba(${accent}, ${lineAlpha})`;
    context.lineWidth = 0.7;
    context.stroke();

    const junction = circuit.points[2];
    context.beginPath();
    context.moveTo(junction.x, junction.y);
    context.lineTo(junction.x, junction.y + 13);
    context.lineTo(junction.x + (junction.x < width / 2 ? 11 : -11), junction.y + 13);
    context.strokeStyle = `rgba(${accent}, ${lineAlpha * 0.72})`;
    context.stroke();

    context.fillStyle = `rgba(${accent}, ${0.22 + profile.pulse * 0.1})`;
    context.beginPath();
    context.arc(
      junction.x,
      junction.y,
      1.1 + Math.sin(time * (PULSE_RATES[state] ?? PULSE_RATES.standby) + circuit.phase) * 0.25,
      0,
      TWO_PI,
    );
    context.fill();

    const distance = ((time * 0.006 * profile.activity + circuit.phase * circuit.totalLength) % circuit.totalLength);
    const pulse = sampleCircuit(circuit, distance);
    const pulseAlpha = state === "standby" ? 0.24 : state === "error" ? 0.36 * errorPulse : 0.56;
    context.beginPath();
    context.arc(pulse.x, pulse.y, 1.15, 0, TWO_PI);
    context.fillStyle = `rgba(255, 190, 75, ${pulseAlpha})`;
    context.shadowColor = `rgba(255, 176, 0, ${pulseAlpha})`;
    context.shadowBlur = 4;
    context.fill();
    context.shadowBlur = 0;
  }

  function drawParticle(particle, time, delta, profile) {
    particle.x += particle.driftX * delta * profile.activity;
    particle.y += particle.driftY * delta * profile.activity;
    if (particle.x < -2) particle.x = width + 2;
    if (particle.x > width + 2) particle.x = -2;
    if (particle.y < -2) particle.y = height + 2;
    if (particle.y > height + 2) particle.y = -2;
    if (isInsideCore(particle.x, particle.y)) return;

    const twinkle = 0.45 + (Math.sin(time * 0.00055 + particle.phase) + 1) * 0.275;
    const alpha = particle.alpha * twinkle * profile.brightness;
    context.beginPath();
    context.arc(particle.x, particle.y, particle.radius, 0, TWO_PI);
    context.fillStyle = `rgba(255, 190, 75, ${alpha})`;
    context.fill();
  }

  function drawProjection(projection, time, profile) {
    const pulse = 0.78 + (
      Math.sin(time * (PULSE_RATES[state] ?? PULSE_RATES.standby) + projection.phase) + 1
    ) * 0.11 * profile.pulse;
    context.fillStyle = "rgba(5, 5, 5, 0.76)";
    context.fillRect(projection.x, projection.y, projection.width, projection.height);
    context.strokeStyle = `rgba(${CIRCUIT_COLOR}, 0.24)`;
    context.lineWidth = 0.65;
    context.strokeRect(projection.x + 0.5, projection.y + 0.5, projection.width - 1, projection.height - 1);
    context.fillStyle = `rgba(255, 176, 0, ${0.46 * pulse})`;
    context.fillRect(projection.x + 1, projection.y + 5, 1, projection.height - 10);

    const dotX = projection.x + 9;
    const dotY = projection.y + 10;
    context.beginPath();
    context.arc(dotX, dotY, 1.45, 0, TWO_PI);
    context.fillStyle = `rgba(255, 176, 0, ${0.54 * pulse})`;
    context.fill();

    context.textBaseline = "middle";
    context.font = "500 6.5px 'IBM Plex Mono', monospace";
    context.fillStyle = `rgba(216, 210, 197, ${0.64 * profile.brightness})`;
    context.fillText(projection.label, projection.x + 15, projection.y + 10);
    context.font = "400 6px 'IBM Plex Mono', monospace";
    context.fillStyle = `rgba(217, 149, 32, ${0.68 * pulse})`;
    context.fillText(projection.value, projection.x + 9, projection.y + 23);
  }

  function draw(time, delta) {
    context.clearRect(0, 0, width, height);
    const profile = STATE_PROFILES[state] ?? STATE_PROFILES.standby;
    circuits.forEach((circuit) => drawCircuit(circuit, time, profile));
    particles.forEach((particle) => drawParticle(particle, time, delta, profile));
    projections.forEach((projection) => drawProjection(projection, time, profile));
  }

  function animate(time) {
    animationFrame = 0;
    if (destroyed || !visible || reducedMotion.matches) return;
    if (time - lastFrame >= FRAME_INTERVAL) {
      const delta = Math.min((time - (lastFrame || time)) / 1000, 0.05);
      elapsed = time;
      draw(time, delta);
      lastFrame = time;
    }
    animationFrame = window.requestAnimationFrame(animate);
  }

  function start() {
    if (destroyed || !visible || reducedMotion.matches || animationFrame) return;
    lastFrame = 0;
    animationFrame = window.requestAnimationFrame(animate);
  }

  function stop() {
    if (!animationFrame) return;
    window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }

  function updateState(nextState) {
    if (!Object.hasOwn(STATE_PROFILES, nextState)) throw new Error(`Estado de atmosfera desconhecido: ${nextState}`);
    state = nextState;
    measureProjections();
    if (reducedMotion.matches || !visible) draw(elapsed, 0);
  }

  function updateEnvironment(nextEnvironment) {
    if (!Object.hasOwn(ENVIRONMENT_LABELS, nextEnvironment)) {
      throw new Error(`Ambiente de atmosfera desconhecido: ${nextEnvironment}`);
    }
    environment = nextEnvironment;
    updateLayout();
  }

  function refresh() {
    updateLayout();
  }

  function handleVisibilityChange() {
    visible = !document.hidden;
    if (visible) {
      resize();
      start();
    } else {
      stop();
    }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stop();
    window.removeEventListener("resize", resize);
    window.removeEventListener("scroll", updateLayout);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    reducedMotion.removeEventListener("change", handleMotionPreferenceChange);
    resizeObserver?.disconnect();
    context.clearRect(0, 0, width, height);
  }

  function handleMotionPreferenceChange() {
    if (reducedMotion.matches) {
      stop();
      draw(elapsed, 0);
    } else {
      start();
    }
  }

  const resizeObserver = typeof ResizeObserver === "undefined"
    ? null
    : new ResizeObserver(updateLayout);
  [appShell, document.querySelector(".core-wrap"), ...document.querySelectorAll(".side-column")]
    .filter(Boolean)
    .forEach((element) => resizeObserver?.observe(element));
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("scroll", updateLayout, { passive: true });
  document.addEventListener("visibilitychange", handleVisibilityChange);
  reducedMotion.addEventListener("change", handleMotionPreferenceChange);
  window.addEventListener("pagehide", destroy, { once: true });
  canvas.setAttribute("aria-hidden", "true");
  resize();
  start();

  return {
    setState: updateState,
    setEnvironment: updateEnvironment,
    refresh,
    destroy,
  };
}
