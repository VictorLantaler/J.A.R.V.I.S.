import * as THREE from "/vendor/three/build/three.module.js";
import { gsap } from "/vendor/gsap/index.js";

const COLORS = Object.freeze({
  background: 0x050403,
  deepAmber: 0x8A4B08,
  darkBronze: 0x59300F,
  agedGold: 0xB87922,
  amber: 0xE5A32E,
  energyGold: 0xFFC65C,
  champagne: 0xFFF1D6,
});

function createHexagonPath(radius, reverse = false) {
  const path = new THREE.Shape();
  for (let step = 0; step < 6; step += 1) {
    const index = reverse ? 5 - step : step;
    const angle = (index / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (step === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.closePath();
  return path;
}

function createHexPrism(radius, depth, bevel = 0) {
  const geometry = new THREE.ExtrudeGeometry(createHexagonPath(radius), {
    depth,
    bevelEnabled: bevel > 0,
    bevelSegments: bevel > 0 ? 2 : 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 1,
    steps: 1,
  });
  geometry.translate(0, 0, -depth / 2);
  geometry.computeVertexNormals();
  return geometry;
}

function createHexRing(radius, innerRadius, depth) {
  const shape = createHexagonPath(radius);
  shape.holes.push(createHexagonPath(innerRadius, true));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 1,
    steps: 1,
  });
  geometry.translate(0, 0, -depth / 2);
  geometry.computeVertexNormals();
  return geometry;
}

function createInstancedParts(geometry, material, transforms) {
  const parts = new THREE.InstancedMesh(geometry, material, transforms.length);
  const dummy = new THREE.Object3D();

  transforms.forEach((transform, index) => {
    const position = transform.position ?? {};
    const rotation = transform.rotation ?? {};
    const scale = transform.scale ?? [1, 1, 1];
    dummy.position.set(position.x ?? 0, position.y ?? 0, position.z ?? 0);
    dummy.rotation.set(rotation.x ?? 0, rotation.y ?? 0, rotation.z ?? 0);
    dummy.scale.set(scale[0], scale[1], scale[2]);
    dummy.updateMatrix();
    parts.setMatrixAt(index, dummy.matrix);
  });
  parts.instanceMatrix.needsUpdate = true;
  parts.computeBoundingSphere();
  return parts;
}

function createRadialPosition(radius, angle, z, radialOffset = 0, tangentOffset = 0) {
  return {
    x: (radius + radialOffset) * Math.cos(angle) - tangentOffset * Math.sin(angle),
    y: (radius + radialOffset) * Math.sin(angle) + tangentOffset * Math.cos(angle),
    z,
  };
}

function createRotatingRing({ radius, tube, segmentCount, z, baseMaterial, segmentMaterial }) {
  const ring = new THREE.Group();
  ring.position.z = z;
  ring.add(new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 12, 96),
    baseMaterial,
  ));

  const step = (Math.PI * 2) / segmentCount;
  const arc = step * 0.72;
  const segmentGeometry = new THREE.TorusGeometry(
    radius,
    tube * 0.7,
    8,
    24,
    arc,
  );
  ring.add(createInstancedParts(
    segmentGeometry,
    segmentMaterial,
    Array.from({ length: segmentCount }, (_, index) => ({
      rotation: { z: index * step + (step - arc) / 2 },
    })),
  ));

  const lugCount = Math.min(segmentCount, 8);
  ring.add(createInstancedParts(
    new THREE.BoxGeometry(tube * 2.8, tube * 1.15, 0.055),
    segmentMaterial,
    Array.from({ length: lugCount }, (_, index) => {
      const angle = (index / lugCount) * Math.PI * 2;
      return {
        position: {
          x: Math.cos(angle) * radius,
          y: Math.sin(angle) * radius,
          z: 0.015,
        },
        rotation: { z: angle },
      };
    }),
  ));
  return ring;
}

export function createQuantumCore(canvas) {
  if (!canvas || !window.WebGLRenderingContext) {
    throw new Error("WebGL não está disponível neste navegador.");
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.1 : 1.5));
  renderer.setClearColor(COLORS.background, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
  const CORE_ENERGY_RADIUS = 1.86;
  const CORE_VISUAL_BOOST = 3;
  const coilCount = lowPower ? 8 : 10;

  scene.add(new THREE.AmbientLight(COLORS.agedGold, 0.48));

  const keyLight = new THREE.DirectionalLight(COLORS.champagne, 1.7);
  keyLight.position.set(-3.2, 4.4, 5.5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(COLORS.energyGold, 1.15);
  rimLight.position.set(3.6, -2.4, 3.8);
  scene.add(rimLight);

  const centerLight = new THREE.PointLight(COLORS.energyGold, 2.6, 4.6, 2);
  centerLight.position.set(0, 0, 0.72);
  scene.add(centerLight);

  const darkMetal = new THREE.MeshStandardMaterial({
    color: COLORS.darkBronze,
    metalness: 0.84,
    roughness: 0.34,
  });
  const bronzeMetal = new THREE.MeshStandardMaterial({
    color: COLORS.deepAmber,
    metalness: 0.78,
    roughness: 0.3,
  });
  const agedGoldMetal = new THREE.MeshStandardMaterial({
    color: COLORS.agedGold,
    metalness: 0.82,
    roughness: 0.27,
  });
  const amberMetal = new THREE.MeshStandardMaterial({
    color: COLORS.amber,
    metalness: 0.64,
    roughness: 0.23,
    emissive: COLORS.deepAmber,
    emissiveIntensity: 0.62,
  });
  const coilGlowMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.energyGold,
    metalness: 0.36,
    roughness: 0.24,
    emissive: COLORS.amber,
    emissiveIntensity: 0.5,
  });
  const champagneMaterial = new THREE.MeshPhysicalMaterial({
    color: COLORS.champagne,
    metalness: 0.18,
    roughness: 0.18,
    emissive: COLORS.energyGold,
    emissiveIntensity: 1.05,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });

  const root = new THREE.Group();
  const outerHousing = new THREE.Group();
  const coilLayer = new THREE.Group();
  root.add(outerHousing, coilLayer);
  scene.add(root);

  outerHousing.add(new THREE.Mesh(
    new THREE.TorusGeometry(1.7, 0.105, 16, 128),
    darkMetal,
  ));
  const innerRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.56, 0.026, 10, 112),
    agedGoldMetal,
  );
  innerRim.position.z = 0.035;
  outerHousing.add(innerRim);

  const outerSegments = 12;
  outerHousing.add(createInstancedParts(
    new THREE.BoxGeometry(0.34, 0.22, 0.15),
    bronzeMetal,
    Array.from({ length: outerSegments }, (_, index) => {
      const angle = (index / outerSegments) * Math.PI * 2;
      return {
        position: createRadialPosition(1.68, angle, 0.07),
        rotation: { z: angle + Math.PI / 2 },
      };
    }),
  ));

  const housingBolts = [];
  for (let index = 0; index < outerSegments; index += 1) {
    const angle = (index / outerSegments) * Math.PI * 2;
    for (const tangentOffset of [-0.105, 0.105]) {
      housingBolts.push({
        position: createRadialPosition(1.68, angle, 0.16, 0, tangentOffset),
        rotation: { x: Math.PI / 2, z: angle + Math.PI / 2 },
      });
    }
  }
  outerHousing.add(createInstancedParts(
    new THREE.CylinderGeometry(0.024, 0.024, 0.022, 8),
    agedGoldMetal,
    housingBolts,
  ));

  const braceCount = 8;
  outerHousing.add(createInstancedParts(
    new THREE.BoxGeometry(0.31, 0.075, 0.085),
    agedGoldMetal,
    Array.from({ length: braceCount }, (_, index) => {
      const angle = ((index + 0.5) / braceCount) * Math.PI * 2;
      return {
        position: createRadialPosition(1.42, angle, 0.025),
        rotation: { z: angle },
      };
    }),
  ));

  const moduleTransforms = Array.from({ length: coilCount }, (_, index) => {
    const angle = (index / coilCount) * Math.PI * 2;
    return {
      angle,
      position: createRadialPosition(1.18, angle, 0.045),
      rotation: { z: angle },
    };
  });
  coilLayer.add(createInstancedParts(
    new THREE.BoxGeometry(0.38, 0.34, 0.12),
    darkMetal,
    moduleTransforms,
  ));

  const coilRailTransforms = [];
  const coilLoopTransforms = [];
  const coilBoltTransforms = [];
  for (const { angle } of moduleTransforms) {
    for (const radialOffset of [-0.145, 0.145]) {
      coilRailTransforms.push({
        position: createRadialPosition(1.18, angle, 0.115, radialOffset),
        rotation: { z: angle },
      });
    }
    for (const radialOffset of [-0.09, 0, 0.09]) {
      coilLoopTransforms.push({
        position: createRadialPosition(1.18, angle, 0.125, radialOffset),
        rotation: { z: angle },
      });
    }
    for (const radialOffset of [-0.14, 0.14]) {
      for (const tangentOffset of [-0.11, 0.11]) {
        coilBoltTransforms.push({
          position: createRadialPosition(1.18, angle, 0.13, radialOffset, tangentOffset),
          rotation: { x: Math.PI / 2, z: angle },
        });
      }
    }
  }
  coilLayer.add(createInstancedParts(
    new THREE.BoxGeometry(0.055, 0.25, 0.07),
    agedGoldMetal,
    coilRailTransforms,
  ));
  coilLayer.add(createInstancedParts(
    new THREE.TorusGeometry(0.074, 0.018, 8, 20),
    amberMetal,
    coilLoopTransforms,
  ));
  coilLayer.add(createInstancedParts(
    new THREE.CylinderGeometry(0.018, 0.018, 0.018, 6),
    agedGoldMetal,
    coilBoltTransforms,
  ));

  const rings = [
    createRotatingRing({
      radius: 0.66,
      tube: 0.045,
      segmentCount: 6,
      z: 0.19,
      baseMaterial: darkMetal,
      segmentMaterial: amberMetal,
    }),
    createRotatingRing({
      radius: 0.94,
      tube: 0.038,
      segmentCount: 8,
      z: 0.16,
      baseMaterial: bronzeMetal,
      segmentMaterial: agedGoldMetal,
    }),
    createRotatingRing({
      radius: 1.49,
      tube: 0.052,
      segmentCount: 12,
      z: 0.13,
      baseMaterial: darkMetal,
      segmentMaterial: amberMetal,
    }),
  ];
  rings.forEach((ring) => root.add(ring));

  const coreAssembly = new THREE.Group();
  coreAssembly.position.z = 0.31;
  root.add(coreAssembly);

  coreAssembly.add(new THREE.Mesh(
    createHexPrism(0.49, 0.18, 0.018),
    darkMetal,
  ));

  const coreBezel = new THREE.Mesh(createHexRing(0.46, 0.36, 0.06), agedGoldMetal);
  coreBezel.position.z = 0.115;
  coreAssembly.add(coreBezel);

  const energyPulse = new THREE.Group();
  energyPulse.position.z = 0.105;
  energyPulse.add(new THREE.Mesh(
    createHexPrism(0.35, 0.085, 0.012),
    amberMetal,
  ));
  const innerCrystal = new THREE.Mesh(
    createHexPrism(0.235, 0.065, 0.01),
    champagneMaterial,
  );
  innerCrystal.position.z = 0.085;
  energyPulse.add(innerCrystal);

  const energyCap = new THREE.Mesh(
    createHexPrism(0.135, 0.035, 0.006),
    coilGlowMaterial,
  );
  energyCap.position.z = 0.14;
  energyPulse.add(energyCap);
  coreAssembly.add(energyPulse);

  coreAssembly.add(createInstancedParts(
    new THREE.BoxGeometry(0.065, 0.018, 0.024),
    coilGlowMaterial,
    Array.from({ length: 6 }, (_, index) => {
      const angle = (index / 6) * Math.PI * 2;
      return {
        position: {
          x: Math.cos(angle) * 0.405,
          y: Math.sin(angle) * 0.405,
          z: 0.15,
        },
        rotation: { z: angle },
      };
    }),
  ));

  const stateProfiles = {
    standby: { intensity: 0.72, pulse: 0.94 },
    listening: { intensity: 0.88, pulse: 1.04 },
    processing: { intensity: 1, pulse: 1.12 },
  };
  let state = "standby";
  let visible = true;
  const stateValues = { ...stateProfiles.standby };
  const corePulse = { value: 1 };
  const mechanicalMotion = { value: 0 };
  const pulseTween = gsap.to(corePulse, {
    value: 1.055,
    duration: 2.1,
    ease: "sine.inOut",
    repeat: -1,
    yoyo: true,
    paused: reducedMotion,
  });
  const mechanicalTween = gsap.to(mechanicalMotion, {
    value: 1,
    duration: 3.6,
    ease: "sine.inOut",
    repeat: -1,
    yoyo: true,
    paused: reducedMotion,
  });
  const ringTweens = rings.map((ring, index) => gsap.to(ring.rotation, {
    z: index === 1 ? -Math.PI * 2 : Math.PI * 2,
    duration: [54, 82, 116][index],
    ease: "none",
    repeat: -1,
    paused: reducedMotion,
  }));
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.1 : 1.5));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const aspectFit = Math.max(Math.min(camera.aspect, 1), 0.72);
    const distance = (CORE_ENERGY_RADIUS * CORE_VISUAL_BOOST * 1.08) /
      (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspectFit);
    camera.position.set(0, 0, distance);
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
    const normalized = nextState === "listening"
      ? "listening"
      : nextState === "processing" || nextState === "speaking"
        ? "processing"
        : "standby";
    if (normalized === state) return;
    state = normalized;
    gsap.killTweensOf(stateValues);
    stateTimeline?.kill();
    stateTimeline = gsap.timeline({
      defaults: { duration: reducedMotion ? 0 : 0.55, ease: "power2.out" },
    });
    stateTimeline.to(stateValues, stateProfiles[state]);
  };

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    if (document.hidden || !visible) return;
    const elapsed = clock.getElapsedTime();
    syncCenterLabelScale();

    if (!reducedMotion) {
      keyLight.position.x = -3.2 + Math.sin(elapsed * 0.16) * 0.4;
      coilLayer.rotation.z = (mechanicalMotion.value - 0.5) * 0.008;
    }

    const pulse = corePulse.value * stateValues.pulse;
    energyPulse.scale.setScalar(corePulse.value);
    centerLight.intensity = 2.6 * stateValues.intensity * pulse;
    champagneMaterial.emissiveIntensity = 0.72 * stateValues.intensity * pulse;
    coilGlowMaterial.emissiveIntensity =
      0.32 + mechanicalMotion.value * 0.28 * stateValues.intensity;
    amberMetal.emissiveIntensity = 0.38 + stateValues.intensity * 0.24;
    renderer.render(scene, camera);
  });

  const handleVisibilityChange = () => {
    if (!document.hidden && reducedMotion) renderer.render(scene, camera);
  };
  document.addEventListener("visibilitychange", handleVisibilityChange);

  return {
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
      mechanicalTween.kill();
      ringTweens.forEach((tween) => tween.kill());
      stateTimeline?.kill();
      renderer.setAnimationLoop(null);
      window.removeEventListener("resize", resize);
      resizeObserver?.disconnect();
      pointerArea.removeEventListener("wheel", handleWheel);
      pointerArea.removeEventListener("click", handleCoreControl);
      document.removeEventListener("visibilitychange", handleVisibilityChange);

      const geometries = new Set();
      const materials = new Set();
      scene.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry);
        if (Array.isArray(object.material)) {
          object.material.forEach((material) => materials.add(material));
        } else if (object.material) {
          materials.add(object.material);
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      renderer.dispose();
    },
  };
}
