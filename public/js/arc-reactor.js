import * as THREE from "three";
import { RoomEnvironment } from "/vendor/three/examples/jsm/environments/RoomEnvironment.js";

const PALETTES = Object.freeze({
  amber: {
    accent: 0xffa51c,
    core: 0xffe6a3,
    glow: 0xff8a00,
  },
  cyan: {
    accent: 0x20cfff,
    core: 0xd7fcff,
    glow: 0x00aee8,
  },
});

function createMaterial(color, metalness, roughness, options = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, ...options });
}

function createArcReactorModel() {
  const reactor = new THREE.Group();
  const rotor = new THREE.Group();
  const disposables = [];
  const steel = createMaterial(0xb9c7ce, 0.94, 0.24);
  const brightSteel = createMaterial(0xe4edf0, 0.91, 0.16);
  const darkSteel = createMaterial(0x26343c, 0.92, 0.38);
  const gasket = createMaterial(0x101b22, 0.34, 0.62);
  const accent = createMaterial(PALETTES.amber.accent, 0.62, 0.2, {
    emissive: PALETTES.amber.glow,
    emissiveIntensity: 0.62,
  });
  const lens = createMaterial(PALETTES.amber.core, 0.22, 0.13, {
    emissive: PALETTES.amber.glow,
    emissiveIntensity: 2.1,
  });
  const glow = new THREE.MeshBasicMaterial({
    color: PALETTES.amber.glow,
    transparent: true,
    opacity: 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const materials = { steel, brightSteel, darkSteel, gasket, accent, lens, glow };

  const addMesh = (geometry, material, parent = reactor) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    disposables.push(geometry);
    return mesh;
  };
  const addCylinder = (radius, depth, material, parent = reactor, sides = 64) => {
    const mesh = addMesh(new THREE.CylinderGeometry(radius, radius, depth, sides), material, parent);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  };
  const addRing = (radius, tube, material, z, parent = reactor) => {
    const mesh = addMesh(new THREE.TorusGeometry(radius, tube, 10, 80), material, parent);
    mesh.position.z = z;
    return mesh;
  };

  addCylinder(0.91, 0.2, darkSteel);
  addCylinder(0.83, 0.12, gasket, reactor, 48);
  addRing(0.9, 0.075, steel, 0.11);
  addRing(0.83, 0.022, brightSteel, 0.17);
  addRing(0.75, 0.044, darkSteel, 0.18);
  addRing(0.68, 0.018, accent, 0.19);

  for (let index = 0; index < 12; index += 1) {
    const angle = (index / 12) * Math.PI * 2;
    const segment = addMesh(new THREE.BoxGeometry(0.19, 0.105, 0.09), index % 3 === 0 ? brightSteel : steel);
    segment.position.set(Math.cos(angle) * 0.75, Math.sin(angle) * 0.75, 0.18);
    segment.rotation.z = angle;

    const slot = addMesh(new THREE.BoxGeometry(0.09, 0.025, 0.018), darkSteel);
    slot.position.set(Math.cos(angle) * 0.58, Math.sin(angle) * 0.58, 0.17);
    slot.rotation.z = angle;
  }

  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2;
    const bolt = addCylinder(0.036, 0.035, index % 2 === 0 ? brightSteel : steel, reactor, 12);
    bolt.position.set(Math.cos(angle) * 0.88, Math.sin(angle) * 0.88, 0.17);
  }

  reactor.add(rotor);
  addRing(0.51, 0.032, brightSteel, 0.19, rotor);
  addRing(0.43, 0.022, accent, 0.21, rotor);
  for (let index = 0; index < 6; index += 1) {
    const angle = (index / 6) * Math.PI * 2;
    const spoke = addMesh(new THREE.BoxGeometry(0.36, 0.072, 0.075), steel, rotor);
    spoke.position.set(Math.cos(angle) * 0.47, Math.sin(angle) * 0.47, 0.2);
    spoke.rotation.z = angle;

    const contact = addMesh(new THREE.BoxGeometry(0.115, 0.12, 0.09), brightSteel, rotor);
    contact.position.set(Math.cos(angle) * 0.61, Math.sin(angle) * 0.61, 0.21);
    contact.rotation.z = angle;
  }

  addCylinder(0.34, 0.12, darkSteel, reactor, 12).rotation.z = Math.PI / 6;
  addRing(0.315, 0.035, brightSteel, 0.27);
  addRing(0.268, 0.024, accent, 0.29);
  const core = addCylinder(0.235, 0.085, lens, reactor, 6);
  core.rotation.z = Math.PI / 6;
  const coreGlow = addMesh(new THREE.CircleGeometry(0.29, 48), glow);
  coreGlow.position.z = 0.32;

  const light = new THREE.PointLight(PALETTES.amber.glow, 1.9, 2.4);
  light.position.set(0, 0, 0.48);
  reactor.add(light);

  return {
    reactor,
    rotor,
    materials,
    light,
    disposables,
    setPalette(palette) {
      accent.color.setHex(palette.accent);
      accent.emissive.setHex(palette.glow);
      lens.color.setHex(palette.core);
      lens.emissive.setHex(palette.glow);
      glow.color.setHex(palette.glow);
      light.color.setHex(palette.glow);
    },
  };
}

function disposeRoomEnvironment(environment) {
  environment.traverse((object) => {
    object.geometry?.dispose();
    if (Array.isArray(object.material)) {
      object.material.forEach((material) => material.dispose());
    } else {
      object.material?.dispose();
    }
  });
}

export function createArcReactorMark(canvas) {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new TypeError("O Arc Reactor precisa de um elemento canvas.");
  }
  if (!window.WebGLRenderingContext) {
    throw new Error("WebGL não está disponível para renderizar o Arc Reactor.");
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1.2, 1.2, 1.2, -1.2, 0.1, 8);
  camera.position.set(0, 0, 3.8);
  camera.lookAt(0, 0, 0);

  const ambient = new THREE.HemisphereLight(0xdce9f2, 0x1c2931, 1.3);
  scene.add(ambient);
  const keyLight = new THREE.DirectionalLight(0xffffff, 3.1);
  keyLight.position.set(-2.2, 2.6, 3.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(256, 256);
  keyLight.shadow.camera.left = -1.4;
  keyLight.shadow.camera.right = 1.4;
  keyLight.shadow.camera.top = 1.4;
  keyLight.shadow.camera.bottom = -1.4;
  keyLight.shadow.radius = 3;
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0x94c9e8, 1.55);
  fillLight.position.set(2.4, -1.2, 1.6);
  scene.add(fillLight);

  const environment = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environmentMap = pmrem.fromScene(environment, 0.04).texture;
  scene.environment = environmentMap;
  pmrem.dispose();
  disposeRoomEnvironment(environment);

  const model = createArcReactorModel();
  scene.add(model.reactor);
  model.reactor.traverse((object) => {
    if (object.isMesh) object.receiveShadow = true;
  });

  const app = canvas.closest(".app-shell");
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let visible = true;
  let disposed = false;
  let previousPalette = "";

  const render = () => {
    if (!disposed && visible && !document.hidden) renderer.render(scene, camera);
  };
  const startAnimation = () => {
    if (!disposed && visible && !document.hidden && !prefersReducedMotion.matches) {
      renderer.setAnimationLoop(animate);
    }
  };
  const resize = () => {
    const bounds = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(bounds.width));
    const height = Math.max(1, Math.round(bounds.height));
    renderer.setSize(width, height, false);
    render();
  };
  const updatePalette = () => {
    const paletteName = app?.dataset.environment === "intelligence" ? "cyan" : "amber";
    if (paletteName === previousPalette) return;
    previousPalette = paletteName;
    model.setPalette(PALETTES[paletteName]);
    render();
  };
  const animate = (time = 0) => {
    if (disposed || document.hidden || !visible) return;
    const seconds = time * 0.001;
    model.rotor.rotation.z = seconds * 0.045;
    model.materials.lens.emissiveIntensity = 1.95 + Math.sin(seconds * 1.7) * 0.2;
    render();
  };

  const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
  resizeObserver?.observe(canvas);
  const visibilityObserver = typeof IntersectionObserver === "undefined"
    ? null
    : new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) {
          if (prefersReducedMotion.matches) render();
          else startAnimation();
        } else {
          renderer.setAnimationLoop(null);
        }
      });
  visibilityObserver?.observe(canvas);
  const paletteObserver = app
    ? new MutationObserver(updatePalette)
    : null;
  paletteObserver?.observe(app, { attributes: true, attributeFilter: ["data-environment"] });
  const handleVisibility = () => {
    if (!document.hidden) {
      if (prefersReducedMotion.matches) render();
      else startAnimation();
    } else {
      renderer.setAnimationLoop(null);
    }
  };
  const handleMotionChange = () => {
    if (prefersReducedMotion.matches) {
      renderer.setAnimationLoop(null);
      render();
    } else {
      startAnimation();
    }
  };

  document.addEventListener("visibilitychange", handleVisibility);
  prefersReducedMotion.addEventListener("change", handleMotionChange);
  updatePalette();
  resize();
  startAnimation();

  return {
    destroy() {
      disposed = true;
      renderer.setAnimationLoop(null);
      resizeObserver?.disconnect();
      visibilityObserver?.disconnect();
      paletteObserver?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      prefersReducedMotion.removeEventListener("change", handleMotionChange);
      model.disposables.forEach((geometry) => geometry.dispose());
      Object.values(model.materials).forEach((material) => material.dispose());
      environmentMap.dispose();
      renderer.dispose();
    },
  };
}
