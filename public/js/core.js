import * as THREE from "/vendor/three/build/three.module.js";

const STATE_COLORS = {
  standby: 0xd99a36,
  listening: 0xffc66d,
  processing: 0xe9a64a,
  speaking: 0xffd995,
  error: 0xd57668,
};

const CORE_SCENE_RADIUS = 5.5;
const CORE_FRAME_MARGIN = 0.9;
const CORE_BASE_SCALE = 1.2;
const CORE_ZOOM_LIMITS = { min: 0.72, max: 1.4 };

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

function makeSphericalLattice(radius) {
  const lattice = new THREE.Group();
  const material = new THREE.LineBasicMaterial({
    color: 0xffd995,
    transparent: true,
    opacity: 0.13,
  });

  for (let step = -3; step <= 3; step += 1) {
    const latitude = (step / 4) * Math.PI * 0.48;
    const latitudeRadius = radius * Math.cos(latitude);
    const points = [];
    for (let index = 0; index < 96; index += 1) {
      const angle = (index / 96) * Math.PI * 2;
      points.push(
        new THREE.Vector3(
          Math.cos(angle) * latitudeRadius,
          Math.sin(latitude) * radius,
          Math.sin(angle) * latitudeRadius,
        ),
      );
    }
    lattice.add(new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(points),
      material,
    ));
  }

  for (let meridian = 0; meridian < 8; meridian += 1) {
    const points = [];
    for (let index = 0; index < 96; index += 1) {
      const angle = (index / 96) * Math.PI * 2;
      points.push(
        new THREE.Vector3(
          Math.cos(angle) * radius,
          Math.sin(angle) * radius,
          0,
        ),
      );
    }
    const line = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(points),
      material,
    );
    line.rotation.y = (meridian / 8) * Math.PI;
    lattice.add(line);
  }
  return lattice;
}

function makeOrbitalParticles(count = 56) {
  const positions = new Float32Array(count * 3);
  const parameters = Array.from({ length: count }, (_, index) => ({
    angle: (index / count) * Math.PI * 2,
    radius: 0.94 + ((index * 7) % 13) / 12 * 0.8,
    inclination: ((index % 9) - 4) * 0.13,
    phase: index * 1.71,
    speed: (0.22 + (index % 7) * 0.035) * (index % 2 ? 1 : -1),
  }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(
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
  return {
    points,
    update(elapsed, multiplier) {
      const position = geometry.attributes.position;
      parameters.forEach((particle, index) => {
        const angle = particle.angle + elapsed * particle.speed * multiplier;
        const x = Math.cos(angle) * particle.radius;
        const y = Math.sin(angle) * particle.radius * 0.72;
        const z = Math.sin(angle * 0.6 + particle.phase) * 0.19;
        const cosine = Math.cos(particle.inclination);
        const sine = Math.sin(particle.inclination);
        position.setXYZ(
          index,
          x,
          y * cosine - z * sine,
          y * sine + z * cosine,
        );
      });
      position.needsUpdate = true;
    },
  };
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
  camera.position.set(0, 1.8, 14);

  const core = new THREE.Group();
  scene.add(core);

  const coreSphere = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.77, 3),
    new THREE.MeshBasicMaterial({
      color: STATE_COLORS.standby,
      wireframe: true,
      transparent: true,
      opacity: 0.52,
    }),
  );
  core.add(coreSphere);

  const innerSphere = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.48, 2),
    new THREE.MeshBasicMaterial({
      color: 0xffd995,
      wireframe: true,
      transparent: true,
      opacity: 0.22,
    }),
  );
  core.add(innerSphere);
  const sphericalLattice = makeSphericalLattice(0.69);
  sphericalLattice.rotation.set(0.18, 0.27, -0.11);
  core.add(sphericalLattice);

  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.29, 32, 24),
    new THREE.MeshBasicMaterial({
      color: 0xd99a36,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
    }),
  );
  core.add(glow);

  const plasma = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 32, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffe8b8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
    }),
  );
  core.add(plasma);
  const plasmaShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 24, 18),
    new THREE.MeshBasicMaterial({
      color: 0xffc66d,
      transparent: true,
      opacity: 0.13,
      wireframe: true,
      blending: THREE.AdditiveBlending,
    }),
  );
  core.add(plasmaShell);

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
    rings.push({
      group: ring,
      speed: config.speed,
      baseX: config.x,
      baseY: config.y,
      phase: index * 1.37,
      orbitSpeed: 0.11 + index * 0.017,
      orbitX: 0.035 + index * 0.009,
      orbitY: 0.018 + index * 0.006,
    });
  });

  [
    { radius: 3.05, yScale: 0.83, x: 0.55, y: 0.1, speed: 0.026, opacity: 0.2 },
    { radius: 3.3, yScale: 0.76, x: 0.32, y: 0.2, speed: -0.018, opacity: 0.13 },
  ].forEach((config) => {
    const ring = new THREE.Group();
    ring.add(new THREE.LineLoop(
      makeOrbitPoints(config.radius, 256, config.yScale),
      new THREE.LineBasicMaterial({
        color: 0xffd995,
        transparent: true,
        opacity: config.opacity,
      }),
    ));
    ring.rotation.set(config.x, config.y, 0);
    core.add(ring);
    rings.push({
      group: ring,
      speed: config.speed,
      responsive: true,
      baseX: config.x,
      baseY: config.y,
      phase: rings.length * 1.37,
      orbitSpeed: 0.11 + rings.length * 0.017,
      orbitX: 0.035 + rings.length * 0.009,
      orbitY: 0.018 + rings.length * 0.006,
    });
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
  scene.add(particles);
  const orbitalParticles = makeOrbitalParticles();
  orbitalParticles.update(0, 0.72);
  core.add(orbitalParticles.points);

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
  let pointerX = 0;
  let pointerY = 0;
  let pointerTargetX = 0;
  let pointerTargetY = 0;
  let coreRotationY = 0;
  let baseCameraDistance = 14;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pointerArea = canvas.parentElement;
  const handlePointerMove = (event) => {
    if (event.pointerType !== "mouse" || reducedMotion) return;
    const bounds = pointerArea.getBoundingClientRect();
    pointerTargetX = THREE.MathUtils.clamp(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -1, 1);
    pointerTargetY = THREE.MathUtils.clamp(((event.clientY - bounds.top) / bounds.height) * 2 - 1, -1, 1);
  };
  const resetPointer = (event) => {
    if (event.pointerType === "mouse") {
      pointerTargetX = 0;
      pointerTargetY = 0;
    }
  };
  pointerArea.addEventListener("pointermove", handlePointerMove);
  pointerArea.addEventListener("pointerleave", resetPointer);
  const updateCamera = (width, height) => {
    const aspect = width / height;
    camera.aspect = aspect;
    const distance =
      CORE_SCENE_RADIUS /
      (CORE_FRAME_MARGIN * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(aspect, 1));
    baseCameraDistance = distance;
    camera.position.set(0, 1.8, distance);
    camera.lookAt(0, 0, 0);
    rings.forEach((ring) => {
      if (ring.responsive) ring.group.scale.x = Math.max(1, Math.min(aspect, 2.8));
    });
    camera.updateProjectionMatrix();
  };
  const resizeRenderer = () => {
    const bounds = pointerArea.getBoundingClientRect();
    const width = Math.max(bounds.width, 1);
    const height = Math.max(bounds.height, 1);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.6);
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    updateCamera(width, height);
    needsRender = true;
  };
  const resizeObserver = new ResizeObserver(resizeRenderer);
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
  resizeObserver.observe(canvas.parentElement);
  resizeRenderer();

  const clock = new THREE.Clock();
  const targetColor = new THREE.Color();
  const renderReducedMotionFrame = () => {
    if (!needsRender) return;
    camera.position.set(0, 1.8, baseCameraDistance);
    camera.lookAt(0, 0, 0);
    core.scale.setScalar(CORE_BASE_SCALE * zoomScale);
    targetColor.setHex(STATE_COLORS[state] ?? STATE_COLORS.standby);
    coreSphere.material.color.copy(targetColor);
    innerSphere.material.color.copy(targetColor);
    glow.material.color.copy(targetColor);
    glow.material.opacity = state === "error" ? 0.18 : state === "standby" ? 0.085 : 0.16;
    energyRings.forEach((ring) => {
      ring.scale.setScalar(0.85);
      ring.material.opacity = state === "speaking" ? 0.22 : state === "listening" ? 0.12 : 0;
    });
    renderer.render(scene, camera);
    needsRender = false;
  };
  renderer.setAnimationLoop(() => {
    if (document.hidden) return;
    const delta = Math.min(clock.getDelta(), 0.04);
    const elapsed = clock.elapsedTime;
    const pointerEase = 1 - Math.exp(-delta * 4.5);
    pointerX += (pointerTargetX - pointerX) * pointerEase;
    pointerY += (pointerTargetY - pointerY) * pointerEase;
    if (reducedMotion) {
      renderReducedMotionFrame();
      return;
    }
    const active = state !== "standby" && state !== "error";
    const multiplier = state === "processing" ? 2.6 : state === "listening" ? 1.7 : state === "speaking" ? 1.35 : 1;
    camera.position.x = pointerX * 0.11 + Math.sin(elapsed * 0.2) * 0.065;
    camera.position.y = 1.8 + pointerY * 0.045 + Math.sin(elapsed * 0.17) * 0.035;
    camera.position.z = baseCameraDistance * (1 + Math.sin(elapsed * 0.31) * 0.012);
    camera.lookAt(0, 0, 0);
    targetColor.setHex(STATE_COLORS[state] ?? STATE_COLORS.standby);
    coreSphere.material.color.lerp(targetColor, Math.min(1, delta * 3.2));
    innerSphere.material.color.lerp(targetColor, Math.min(1, delta * 2));
    glow.material.color.lerp(targetColor, Math.min(1, delta * 2.5));
    rings.forEach(({ group, speed, baseX, baseY, phase, orbitSpeed, orbitX, orbitY }, index) => {
      const speedVariation = 1 + Math.sin(elapsed * (0.31 + index * 0.025) + phase) * 0.08;
      const ringMultiplier = multiplier * speedVariation;
      group.rotation.z += delta * speed * ringMultiplier;
      group.rotation.x = baseX + Math.sin(elapsed * (0.16 + index * 0.012) + phase) * 0.025 * multiplier + pointerY * (0.025 + index * 0.004);
      group.rotation.y = baseY + Math.cos(elapsed * (0.14 + index * 0.01) + phase) * 0.02 * multiplier + pointerX * (0.025 + index * 0.004);
      group.position.x = Math.cos(elapsed * orbitSpeed + phase) * orbitX;
      group.position.y = Math.sin(elapsed * orbitSpeed + phase) * orbitY;
    });
    coreRotationY += delta * (state === "processing" ? 0.16 : 0.045);
    core.rotation.y = coreRotationY + pointerX * 0.12;
    core.rotation.x = Math.sin(elapsed * 0.27) * 0.075 + pointerY * 0.09;
    const pulse = 1 + Math.sin(elapsed * (active ? 3.4 : 1.15)) * (active ? 0.035 : 0.012);
    core.scale.setScalar(CORE_BASE_SCALE * zoomScale * pulse);
    plasma.scale.setScalar(0.92 + Math.sin(elapsed * (active ? 2.8 : 1.2)) * (active ? 0.1 : 0.035));
    plasma.material.opacity = active ? 0.8 : 0.64;
    plasmaShell.rotation.y = elapsed * 0.12;
    plasmaShell.rotation.x = Math.sin(elapsed * 0.16) * 0.12;
    glow.material.opacity = state === "error" ? 0.18 : active ? 0.16 : 0.085;
    particles.rotation.y += delta * (state === "processing" ? 0.12 : 0.027);
    particles.rotation.x = Math.sin(elapsed * 0.11) * 0.08;
    particles.position.x = pointerX * 0.11;
    particles.position.y = -pointerY * 0.08;
    orbitalParticles.points.position.x = pointerX * 0.045;
    orbitalParticles.points.position.y = -pointerY * 0.04;
    orbitalParticles.update(elapsed, state === "processing" ? 1.9 : active ? 1.25 : 0.72);

    energyRings.forEach((ring, index) => {
      if (state === "speaking" || state === "listening") {
        const cycle = (elapsed * (state === "speaking" ? 0.9 : 0.55) + index / 3) % 1;
        ring.scale.setScalar(0.5 + cycle * 1.8);
        ring.material.opacity = Math.sin(cycle * Math.PI) * (state === "speaking" ? 0.42 : 0.2);
      } else {
        ring.material.opacity = 0;
      }
    });

    if (!reducedMotion) {
      orbitMarkers.rotation.y += delta * 0.12 * multiplier;
      orbitMarkers.rotation.z -= delta * 0.05;
    }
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
    setState(nextState) {
      const next = Object.hasOwn(STATE_COLORS, nextState) ? nextState : "standby";
      if (state === next) return;
      state = next;
      needsRender = true;
      if (reducedMotion && !document.hidden) renderReducedMotionFrame();
    },
    destroy() {
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      window.removeEventListener("resize", handleWindowResize);
      resolutionQuery?.removeEventListener("change", handleResolutionChange);
      pointerArea.removeEventListener("pointermove", handlePointerMove);
      pointerArea.removeEventListener("pointerleave", resetPointer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      scene.traverse((object) => {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
        else object.material?.dispose();
      });
      renderer.dispose();
    },
    setZoom(nextScale) {
      zoomScale = THREE.MathUtils.clamp(nextScale, CORE_ZOOM_LIMITS.min, CORE_ZOOM_LIMITS.max);
      needsRender = true;
      if (reducedMotion && !document.hidden) renderReducedMotionFrame();
    },
  };
}
