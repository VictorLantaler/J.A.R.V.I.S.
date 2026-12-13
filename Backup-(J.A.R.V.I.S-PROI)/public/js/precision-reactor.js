import * as THREE from "/vendor/three/build/three.module.js";
import { gsap } from "/vendor/gsap/index.js";

const COLORS = Object.freeze({
  background: 0x050505,
  amber: 0xFFB000,
  energyGold: 0xFFB000,
  champagne: 0xFFF4DC,
  error: 0xFF5538,
});

const PALETTE = [
  { color: 0x9C5108, weight: 0.13 },
  { color: 0xD17B11, weight: 0.31 },
  { color: 0xFFB000, weight: 0.35 },
  { color: 0xFFD05A, weight: 0.17 },
  { color: 0xFFF4DC, weight: 0.04 },
];

const PARTICLE_VERTEX_SHADER = `
uniform float uTime;
uniform float uActivity;
uniform float uPulse;
uniform float uBrightness;
uniform float uDispersion;
uniform float uPixelRatio;

attribute float aSeed;
attribute float aSize;
attribute vec3 aColor;

varying float vAlpha;
varying vec3 vColor;

void main() {
  vec3 direction = normalize(position);
  vec3 referenceAxis = abs(direction.y) < 0.82
    ? vec3(0.0, 1.0, 0.0)
    : vec3(1.0, 0.0, 0.0);
  vec3 tangent = normalize(cross(direction, referenceAxis));
  vec3 bitangent = normalize(cross(direction, tangent));

  float waveA = sin(dot(direction, vec3(2.7, 1.9, 3.2)) * 4.2 + uTime * 0.62 + aSeed * 6.1);
  float waveB = sin(dot(direction, vec3(-2.2, 3.1, -1.7)) * 5.3 - uTime * 0.43 + aSeed * 3.7);
  float waveC = sin(dot(direction, vec3(1.3, -3.6, 2.4)) * 6.4 + uTime * 0.28);
  float radialWave = waveA * 0.12 + waveB * 0.075 + waveC * 0.045;
  float current = sin(uTime * (0.38 + uActivity * 0.2) + aSeed * 23.0 + dot(position, vec3(2.2, -1.1, 1.8)));
  float flow = current * (0.025 + uActivity * 0.075);
  float drift = sin(uTime * 0.33 + aSeed * 17.0) * (0.014 + uActivity * 0.035);
  float dispersion = sin(uTime * 0.22 + aSeed * 19.0) * uDispersion * 0.3;

  vec3 displaced = position
    + direction * (radialWave + dispersion)
    + tangent * flow
    + bitangent * drift;
  displaced *= 1.0 + (uPulse - 1.0) * 0.12;

  float flicker = 0.66 + 0.34 * sin(uTime * (0.72 + uActivity) + aSeed * 31.0);
  vec4 viewPosition = modelViewMatrix * vec4(displaced, 1.0);
  gl_Position = projectionMatrix * viewPosition;
  gl_PointSize = clamp(aSize * flicker * uPixelRatio * (68.0 / max(1.0, -viewPosition.z)), 0.9, 5.4);

  vAlpha = (0.44 + 0.56 * flicker) * uBrightness;
  vColor = aColor;
}
`;

const PARTICLE_FRAGMENT_SHADER = `
uniform float uError;

varying float vAlpha;
varying vec3 vColor;

void main() {
  vec2 point = gl_PointCoord * 2.0 - 1.0;
  float radius = dot(point, point);
  if (radius > 1.0) discard;

  float core = exp(-radius * 10.0);
  float halo = 1.0 - smoothstep(0.08, 1.0, radius);
  vec3 errorTint = vec3(1.0, 0.27, 0.09);
  vec3 color = mix(vColor, vec3(1.0, 0.91, 0.72), core * 0.34);
  color = mix(color, errorTint, uError * 0.34);
  float alpha = halo * vAlpha * (0.2 + core * 0.8);

  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const activeReactors = new WeakMap();

function createRandom(seed) {
  let value = seed;
  return () => {
    value = (value * 16_807) % 2_147_483_647;
    return (value - 1) / 2_147_483_646;
  };
}

function createParticleGeometry(count) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const random = createRandom(746_531);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const paletteColors = PALETTE.map(({ color }) => new THREE.Color(color));

  for (let index = 0; index < count; index += 1) {
    const y = 1 - ((index + 0.5) / count) * 2;
    const planarRadius = Math.sqrt(1 - y * y);
    const angle = index * goldenAngle;
    const direction = new THREE.Vector3(
      Math.cos(angle) * planarRadius,
      y,
      Math.sin(angle) * planarRadius,
    );
    const lobe = Math.sin(direction.x * 4.8 + direction.z * 2.7)
      + Math.cos(direction.y * 5.2 - direction.x * 2.1);
    const isShellParticle = random() < 0.81;
    const radius = isShellParticle
      ? 1.43 + random() * 0.43 + lobe * 0.075
      : 0.62 + random() * 0.77 + lobe * 0.045;
    const offset = index * 3;
    positions[offset] = direction.x * radius;
    positions[offset + 1] = direction.y * radius;
    positions[offset + 2] = direction.z * radius;
    seeds[index] = random();
    sizes[index] = 0.84 + random() * 1.42;

    const paletteSample = random();
    let accumulatedWeight = 0;
    let paletteIndex = PALETTE.length - 1;
    for (let colorIndex = 0; colorIndex < PALETTE.length; colorIndex += 1) {
      accumulatedWeight += PALETTE[colorIndex].weight;
      if (paletteSample <= accumulatedWeight) {
        paletteIndex = colorIndex;
        break;
      }
    }
    const color = paletteColors[paletteIndex];
    colors[offset] = color.r;
    colors[offset + 1] = color.g;
    colors[offset + 2] = color.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.5);
  return geometry;
}

export function createPrecisionReactor(canvas) {
  if (!canvas || !window.WebGLRenderingContext) {
    throw new Error("WebGL não está disponível neste navegador.");
  }
  if (activeReactors.has(canvas)) {
    throw new Error("Este canvas já possui um reator ativo.");
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  const concurrency = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 4;
  const lowPower = concurrency <= 4 || memory <= 4;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, lowPower ? 1.05 : 1.35);
  const particleCount = lowPower ? 7_200 : 17_000;
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(COLORS.background, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
  const CORE_ENERGY_RADIUS = 2.08;
  const CORE_VISUAL_BOOST = 3;
  const root = new THREE.Group();
  scene.add(root);

  const uniforms = {
    uTime: { value: 0 },
    uActivity: { value: 0.24 },
    uPulse: { value: 0.98 },
    uBrightness: { value: 0.94 },
    uDispersion: { value: 0.08 },
    uPixelRatio: { value: pixelRatio },
    uError: { value: 0 },
  };
  const particleMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: PARTICLE_VERTEX_SHADER,
    fragmentShader: PARTICLE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const particleGeometry = createParticleGeometry(particleCount);
  const particles = new THREE.Points(particleGeometry, particleMaterial);
  particles.frustumCulled = false;
  root.add(particles);

  const stateProfiles = {
    standby: { activity: 0.24, pulse: 0.98, brightness: 0.94, dispersion: 0.08, error: 0 },
    listening: { activity: 0.58, pulse: 1.04, brightness: 1.12, dispersion: 0.28, error: 0 },
    processing: { activity: 1.05, pulse: 1.08, brightness: 1.42, dispersion: 0.72, error: 0 },
    speaking: { activity: 0.7, pulse: 1.07, brightness: 1.3, dispersion: 0.4, error: 0 },
    error: { activity: 0.38, pulse: 1.02, brightness: 1.08, dispersion: 0.14, error: 1 },
  };
  let state = "standby";
  let visible = true;
  const stateValues = { ...stateProfiles.standby };
  const corePulse = { value: 1 };
  const pulseTween = gsap.to(corePulse, {
    value: 1.045,
    duration: 3.2,
    ease: "sine.inOut",
    repeat: -1,
    yoyo: true,
    paused: reducedMotion,
  });
  let stateTimeline = null;

  const appShell = canvas.closest(".app-shell");
  const pointerArea = appShell?.querySelector(".core-wrap") || canvas.parentElement;
  const centerLabel = appShell?.querySelector(".core-center-label");
  const visualScale = { value: CORE_VISUAL_BOOST };
  let zoomScale = 1;
  root.scale.setScalar(CORE_VISUAL_BOOST);

  const syncCenterLabelScale = () => {
    if (!centerLabel) return;
    centerLabel.style.setProperty(
      "--core-label-scale",
      THREE.MathUtils.clamp(
        visualScale.value / CORE_VISUAL_BOOST,
        0.62,
        1.65,
      ).toFixed(4),
    );
  };

  const setZoom = (nextScale) => {
    zoomScale = THREE.MathUtils.clamp(nextScale, 0.62, 1.65);
    gsap.killTweensOf(visualScale);
    gsap.to(visualScale, {
      value: CORE_VISUAL_BOOST * zoomScale,
      duration: reducedMotion ? 0 : 0.32,
      ease: "power2.out",
      onUpdate: () => {
        root.scale.setScalar(visualScale.value);
        syncCenterLabelScale();
      },
      onComplete: () => {
        root.scale.setScalar(CORE_VISUAL_BOOST * zoomScale);
        syncCenterLabelScale();
      },
    });
  };
  const zoomBy = (factor) => setZoom(zoomScale * factor);
  const resetView = () => setZoom(1);
  const handleWheel = (event) => {
    event.preventDefault();
    zoomBy(Math.exp(-event.deltaY * 0.0012));
  };
  const handleCoreControl = (event) => {
    const button = event.target.closest("[data-core-action]");
    if (!button) return;
    const action = button.dataset.coreAction;
    if (action === "zoom-in") zoomBy(1.15);
    else if (action === "zoom-out") zoomBy(1 / 1.15);
    else if (action === "reset") resetView();
  };
  pointerArea.addEventListener("wheel", handleWheel, { passive: false });
  pointerArea.addEventListener("click", handleCoreControl);

  const resize = () => {
    const rect = pointerArea.getBoundingClientRect();
    const width = Math.max(rect.width, 1);
    const height = Math.max(rect.height, 1);
    renderer.setSize(width, height, false);
    uniforms.uPixelRatio.value = renderer.getPixelRatio();
    camera.aspect = width / height;
    const aspectFit = Math.max(Math.min(camera.aspect, 1), 0.72);
    const distance = (CORE_ENERGY_RADIUS * CORE_VISUAL_BOOST * 0.88) /
      (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspectFit);
    camera.position.set(distance * 0.08, distance * 0.045, distance);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", resize, { passive: true });
  const resizeObserver = typeof ResizeObserver === "undefined"
    ? null
    : new ResizeObserver(resize);
  resizeObserver?.observe(pointerArea);
  resize();

  const setState = (nextState) => {
    const normalized = Object.hasOwn(stateProfiles, nextState) ? nextState : "standby";
    if (normalized === state) return;
    state = normalized;
    gsap.killTweensOf(stateValues);
    stateTimeline?.kill();
    stateTimeline = gsap.timeline({
      defaults: { duration: reducedMotion ? 0 : 0.7, ease: "power2.out" },
    });
    stateTimeline.to(stateValues, stateProfiles[state]);
  };

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    if (document.hidden || !visible) return;
    clock.getDelta();
    const elapsed = clock.elapsedTime;
    const motionTime = reducedMotion ? 0 : elapsed;
    syncCenterLabelScale();

    uniforms.uTime.value = motionTime;
    uniforms.uActivity.value = stateValues.activity;
    uniforms.uBrightness.value = stateValues.brightness;
    uniforms.uDispersion.value = stateValues.dispersion;
    uniforms.uError.value = stateValues.error;

    const speakingPulse = state === "speaking" && !reducedMotion
      ? 1 + 0.035 * (0.5 + 0.5 * Math.sin(motionTime * 7))
      : corePulse.value;
    uniforms.uPulse.value = speakingPulse * stateValues.pulse;

    if (reducedMotion) {
      renderer.render(scene, camera);
      return;
    }
    renderer.render(scene, camera);
  });

  const handleVisibilityChange = () => {
    if (!document.hidden && reducedMotion) renderer.render(scene, camera);
  };
  document.addEventListener("visibilitychange", handleVisibilityChange);

  const reactor = {
    setVisible(nextVisible) {
      visible = Boolean(nextVisible);
      root.visible = visible;
      if (reducedMotion && !document.hidden) renderer.render(scene, camera);
    },
    setState,
    setZoom,
    zoomBy,
    resetView,
    destroy() {
      gsap.killTweensOf(visualScale);
      gsap.killTweensOf(stateValues);
      pulseTween.kill();
      stateTimeline?.kill();
      renderer.setAnimationLoop(null);
      window.removeEventListener("resize", resize);
      resizeObserver?.disconnect();
      pointerArea.removeEventListener("wheel", handleWheel);
      pointerArea.removeEventListener("click", handleCoreControl);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      activeReactors.delete(canvas);

      particleGeometry.dispose();
      particleMaterial.dispose();
      renderer.dispose();
    },
  };
  activeReactors.set(canvas, reactor);
  return reactor;
}
