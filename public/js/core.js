import * as THREE from "/vendor/three/build/three.module.js";
import { createQuantumCore } from "./quantum-core.js";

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
  return createQuantumCore(canvas);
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
  const earthRadius = 1.7;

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

  const earthMesh = new THREE.Mesh(
    new THREE.SphereGeometry(earthRadius, 64, 48),
    new THREE.MeshStandardMaterial({
      map: earthTexture,
      color: 0xD99527,
      roughness: 1,
      metalness: 0,
    }),
  );
  scene.add(earthMesh);
  scene.add(new THREE.AmbientLight(0xD8CCB5, 0.72));
  const sunlight = new THREE.DirectionalLight(0xF0AC38, 2.1);
  sunlight.position.set(-4, 2.5, 6);
  scene.add(sunlight);

  const rotationSpeed = 0.035;
  let lastFrameTime = 0;
  const clock = new THREE.Clock();

  const resize = () => {
    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const verticalFov = THREE.MathUtils.degToRad(camera.fov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * camera.aspect);
    const targetRect = document.querySelector(".core-wrap")?.getBoundingClientRect();
    const targetWidth = targetRect?.width || width;
    const targetHeight = targetRect?.height || height;
    const targetDiameter = Math.min(targetWidth, targetHeight) * 0.82;
    const distance = Math.max(
      9.5,
      (earthRadius * height) / (targetDiameter * Math.tan(verticalFov / 2)),
      (earthRadius * width) / (targetDiameter * Math.tan(horizontalFov / 2)),
    );
    const centerX = targetRect ? targetRect.left + targetRect.width / 2 : width / 2;
    const centerY = targetRect ? targetRect.top + targetRect.height / 2 : height / 2;
    const unitsPerPixel = (2 * distance * Math.tan(verticalFov / 2)) / height;
    const cameraX = -(centerX - width / 2) * unitsPerPixel;
    const cameraY = (centerY - height / 2) * unitsPerPixel;
    camera.position.set(cameraX, cameraY, distance);
    camera.lookAt(cameraX, cameraY, 0);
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
    setEnvironment() {
      needsRender = true;
      if (reducedMotion && !document.hidden) renderer.render(scene, camera);
    },
    setVisible(visible) {
      scene.visible = visible;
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
