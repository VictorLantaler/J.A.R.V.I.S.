import * as THREE from "/vendor/three/build/three.module.js";

const CORE_STATES = new Set(["standby", "listening", "processing", "speaking", "error"]);
const CORE_SCENE_RADIUS = 5.5;
const CORE_FRAME_MARGIN = 0.9;
const CORE_BASE_SCALE = 1.05;
const CORE_ZOOM_LIMITS = { min: 0.62, max: 1.65 };

function makeParticleField(count = 1250) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color();
  for (let index = 0; index < count; index += 1) {
    const radius = 2.4 + Math.random() * 3.1;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[index * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
    positions[index * 3 + 2] = radius * Math.cos(phi);
    color.setHSL(0.085 + Math.random() * 0.035, 0.58, 0.43 + Math.random() * 0.2);
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function makeOrbitPoints(radius, count, yScale = 1) {
  const points = [];
  for (let index = 0; index <= count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius * yScale, 0));
  }
  return new THREE.BufferGeometry().setFromPoints(points);
}

function makeOrbitalParticles(count = 56) {
  const positions = new Float32Array(count * 3);
  const parameters = Array.from({ length: count }, (_, index) => ({
    angle: (index / count) * Math.PI * 2,
    radius: 0.94 + ((index * 7) % 13) / 12 * 0.8,
    inclination: ((index % 9) - 4) * 0.13,
    phase: index * 1.71,
  }));
  parameters.forEach((particle, index) => {
    const x = Math.cos(particle.angle) * particle.radius;
    const y = Math.sin(particle.angle) * particle.radius * 0.72;
    const z = Math.sin(particle.angle * 0.6 + particle.phase) * 0.19;
    const cosine = Math.cos(particle.inclination);
    const sine = Math.sin(particle.inclination);
    positions[index * 3] = x;
    positions[index * 3 + 1] = y * cosine - z * sine;
    positions[index * 3 + 2] = y * sine + z * cosine;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: 0xffd995,
      size: 0.034,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  );
}

export function createHolographicCore(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
  camera.position.set(0, 0, 14);

  const nucleusGroup = new THREE.Group();
  scene.add(nucleusGroup);
  const core = new THREE.Group();
  nucleusGroup.add(core);
  core.scale.setScalar(CORE_BASE_SCALE);

  const coreSphere = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.5, 1),
    new THREE.MeshBasicMaterial({
      color: 0xd99a36,
      wireframe: true,
      transparent: true,
      opacity: 0.32,
    }),
  );
  core.add(coreSphere);

  const rings = [];
  [
    { radius: 1.48, x: 0.18, y: 0.14, speed: 0.12, opacity: 0.52 },
    { radius: 1.92, x: 0.92, y: 0.2, speed: -0.085, opacity: 0.4 },
    { radius: 2.42, x: 1.27, y: -0.32, speed: 0.055, opacity: 0.3 },
    { radius: 2.9, x: -0.46, y: 0.85, speed: -0.038, opacity: 0.22 },
  ].forEach((config, index) => {
    const ring = new THREE.Group();
    const line = new THREE.LineLoop(
      makeOrbitPoints(config.radius, 220, index % 2 ? 0.83 : 1),
      new THREE.LineBasicMaterial({
        color: index === 1 ? 0xffd995 : 0xd99a36,
        transparent: true,
        opacity: config.opacity,
      }),
    );
    ring.add(line);
    ring.rotation.set(config.x, config.y, index * 0.36);
    core.add(ring);
    rings.push({ group: ring, speed: config.speed });
  });

  const orbitMarkers = new THREE.Group();
  for (let index = 0; index < 10; index += 1) {
    const marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(index % 2 ? 0.044 : 0.028, 0),
      new THREE.MeshBasicMaterial({
        color: index % 2 ? 0xffd995 : 0xd99a36,
        transparent: true,
        opacity: 0.94,
      }),
    );
    const angle = (index / 10) * Math.PI * 2;
    marker.position.set(Math.cos(angle) * (2.5 + (index % 2) * 0.22), Math.sin(angle) * 1.58, 0.03);
    orbitMarkers.add(marker);
  }
  orbitMarkers.rotation.set(0.83, -0.28, 0.1);
  core.add(orbitMarkers);

  const platform = new THREE.Group();
  [
    { radius: 2.05, opacity: 0.31, width: 0.012 },
    { radius: 2.34, opacity: 0.18, width: 0.008 },
    { radius: 2.68, opacity: 0.1, width: 0.006 },
  ].forEach(({ radius, opacity, width }) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, width, 5, 192),
      new THREE.MeshBasicMaterial({
        color: 0xd99a36,
        transparent: true,
        opacity,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(1.22, 1, 0.82);
    platform.add(ring);
  });
  const platformTicks = [];
  for (let index = 0; index < 64; index += 1) {
    const angle = (index / 64) * Math.PI * 2;
    const radius = index % 4 === 0 ? 2.52 : 2.59;
    platformTicks.push(
      new THREE.Vector3(Math.cos(angle) * 2.47, 0, Math.sin(angle) * 2.47),
      new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius),
    );
  }
  const tickGeometry = new THREE.BufferGeometry().setFromPoints(platformTicks);
  platform.add(new THREE.LineSegments(
    tickGeometry,
    new THREE.LineBasicMaterial({
      color: 0xffd995,
      transparent: true,
      opacity: 0.36,
    }),
  ));
  platform.position.y = -1.75;
  core.add(platform);

  const particles = new THREE.Points(
    makeParticleField(),
    new THREE.PointsMaterial({
      size: 0.018,
      vertexColors: true,
      transparent: true,
      opacity: 0.86,
      sizeAttenuation: true,
    }),
  );
  nucleusGroup.add(particles);
  const orbitalParticles = makeOrbitalParticles();
  core.add(orbitalParticles);

  const energyRings = [];
  for (let index = 0; index < 3; index += 1) {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.02, 0.008, 5, 128),
      new THREE.MeshBasicMaterial({
        color: 0xffd995,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      }),
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.position.z = -0.25 - index * 0.08;
    core.add(mesh);
    energyRings.push(mesh);
  }

  let state = "standby";
  let needsRender = true;
  let zoomScale = 1;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const appShell = canvas.closest(".app-shell");
  const pointerArea = appShell.querySelector(".core-wrap");
  const centerLabel = appShell.querySelector(".core-center-label");
  const centerLabelPosition = new THREE.Vector3();
  const handleWheel = (event) => {
    event.preventDefault();
    zoomBy(Math.exp(-event.deltaY * 0.0012));
  };
  const setZoom = (nextScale) => {
    zoomScale = THREE.MathUtils.clamp(nextScale, CORE_ZOOM_LIMITS.min, CORE_ZOOM_LIMITS.max);
    nucleusGroup.scale.setScalar(zoomScale);
    needsRender = true;
    if (reducedMotion && !document.hidden) renderReducedMotionFrame();
  };
  const zoomBy = (factor) => setZoom(zoomScale * factor);
  const resetView = () => {
    zoomScale = 1;
    nucleusGroup.scale.setScalar(zoomScale);
    needsRender = true;
    if (reducedMotion && !document.hidden) renderReducedMotionFrame();
  };
  const handleCoreControl = (event) => {
    const button = event.target.closest("[data-core-action]");
    if (!button) return;
    const action = button.dataset.coreAction;
    if (action === "zoom-in") zoomBy(1.15);
    else if (action === "zoom-out") zoomBy(1 / 1.15);
    else if (action === "reset") resetView();
    if (reducedMotion && !document.hidden) renderReducedMotionFrame();
  };
  pointerArea.addEventListener("wheel", handleWheel, { passive: false });
  pointerArea.addEventListener("click", handleCoreControl);
  const updateCamera = (width, height) => {
    const aspect = width / height;
    camera.aspect = aspect;
    const distance =
      CORE_SCENE_RADIUS /
      (CORE_FRAME_MARGIN * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(aspect, 1));
    camera.position.set(0, 0, distance);
    camera.lookAt(0, 0, 0);
    rings.forEach((ring) => {
      if (ring.responsive) ring.group.scale.x = Math.max(1, Math.min(aspect, 2.8));
    });
    camera.updateProjectionMatrix();
  };
  const updateCenterLabelPosition = () => {
    camera.updateMatrixWorld();
    core.getWorldPosition(centerLabelPosition).project(camera);
    centerLabel.style.setProperty("--core-label-offset-x", `${centerLabelPosition.x * window.innerWidth / 2}px`);
    centerLabel.style.setProperty("--core-label-offset-y", `${-centerLabelPosition.y * window.innerHeight / 2}px`);
  };
  const resizeRenderer = () => {
    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.6);
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    updateCamera(width, height);
    updateCenterLabelPosition();
    needsRender = true;
  };
  let resolutionQuery;
  const watchPixelRatio = () => {
    resolutionQuery?.removeEventListener("change", handleResolutionChange);
    resolutionQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    resolutionQuery.addEventListener("change", handleResolutionChange, { once: true });
  };
  const handleResolutionChange = () => {
    resizeRenderer();
    watchPixelRatio();
  };
  const handleWindowResize = () => resizeRenderer();

  window.addEventListener("resize", handleWindowResize, { passive: true });
  watchPixelRatio();
  resizeRenderer();

  const clock = new THREE.Clock();
  const renderReducedMotionFrame = () => {
    if (!needsRender) return;
    energyRings.forEach((ring) => {
      ring.scale.setScalar(0.85);
      ring.material.opacity = state === "speaking" ? 0.22 : state === "listening" ? 0.12 : 0;
    });
    updateCenterLabelPosition();
    renderer.render(scene, camera);
    needsRender = false;
  };
  renderer.setAnimationLoop(() => {
    if (document.hidden) return;
    const delta = Math.min(clock.getDelta(), 0.04);
    const elapsed = clock.elapsedTime;
    if (reducedMotion) {
      renderReducedMotionFrame();
      return;
    }
    const active = state !== "standby" && state !== "error";
    const multiplier = state === "processing" ? 2.6 : state === "listening" ? 1.7 : state === "speaking" ? 1.35 : 1;
    rings.forEach(({ group, speed }) => {
      group.rotation.z += delta * speed * multiplier;
    });
    coreSphere.rotation.y += delta * (state === "processing" ? 0.16 : 0.045);
    coreSphere.rotation.x = Math.sin(elapsed * 0.27) * 0.075;
    platform.rotation.y += delta * 0.018;
    particles.rotation.y += delta * (state === "processing" ? 0.12 : 0.027);
    particles.rotation.x = Math.sin(elapsed * 0.11) * 0.08;
    orbitalParticles.rotation.y += delta * (state === "processing" ? 0.1 : active ? 0.06 : 0.025);

    energyRings.forEach((ring, index) => {
      if (state === "speaking" || state === "listening") {
        const cycle = (elapsed * (state === "speaking" ? 0.9 : 0.55) + index / 3) % 1;
        ring.scale.setScalar(0.85);
        ring.material.opacity = Math.sin(cycle * Math.PI) * (state === "speaking" ? 0.42 : 0.2);
      } else {
        ring.scale.setScalar(0.85);
        ring.material.opacity = 0;
      }
    });

    if (!reducedMotion) {
      orbitMarkers.rotation.y += delta * 0.12 * multiplier;
      orbitMarkers.rotation.z -= delta * 0.05;
    }
    updateCenterLabelPosition();
    renderer.render(scene, camera);
  });

  const handleVisibilityChange = () => {
    needsRender = true;
    if (!document.hidden && reducedMotion) {
      renderReducedMotionFrame();
    }
  };
  document.addEventListener("visibilitychange", handleVisibilityChange);

  return {
    setVisible(visible) {
      nucleusGroup.visible = visible;
      needsRender = true;
      if (reducedMotion && !document.hidden) renderReducedMotionFrame();
    },
    setState(nextState) {
      const next = CORE_STATES.has(nextState) ? nextState : "standby";
      if (state === next) return;
      state = next;
      needsRender = true;
      if (reducedMotion && !document.hidden) renderReducedMotionFrame();
    },
    destroy() {
      renderer.setAnimationLoop(null);
      window.removeEventListener("resize", handleWindowResize);
      resolutionQuery?.removeEventListener("change", handleResolutionChange);
      pointerArea.removeEventListener("wheel", handleWheel);
      pointerArea.removeEventListener("click", handleCoreControl);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      scene.traverse((object) => {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
        else object.material?.dispose();
      });
      renderer.dispose();
    },
    setZoom,
    zoomBy,
    resetView,
  };
}

export function createAmbientHologram(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: "low-power",
  });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.15));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40);
  camera.position.set(0, 0, 9.5);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let needsRender = true;
  const earthTexture = new THREE.TextureLoader().load(
    "/assets/earth_texture.jpg",
    () => {
      needsRender = true;
      if (reducedMotion && !document.hidden) renderer.render(scene, camera);
    },
    undefined,
    (error) => console.error("Failed to load local Earth texture", error),
  );
  earthTexture.colorSpace = THREE.SRGBColorSpace;

  const globe = new THREE.Group();
  scene.add(globe);
  const earthMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 64, 48),
    new THREE.MeshBasicMaterial({
      map: earthTexture,
      color: 0xffffff,
    }),
  );
  globe.add(earthMesh);

  const orbitGroups = [];
  [
    { radius: 2.8, yScale: 0.48, x: 0.8, z: 0.15, opacity: 0.14 },
    { radius: 3.2, yScale: 0.34, x: -0.55, z: 0.8, opacity: 0.09 },
  ].forEach(({ radius, yScale, x, z, opacity }) => {
    const orbit = new THREE.Group();
    orbit.add(new THREE.LineLoop(
      makeOrbitPoints(radius, 144, yScale),
      new THREE.LineBasicMaterial({
        color: 0xffbf00,
        transparent: true,
        opacity,
      }),
    ));
    orbit.rotation.set(x, 0.2, z);
    globe.add(orbit);
    orbitGroups.push(orbit);
  });

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(2.38, 48, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffbf00,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  atmosphere.renderOrder = 1;
  globe.add(atmosphere);

  const weatherField = new THREE.Group();
  [2.55, 2.7, 2.85].forEach((radius, index) => {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.006, 4, 128),
      new THREE.MeshBasicMaterial({
        color: index === 1 ? 0xffd45c : 0xffbf00,
        transparent: true,
        opacity: 0.14 - index * 0.025,
      }),
    );
    band.rotation.set(Math.PI / 2 + index * 0.18, index * 0.35, 0);
    weatherField.add(band);
  });
  globe.add(weatherField);

  const networkField = new THREE.Group();
  for (let index = 0; index < 14; index += 1) {
    const start = new THREE.Vector3().randomDirection().multiplyScalar(2.25);
    const end = new THREE.Vector3().randomDirection().multiplyScalar(2.25);
    const midpoint = start.clone().add(end).multiplyScalar(0.5).normalize().multiplyScalar(2.9);
    const curve = new THREE.QuadraticBezierCurve3(start, midpoint, end);
    networkField.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(curve.getPoints(24)),
      new THREE.LineBasicMaterial({
        color: 0xffbf00,
        transparent: true,
        opacity: 0.17,
      }),
    ));
    const node = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.035, 0),
      new THREE.MeshBasicMaterial({
        color: 0xffd45c,
        transparent: true,
        opacity: 0.62,
      }),
    );
    node.position.copy(start);
    networkField.add(node);
  }
  globe.add(networkField);

  const systemField = new THREE.Group();
  [2.45, 2.8, 3.15].forEach((radius, index) => {
    const ring = new THREE.LineLoop(
      makeOrbitPoints(radius, 128, 0.72),
      new THREE.LineBasicMaterial({
        color: 0xffbf00,
        transparent: true,
        opacity: 0.11,
      }),
    );
    ring.rotation.set(index * 0.4, index * 0.6, index * 0.2);
    systemField.add(ring);
  });
  globe.add(systemField);

  const particles = new THREE.Points(
    makeParticleField(420),
    new THREE.PointsMaterial({
      size: 0.014,
      vertexColors: true,
      transparent: true,
      opacity: 0.46,
      sizeAttenuation: true,
    }),
  );
  globe.add(particles);

  const profiles = {
    command: { shell: true, weather: false, network: false, system: false, orbits: true, scale: 1, speed: 0.035 },
    weather: { shell: true, weather: true, network: false, system: false, orbits: false, scale: 1.14, speed: 0.055 },
    intelligence: { shell: true, weather: false, network: true, system: false, orbits: false, scale: 0.88, speed: 0.09 },
    system: { shell: false, weather: false, network: false, system: true, orbits: false, scale: 1, speed: 0.025 },
    navigation: { shell: true, weather: false, network: true, system: false, orbits: true, scale: 0.62, speed: 0.045 },
  };
  weatherField.visible = false;
  networkField.visible = false;
  systemField.visible = false;
  atmosphere.visible = false;
  orbitGroups.forEach((orbit) => {
    orbit.visible = false;
  });
  let environment = "";
  let rotationSpeed = profiles.command.speed;
  let targetRotationSpeed = rotationSpeed;
  let scale = profiles.command.scale;
  let targetScale = scale;
  let targetPositionY = 0;
  let lastFrameTime = 0;
  const clock = new THREE.Clock();

  const resize = () => {
    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    needsRender = true;
    if (reducedMotion && !document.hidden) renderer.render(scene, camera);
  };
  window.addEventListener("resize", resize, { passive: true });
  resize();

  renderer.setAnimationLoop((time) => {
    if (document.hidden || (reducedMotion && !needsRender)) return;
    if (!reducedMotion && time - lastFrameTime < 33) return;
    lastFrameTime = time;
    const delta = Math.min(clock.getDelta(), 0.04);
    const ease = 1 - Math.exp(-delta * 2.4);
    rotationSpeed += (targetRotationSpeed - rotationSpeed) * ease;
    scale += (targetScale - scale) * ease;
    globe.scale.setScalar(scale);
    globe.position.y += (targetPositionY - globe.position.y) * ease;
    earthMesh.rotation.y += delta * rotationSpeed;
    renderer.render(scene, camera);
    needsRender = false;
  });

  const handleVisibilityChange = () => {
    needsRender = true;
    if (!document.hidden && reducedMotion) renderer.render(scene, camera);
  };
  document.addEventListener("visibilitychange", handleVisibilityChange);

  return {
    setEnvironment(nextEnvironment) {
      const next = profiles[nextEnvironment] ? nextEnvironment : "command";
      if (next === environment) return;
      environment = next;
      const profile = profiles[next];
      earthMesh.visible = profile.shell;
      atmosphere.visible = profile.weather || next === "navigation";
      weatherField.visible = profile.weather;
      networkField.visible = profile.network;
      systemField.visible = profile.system;
      orbitGroups.forEach((orbit) => {
        orbit.visible = profile.orbits;
      });
      targetScale = profile.scale;
      targetRotationSpeed = profile.speed;
      targetPositionY = next === "navigation" ? 0.6 : 0;
      needsRender = true;
      if (reducedMotion && !document.hidden) renderer.render(scene, camera);
    },
    setVisible(visible) {
      globe.visible = visible;
      needsRender = true;
      if (reducedMotion && !document.hidden) renderer.render(scene, camera);
    },
    destroy() {
      renderer.setAnimationLoop(null);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      scene.traverse((object) => {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
        else object.material?.dispose();
      });
      renderer.dispose();
    },
  };
}
