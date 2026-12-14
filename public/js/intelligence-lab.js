import * as THREE from "/vendor/three/build/three.module.js";
import { GLTFLoader } from "/vendor/three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "/vendor/three/examples/jsm/loaders/DRACOLoader.js";
import { KTX2Loader } from "/vendor/three/examples/jsm/loaders/KTX2Loader.js";
import { clone as cloneSkinnedModel } from "/vendor/three/examples/jsm/utils/SkeletonUtils.js";
import { MeshoptDecoder } from "/vendor/three/examples/jsm/libs/meshopt_decoder.module.js";
import { OrbitControls } from "/vendor/three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "/vendor/three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "/vendor/three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "/vendor/three/examples/jsm/postprocessing/RenderPass.js";
import { SSAOPass } from "/vendor/three/examples/jsm/postprocessing/SSAOPass.js";
import { UnrealBloomPass } from "/vendor/three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "/vendor/three/examples/jsm/postprocessing/OutputPass.js";

const COLORS = Object.freeze({
  background: 0x02070c,
  cyan: 0x35d7ff,
  blue: 0x087fb8,
  pale: 0x9beeff,
  white: 0xe9fbff,
});

const CATEGORIES = Object.freeze({
  anatomy: "ANATOMIA",
  engineering: "ENGENHARIA",
  automotive: "AUTOMÓVEIS",
  aviation: "AERONÁUTICA",
  aerospace: "AEROESPACIAL",
  architecture: "ARQUITETURA",
  technology: "TECNOLOGIA",
  science: "CIÊNCIA",
  imported: "IMPORTADOS",
});

const MODEL_CATALOG = [
  { id: "anatomy", categoryId: "anatomy", keywords: ["humano", "anatomia"] },
  { id: "engineering", categoryId: "engineering", keywords: ["engenharia", "mecânica"] },
  { id: "automotive", categoryId: "automotive", keywords: ["carro", "automóvel"] },
  { id: "aviation", categoryId: "aviation", keywords: ["aeronave", "aviação"] },
  { id: "aerospace", categoryId: "aerospace", keywords: ["espaço", "aeroespacial"] },
  { id: "architecture", categoryId: "architecture", keywords: ["edifício", "arquitetura"] },
  { id: "technology", categoryId: "technology", keywords: ["computador", "tecnologia"] },
  { id: "science", categoryId: "science", keywords: ["molécula", "ciência"] },
];

const LOCAL_MODEL_CATALOG = [
  {
    id: "ecorche-anatomy-study",
    name: "ESTUDO DE ANATOMIA · ECORCHÉ",
    categoryId: "anatomy",
    fileName: "ecorche_-_anatomy_study.glb",
    keywords: ["ecorche", "anatomia", "músculos", "esqueleto", "humano"],
  },
  {
    id: "human-brain",
    name: "ENCÉFALO HUMANO",
    categoryId: "anatomy",
    fileName: "encefalo_humano.glb",
    keywords: ["encéfalo", "cérebro", "anatomia", "humano", "neurociência"],
  },
  {
    id: "human-digestive-system",
    name: "SISTEMA DIGESTIVO HUMANO · EVE3D",
    categoryId: "anatomy",
    fileName: "eve3d_sistema_digestivo_humano.glb",
    keywords: ["digestivo", "sistema digestório", "anatomia", "órgãos", "humano"],
  },
  {
    id: "iron-man-mark-44-hulkbuster",
    name: "IRON MAN MARK 44 · HULKBUSTER",
    categoryId: "engineering",
    fileName: "iron_man_mark_44_hulkbuster.glb",
    keywords: ["iron man", "hulkbuster", "armadura", "robô", "marvel", "engenharia"],
  },
  {
    id: "iron-man-helmet",
    name: "IRON MAN · HELMET",
    categoryId: "engineering",
    fileName: "iron_man_helmet.glb",
    keywords: ["iron man", "capacete", "armadura", "marvel", "engenharia"],
  },
  {
    id: "iron-man-rig",
    name: "IRON MAN · RIG",
    categoryId: "engineering",
    fileName: "iron_man_rig.glb",
    keywords: ["iron man", "rig", "armadura", "personagem", "marvel", "engenharia"],
  },
  {
    id: "2024-delorean-alpha5",
    name: "2024 DELOREAN ALPHA5",
    categoryId: "automotive",
    fileName: "2024_delorean_alpha5.glb",
    keywords: ["delorean", "alpha5", "automóvel", "carro", "concept", "2024"],
  },
];

const MODEL_REFERENCE_COMPONENTS = Object.freeze({
  "iron-man-mark-44-hulkbuster": [
    { name: "Capacete", aliases: ["helmet", "capacete"] },
    { name: "Reator ARC", aliases: ["arc reactor", "reator arc"] },
    { name: "Peitoral", aliases: ["chest plate", "peitoral"] },
    { name: "Ombreiras", aliases: ["shoulder armor", "ombreiras"] },
    { name: "Braços mecânicos", aliases: ["mechanical arm", "braço mecânico"] },
    { name: "Antebraços", aliases: ["forearm armor", "antebraço"] },
    { name: "Mãos", aliases: ["mechanical hand", "mão mecânica"] },
    { name: "Estrutura abdominal", aliases: ["abdomen armor", "estrutura abdominal"] },
    { name: "Proteção das pernas", aliases: ["leg armor", "proteção das pernas"] },
    { name: "Propulsores", aliases: ["thruster", "propulsor"] },
  ],
});

const MATERIAL_TEXTURE_SLOTS = Object.freeze([
  ["map", "cor base"],
  ["normalMap", "normais"],
  ["roughnessMap", "rugosidade"],
  ["metalnessMap", "metallicidade"],
  ["aoMap", "oclusão ambiente"],
  ["emissiveMap", "emissiva"],
  ["alphaMap", "alfa"],
  ["bumpMap", "relevo"],
  ["displacementMap", "deslocamento"],
  ["lightMap", "iluminação"],
  ["specularColorMap", "cor especular"],
  ["specularIntensityMap", "intensidade especular"],
  ["clearcoatMap", "verniz"],
  ["clearcoatNormalMap", "normais do verniz"],
  ["transmissionMap", "transmissão"],
]);

function registerSpecularGlossinessExtension(loader) {
  loader.register((parser) => ({
    name: "KHR_materials_pbrSpecularGlossiness",
    getMaterialType(materialIndex) {
      return parser.json.materials[materialIndex]?.extensions
        ?.KHR_materials_pbrSpecularGlossiness
        ? THREE.MeshPhysicalMaterial
        : null;
    },
    extendMaterialParams(materialIndex, materialParams) {
      const extension = parser.json.materials[materialIndex]?.extensions
        ?.KHR_materials_pbrSpecularGlossiness;
      if (!extension) return null;

      const diffuse = extension.diffuseFactor ?? [1, 1, 1, 1];
      const specular = extension.specularFactor ?? [1, 1, 1];
      const glossiness = THREE.MathUtils.clamp(extension.glossinessFactor ?? 1, 0, 1);
      materialParams.color = new THREE.Color().setRGB(
        diffuse[0],
        diffuse[1],
        diffuse[2],
        THREE.LinearSRGBColorSpace,
      );
      materialParams.opacity = diffuse[3];
      materialParams.metalness = 0;
      materialParams.roughness = 1 - glossiness;
      materialParams.specularColor = new THREE.Color().setRGB(
        specular[0],
        specular[1],
        specular[2],
        THREE.LinearSRGBColorSpace,
      );
      materialParams.specularIntensity = 1;

      const pending = [];
      if (extension.diffuseTexture) {
        pending.push(parser.assignTexture(
          materialParams,
          "map",
          extension.diffuseTexture,
          THREE.SRGBColorSpace,
        ));
      }
      if (extension.specularGlossinessTexture) {
        pending.push(parser.assignTexture(
          materialParams,
          "specularColorMap",
          extension.specularGlossinessTexture,
        ));
        materialParams.onBeforeCompile = (shader) => {
          const roughnessChunk = "#include <roughnessmap_fragment>";
          const glossinessSample = `
            ${roughnessChunk}
            roughnessFactor = 1.0 - ${glossiness.toFixed(6)} * texture2D(
              specularColorMap,
              vSpecularColorMapUv
            ).a;
          `;
          shader.fragmentShader = shader.fragmentShader.replace(roughnessChunk, glossinessSample);
        };
        materialParams.customProgramCacheKey = () => `friday-spec-gloss-${glossiness}`;
      }
      return Promise.all(pending);
    },
  }));
}

function analyzeModelScene(scene, animations = []) {
  scene.updateMatrixWorld(true);
  const nodes = [];
  scene.traverse((node) => nodes.push(node));

  const descendants = new WeakMap();
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = nodes[index];
    const meshes = node.isMesh ? [node] : [];
    for (const child of node.children) meshes.push(...(descendants.get(child) ?? []));
    descendants.set(node, meshes);
  }

  const componentByNode = new Map();
  const components = [];
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    const meshes = descendants.get(node) ?? [];
    if (node === scene || meshes.length === 0) continue;

    let parent = node.parent;
    while (parent && !componentByNode.has(parent)) parent = parent.parent;
    const materials = new Set();
    for (const mesh of meshes) {
      const assigned = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      assigned.filter(Boolean).forEach((material) => materials.add(material));
    }
    const vertices = meshes.reduce(
      (total, mesh) => total + (mesh.geometry.attributes.position?.count ?? 0),
      0,
    );
    const triangles = meshes.reduce((total, mesh) => {
      const geometry = mesh.geometry;
      const vertexCount = geometry.index?.count ?? geometry.attributes.position?.count ?? 0;
      const rangeCount = geometry.drawRange.count === Infinity
        ? vertexCount
        : Math.min(vertexCount, geometry.drawRange.count);
      return total + Math.floor(rangeCount / 3);
    }, 0);
    const component = {
      id: `scene-node-${index}`,
      nodeIndex: index,
      parentId: componentByNode.get(parent)?.id ?? null,
      depth: 0,
      name: node.name.trim() || `OBJETO ${String(index + 1).padStart(2, "0")}`,
      description: node.name.trim()
        ? `Nó "${node.name.trim()}" declarado no ficheiro.`
        : "Nó sem nome declarado no ficheiro.",
      type: node.isSkinnedMesh ? "MALHA ESQUELÉTICA" : node.isMesh ? "MALHA" : "GRUPO",
      meshCount: meshes.length,
      vertices,
      triangles,
      materials: [...new Set(
        [...materials].map((material) => material.name.trim() || "SEM NOME"),
      )],
      relatedComponents: [],
    };
    componentByNode.set(node, component);
    components.push(component);
  }
  for (const component of components) {
    let parent = nodes[component.nodeIndex].parent;
    while (parent && parent !== scene && !componentByNode.has(parent)) parent = parent.parent;
    component.depth = parent && parent !== scene
      ? (componentByNode.get(parent)?.depth ?? -1) + 1
      : 0;
  }

  const meshNodes = nodes.filter((node) => node.isMesh);
  const geometries = new Set(meshNodes.map((node) => node.geometry));
  const materials = new Map();
  const textures = new Set();
  for (const mesh of meshNodes) {
    const assigned = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of assigned.filter(Boolean)) {
      if (materials.has(material.uuid)) continue;
      const textureSlots = MATERIAL_TEXTURE_SLOTS
        .filter(([property]) => material[property]?.isTexture)
        .map(([, label]) => {
          textures.add(material[MATERIAL_TEXTURE_SLOTS.find(([, item]) => item === label)[0]]);
          return label;
        });
      materials.set(material.uuid, {
        name: material.name.trim() || "SEM NOME",
        type: material.type,
        textureSlots,
        metalness: Number.isFinite(material.metalness) ? material.metalness : null,
        roughness: Number.isFinite(material.roughness) ? material.roughness : null,
        emissiveIntensity: Number.isFinite(material.emissiveIntensity)
          ? material.emissiveIntensity
          : null,
        opacity: Number.isFinite(material.opacity) ? material.opacity : 1,
        transparent: material.transparent,
      });
    }
  }

  const bounds = new THREE.Box3().setFromObject(scene);
  const dimensions = bounds.isEmpty() ? new THREE.Vector3() : bounds.getSize(new THREE.Vector3());
  const objectCount = Math.max(0, nodes.length - 1);
  const groups = nodes.filter((node) => node !== scene && !node.isMesh).length;
  const skinnedMeshes = meshNodes.filter((node) => node.isSkinnedMesh);
  const skeletons = new Set(skinnedMeshes.map((node) => node.skeleton));
  const bones = new Set(skinnedMeshes.flatMap((node) => node.skeleton.bones));
  const materialDetails = [...materials.values()];
  return {
    components,
    materials: materialDetails.map((material) => material.name),
    materialDetails,
    bounds,
    dimensions,
    stats: {
      objectCount,
      groupCount: groups,
      meshCount: meshNodes.length,
      vertices: meshNodes.reduce(
        (total, mesh) => total + (mesh.geometry.attributes.position?.count ?? 0),
        0,
      ),
      triangles: meshNodes.reduce((total, mesh) => {
        const geometry = mesh.geometry;
        const vertexCount = geometry.index?.count ?? geometry.attributes.position?.count ?? 0;
        const rangeCount = geometry.drawRange.count === Infinity
          ? vertexCount
          : Math.min(vertexCount, geometry.drawRange.count);
        return total + Math.floor(rangeCount / 3);
      }, 0),
      materialCount: materials.size,
      textureCount: textures.size,
      geometryCount: geometries.size,
      geometryGroupCount: [...geometries].reduce((total, geometry) => total + geometry.groups.length, 0),
      indexedMeshCount: meshNodes.filter((mesh) => Boolean(mesh.geometry.index)).length,
      meshesWithNormals: meshNodes.filter((mesh) => Boolean(mesh.geometry.attributes.normal)).length,
      meshesWithUVs: meshNodes.filter((mesh) => Boolean(mesh.geometry.attributes.uv)).length,
      transformedNodeCount: nodes.filter((node) => (
        Math.abs(node.scale.x - 1) > 0.0001
        || Math.abs(node.scale.y - 1) > 0.0001
        || Math.abs(node.scale.z - 1) > 0.0001
      )).length,
      skinnedMeshCount: skinnedMeshes.length,
      skeletonCount: skeletons.size,
      boneCount: bones.size,
      animations: animations.map((clip) => ({
        name: clip.name || "ANIMAÇÃO SEM NOME",
        duration: clip.duration,
        trackCount: clip.tracks.length,
      })),
    },
  };
}

function formatModelStats(analysis) {
  if (!analysis) return "Análise técnica indisponível.";
  const { stats, dimensions } = analysis;
  return [
    `Dimensões: ${dimensions.x.toFixed(3)} × ${dimensions.y.toFixed(3)} × ${dimensions.z.toFixed(3)} unidades do ficheiro.`,
    `Objetos: ${stats.objectCount}; grupos: ${stats.groupCount}; malhas: ${stats.meshCount}.`,
    `Vértices: ${stats.vertices.toLocaleString("pt-PT")}; triângulos: ${stats.triangles.toLocaleString("pt-PT")}.`,
    `Geometrias: ${stats.geometryCount}; grupos geométricos: ${stats.geometryGroupCount}; índices: ${stats.indexedMeshCount}/${stats.meshCount} meshes.`,
    `Normais/UV: ${stats.meshesWithNormals}/${stats.meshesWithUVs} meshes; materiais: ${stats.materialCount}; texturas ligadas: ${stats.textureCount}.`,
    `Escalas locais explícitas: ${stats.transformedNodeCount} nó(s); transformações originais preservadas.`,
    `Esqueleto: ${stats.skeletonCount} estrutura(s), ${stats.boneCount} osso(s); animações: ${stats.animations.length}.`,
  ].join(" ");
}

function getExplodableComponents(model) {
  const parents = new Set(model.components.map((component) => component.parentId).filter(Boolean));
  return model.components.filter((component) => !parents.has(component.id));
}

function addSceneLights(scene) {
  scene.add(new THREE.HemisphereLight(0xbdefff, 0x06121b, 0.35));
  const key = new THREE.DirectionalLight(COLORS.white, 1.35);
  key.position.set(4, 6, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.camera.near = 0.1;
  key.shadow.camera.far = 100;
  key.shadow.bias = -0.0001;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9bdcff, 0.7);
  fill.position.set(-5, 2, 4);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(COLORS.cyan, 1.1);
  rim.position.set(-4, 3, -5);
  scene.add(rim);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.ShadowMaterial({ opacity: 0.18 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.4;
  floor.receiveShadow = true;
  floor.userData.isEnvironment = true;
  scene.add(floor);
  return { floor, keyLight: key };
}

function normalizeText(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function createUnavailableCatalog() {
  const unavailable = MODEL_CATALOG.map(({ id, categoryId, keywords }) => ({
      id,
      name: `${CATEGORIES[categoryId]} — MODELO NÃO DISPONÍVEL`,
      categoryId,
      description: "Nenhum modelo 3D real com licença e ficheiro local verificados está disponível nesta categoria. Importe um GLB/glTF para explorar.",
      components: [],
      keywords,
      available: false,
      source: "SEM ASSET 3D LOCAL VERIFICADO",
    }));
  return LOCAL_MODEL_CATALOG.map(({ id, name, categoryId, fileName, keywords }) => ({
    id,
    name,
    categoryId,
    fileName,
    description: "Modelo 3D local aguardando carregamento pela biblioteca.",
    components: [],
    keywords,
    available: false,
    source: "FICHEIRO LOCAL · LICENÇA NÃO VERIFICADA",
  })).concat(unavailable);
}

function disposeInstance(root, disposeGeometry) {
  const geometries = new Set();
  const materials = new Set();
  root.traverse((node) => {
    if (!node.isMesh) return;
    if (disposeGeometry) geometries.add(node.geometry);
    for (const material of [
      ...(Array.isArray(node.material) ? node.material : [node.material]),
      ...(Array.isArray(node.userData.originalMaterial)
        ? node.userData.originalMaterial
        : node.userData.originalMaterial ? [node.userData.originalMaterial] : []),
    ]) materials.add(material);
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  root.userData.animationMixer?.stopAllAction();
}

function cloneModelMaterial(material) {
  const clone = material.clone();
  if (clone.emissiveMap && Number.isFinite(clone.emissiveIntensity) && clone.emissiveIntensity > 1) {
    clone.emissiveIntensity = 0.35;
  }
  return clone;
}

function prepareImportedInstance(model) {
  const importedScene = cloneSkinnedModel(model.importedScene);
  const instanceNodes = [];
  importedScene.traverse((node) => instanceNodes.push(node));
  const root = new THREE.Group();
  root.add(importedScene);
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root);
  const size = bounds.getSize(new THREE.Vector3());
  const maxDimension = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
    throw new Error("O ficheiro GLB não contém uma geometria visível.");
  }
  const center = bounds.getCenter(new THREE.Vector3());
  root.position.copy(center).negate();
  root.userData.boundsSize = size.clone();
  root.userData.sourceDimensions = size.clone();
  root.userData.maxDimension = maxDimension;
  root.updateMatrixWorld(true);

  const parts = new Map();
  model.components.forEach((component) => {
    const node = instanceNodes[component.nodeIndex];
    if (!node) return;
    node.userData.componentId = component.id;
    node.userData.restPosition = node.position.clone();
    const componentCenter = new THREE.Box3()
      .setFromObject(node)
      .getCenter(new THREE.Vector3());
    const explodeDirection = componentCenter.lengthSq() > 0.0001
      ? componentCenter.normalize()
      : new THREE.Vector3(
        Math.cos(component.nodeIndex * 2.4),
        Math.sin(component.nodeIndex * 2.4),
        component.nodeIndex % 2 ? 0.5 : -0.5,
      ).normalize();
    node.userData.explodeOffset = explodeDirection.multiplyScalar(maxDimension * 0.075);
    node.userData.targetPosition = node.userData.restPosition.clone();
    parts.set(component.id, node);
  });
  if (parts.size === 0) {
    importedScene.userData.componentId = "scene";
    importedScene.userData.restPosition = importedScene.position.clone();
    importedScene.userData.explodeOffset = new THREE.Vector3();
    importedScene.userData.targetPosition = importedScene.userData.restPosition.clone();
    parts.set("scene", importedScene);
  }
  importedScene.traverse((node) => {
    if (!node.isMesh) return;
    if (!node.userData.componentId) {
      let parent = node.parent;
      while (parent && !parent.userData.componentId) parent = parent.parent;
      if (parent) node.userData.componentId = parent.userData.componentId;
    }
    node.material = Array.isArray(node.material)
      ? node.material.map(cloneModelMaterial)
      : cloneModelMaterial(node.material);
    node.userData.originalMaterial = node.material;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  root.userData.animationMixer = model.animations.length
    ? new THREE.AnimationMixer(root)
    : null;
  root.userData.animationMixer?.clipAction(model.animations[0]).play();
  root.userData.isImported = true;
  return { root, parts };
}

function createInstance(model) {
  if (model.importedScene) return prepareImportedInstance(model);
  throw new Error("Este registo não tem um modelo 3D real associado.");
}

export function createIntelligenceLab(root) {
  if (!(root instanceof HTMLElement)) {
    throw new Error("O contentor do laboratório de inteligência não foi encontrado.");
  }

  const element = (selector) => {
    const found = root.querySelector(selector);
    if (!found) throw new Error(`Elemento obrigatório do laboratório ausente: ${selector}`);
    return found;
  };

  const ui = {
    canvas: element("#intel-model-canvas"),
    viewport: element("#intel-model-viewport"),
    rendererStatus: element("#intel-renderer-status"),
    rendererFallback: element("#intel-viewer-fallback"),
    viewerTitle: element("#intel-viewer-title"),
    viewerMode: element("#intel-viewer-mode"),
    modelProvenance: element("#intel-model-provenance"),
    selectedMaterials: element("#intel-selected-materials"),
    referenceMap: element("#intel-reference-map"),
    technicalSummary: element("#intel-technical-summary"),
    structureSummary: element("#intel-structure-summary"),
    fridayAnalysis: element("#intel-friday-analysis"),
    referenceComponents: element("#intel-reference-components"),
    relatedComponents: element("#intel-related-components"),
    search: element("#intel-model-search"),
    category: element("#intel-category-filter"),
    modelList: element("#intel-model-list"),
    modelCount: element("#intel-model-count"),
    selectedName: element("#intel-selected-name"),
    selectedCategory: element("#intel-selected-category"),
    selectedDescription: element("#intel-selected-description"),
    componentList: element("#intel-component-list"),
    componentCount: element("#intel-component-count"),
    specStatus: element("#intel-spec-status"),
    provenanceNote: element("#intel-provenance-note"),
    filterButtons: [...root.querySelectorAll("[data-library-filter]")],
    actionButtons: [...root.querySelectorAll("[data-intel-action]")],
    cameraButtons: [...root.querySelectorAll('[data-intel-action^="camera-"]')],
    fullscreenButton: element('[data-intel-action="fullscreen"]'),
    isolateButton: element("#intel-isolate-component"),
    restoreButton: element("#intel-restore-components"),
    assistantMessages: element("#intel-assistant-messages"),
    voiceToggle: element("#intel-voice-toggle"),
    assistantForm: element("#intel-assistant-form"),
    assistantInput: element("#intel-assistant-input"),
    importInput: element("#intelligence-model-import"),
    importButton: element("#intel-import-button"),
    importStatus: element("#intel-import-status"),
  };

  let renderer = null;
  let composer = null;
  let controls = null;
  let dracoLoader = null;
  let ktx2Loader = null;
  let scene = null;
  let camera = null;
  let selectedModel = null;
  let modelRoot = null;
  let modelParts = new Map();
  let selectedComponent = null;
  let active = false;
  let fridayVoiceEnabled = Boolean(window.jarvisSpeechCoordinator?.enqueueFriday)
    && Boolean(window.jarvisSpeechCoordinator?.enqueueFridayAudio);
  let fridayVoiceRequest = null;
  let animationFrame = 0;
  let lastFrameTime = 0;
  let autoRotate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let exploded = false;
  let viewMode = "realistic";
  let zoomDistance = 4.8;
  let fitDistance = 4.8;
  let zoomFactor = 1;
  let categoryFilter = "all";
  let libraryFilter = "all";
  let searchTerm = "";
  let importSequence = 0;
  let resizeObserver = null;
  let lastWidth = 0;
  let lastHeight = 0;
  const favorites = new Set();
  const recentModels = [];
  const thumbnails = new Map();
  const hiddenComponents = new Set();
  const expandedComponents = new Set();
  let environmentFloor = null;
  let keyLight = null;
  let activeCameraView = "front";
  const catalog = createUnavailableCatalog();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function createModelLoader(manager) {
    const modelLoader = new GLTFLoader(manager);
    registerSpecularGlossinessExtension(modelLoader);
    if (dracoLoader) modelLoader.setDRACOLoader(dracoLoader);
    if (ktx2Loader) modelLoader.setKTX2Loader(ktx2Loader);
    modelLoader.setMeshoptDecoder(MeshoptDecoder);
    return modelLoader;
  }

  try {
    renderer = new THREE.WebGLRenderer({
      canvas: ui.canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(COLORS.background, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.82;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  } catch (error) {
    ui.rendererStatus.textContent = "WEBGL INDISPONÍVEL";
    ui.rendererFallback.hidden = false;
    ui.rendererFallback.textContent = `Não foi possível iniciar o visualizador 3D: ${error.message}`;
    console.error("Visualizador 3D de inteligência indisponível.", error);
  }

  scene = new THREE.Scene();
  ({ floor: environmentFloor, keyLight } = addSceneLights(scene));
  camera = new THREE.PerspectiveCamera(38, 1, 0.001, 1000);
  camera.position.set(0, 0.08, zoomDistance);
  camera.lookAt(0, 0, 0);
  if (renderer) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const ambientOcclusion = new SSAOPass(scene, camera, 1, 1);
    ambientOcclusion.kernelRadius = 6;
    ambientOcclusion.minDistance = 0.001;
    ambientOcclusion.maxDistance = 0.08;
    composer.addPass(ambientOcclusion);
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.035, 0.25, 0.98));
    composer.addPass(new OutputPass());
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnvironment = new RoomEnvironment();
    scene.environment = pmrem.fromScene(roomEnvironment, 0.04).texture;
    scene.environmentIntensity = 0.38;
    roomEnvironment.dispose();
    pmrem.dispose();
    dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath("/vendor/three/examples/jsm/libs/draco/");
    ktx2Loader = new KTX2Loader();
    ktx2Loader.setTranscoderPath("/vendor/three/examples/jsm/libs/basis/");
    ktx2Loader.detectSupport(renderer);
  }
  if (renderer) {
    controls = new OrbitControls(camera, ui.canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.55;
    controls.minDistance = 0.15;
    controls.maxDistance = 1000;
    controls.addEventListener("start", () => {
      activeCameraView = null;
      ui.cameraButtons.forEach((button) => {
        button.setAttribute("aria-pressed", "false");
        button.classList.remove("is-active");
      });
    });
  }
  ui.rendererStatus.textContent = renderer ? "WEBGL / ATIVO" : "WEBGL INDISPONÍVEL";

  function makeThumbnail(model) {
    if (!renderer || !model.importedScene) return null;
    const instance = createInstance(model);
    const previewScene = new THREE.Scene();
    const previewLighting = addSceneLights(previewScene);
    previewScene.environment = scene.environment;
    previewScene.environmentIntensity = scene.environmentIntensity;
    previewScene.add(instance.root);
    const boundsSize = instance.root.userData.boundsSize;
    const radius = Math.max(boundsSize.length() / 2, 0.001);
    const previewCamera = new THREE.PerspectiveCamera(39, 4 / 3, radius / 10000, radius * 30);
    const verticalFov = THREE.MathUtils.degToRad(previewCamera.fov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * previewCamera.aspect);
    const previewDistance = (radius / Math.sin(Math.min(verticalFov, horizontalFov) / 2)) * 1.18;
    previewCamera.position.set(0, boundsSize.y * 0.025, previewDistance);
    previewCamera.lookAt(0, 0, 0);
    previewLighting.floor.position.y = -boundsSize.y / 2 - instance.root.userData.maxDimension * 0.025;
    previewLighting.floor.scale.setScalar(Math.max(instance.root.userData.maxDimension / 50, 0.01));
    previewLighting.keyLight.shadow.camera.far = instance.root.userData.maxDimension * 4;
    previewLighting.keyLight.shadow.camera.updateProjectionMatrix();
    try {
      renderer.setSize(120, 90, false);
      renderer.setClearColor(COLORS.background, 0);
      renderer.clear();
      renderer.render(previewScene, previewCamera);
      return renderer.domElement.toDataURL("image/png");
    } finally {
      renderer.setSize(Math.max(lastWidth, 1), Math.max(lastHeight, 1), false);
      disposeInstance(instance.root, false);
    }
  }

  async function loadLocalCatalog() {
    if (!renderer) return;
    ui.importStatus.textContent = "A carregar modelos locais para o catálogo...";
    let loadedCount = 0;
    for (const entry of LOCAL_MODEL_CATALOG) {
      const catalogEntry = catalog.find((model) => model.id === entry.id);
      if (!catalogEntry) continue;
      try {
        const modelLoader = createModelLoader(new THREE.LoadingManager());
        const gltf = await modelLoader.loadAsync(`/models/${encodeURIComponent(entry.fileName)}`);
        if (!gltf.scene) throw new Error("O ficheiro não contém uma cena 3D.");

        const analysis = analyzeModelScene(gltf.scene, gltf.animations ?? []);

        Object.assign(catalogEntry, {
          description: `Modelo local ${entry.fileName}. A análise usa a hierarquia, geometria e materiais efetivamente lidos do ficheiro; as unidades de origem não são verificadas.`,
          ...analysis,
          analysis,
          importedScene: gltf.scene,
          animations: gltf.animations ?? [],
          available: true,
          source: "FICHEIRO LOCAL · LICENÇA NÃO VERIFICADA",
        });
        const thumbnail = makeThumbnail(catalogEntry);
        if (thumbnail) thumbnails.set(catalogEntry.id, thumbnail);
        loadedCount += 1;
      } catch (error) {
        console.error(`Não foi possível carregar ${entry.fileName}.`, error);
        catalogEntry.description = `Falha ao carregar o ficheiro local ${entry.fileName}: ${error.message}`;
        catalogEntry.source = "FICHEIRO LOCAL · ERRO DE LEITURA";
      }
      renderLibrary();
    }
    ui.importStatus.textContent = loadedCount
      ? `${loadedCount} modelo(s) local(ais) carregado(s); selecione um cartão para explorar.`
      : "Nenhum modelo local pôde ser carregado.";
  }

  function setSelectedComponent(componentId) {
    selectedComponent = componentId;
    ui.componentList.querySelectorAll(".intel-component").forEach((button) => {
      const isSelected = button.dataset.componentId === componentId;
      button.setAttribute("aria-pressed", String(isSelected));
      button.classList.toggle("is-selected", isSelected);
    });
    const selectedNode = modelParts.get(componentId);
    const selectedMeshes = new Set();
    selectedNode?.traverse((node) => {
      if (node.isMesh) selectedMeshes.add(node);
    });
    modelRoot?.traverse((node) => {
      if (!node.isMesh) return;
      const isSelected = selectedMeshes.has(node);
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach((material) => {
        if (!material.emissive) return;
        if (!material.userData.baseEmissive) {
          material.userData.baseEmissive = material.emissive.clone();
          material.userData.baseEmissiveIntensity = material.emissiveIntensity;
        }
        material.emissive.copy(isSelected ? new THREE.Color(COLORS.cyan) : material.userData.baseEmissive);
        material.emissiveIntensity = isSelected
          ? Math.max(material.userData.baseEmissiveIntensity, 0.48)
          : material.userData.baseEmissiveIntensity;
      });
    });
    if (componentId) {
      const component = selectedModel?.components.find((item) => item.id === componentId);
      if (component) {
        ui.viewerMode.textContent = `DETALHE / ${component.name.toUpperCase()}`;
        ui.selectedDescription.textContent = `${component.description} Tipo: ${component.type.toLowerCase()}; ${component.meshCount} malha(s), ${component.vertices.toLocaleString("pt-PT")} vértices e ${component.triangles.toLocaleString("pt-PT")} triângulos.`;
        ui.selectedMaterials.textContent = formatMaterials(selectedModel, component.materials);
        ui.relatedComponents.textContent = component.relatedComponents?.length
          ? component.relatedComponents.join(", ")
          : component.parentId
            ? `Elemento filho de ${selectedModel.components.find((item) => item.id === component.parentId)?.name ?? "grupo declarado"}.`
            : "Sem relações adicionais declaradas no ficheiro.";
      }
    } else {
      ui.viewerMode.textContent = exploded ? "VISTA EXPLODIDA" : viewMode.toUpperCase();
      if (selectedModel) {
        ui.selectedDescription.textContent = selectedModel.description;
        ui.selectedMaterials.textContent = formatMaterials(selectedModel);
        ui.relatedComponents.textContent = "Selecione um nó para consultar a relação hierárquica.";
      }
    }
    ui.isolateButton.disabled = !componentId;
    ui.restoreButton.disabled = !selectedModel;
  }

  function formatMaterials(model, names = null) {
    const availableMaterials = model.materialDetails ?? [];
    const selectedMaterials = names?.length
      ? availableMaterials.filter((material) => names.includes(material.name))
      : availableMaterials;
    if (selectedMaterials.length === 0) {
      return "O ficheiro não declara materiais disponíveis para este modelo ou componente.";
    }
    const lines = selectedMaterials.slice(0, 8).map((material) => {
      const textures = material.textureSlots.length
        ? `texturas: ${material.textureSlots.join(", ")}`
        : "sem texturas ligadas";
      const pbr = [
        Number.isFinite(material.metalness) ? `metallicidade ${material.metalness.toFixed(2)}` : null,
        Number.isFinite(material.roughness) ? `rugosidade ${material.roughness.toFixed(2)}` : null,
        material.emissiveIntensity > 1 ? `emissão de origem ${material.emissiveIntensity.toFixed(2)}` : null,
      ].filter(Boolean);
      return `${material.name} (${material.type}; ${textures}${pbr.length ? `; ${pbr.join(", ")}` : ""})`;
    });
    if (selectedMaterials.length > lines.length) {
      lines.push(`e mais ${selectedMaterials.length - lines.length} material(is).`);
    }
    return lines.join(" · ");
  }

  function findReferenceMatch(model, reference) {
    return model.components.find((component) => {
      const name = normalizeText(component.name);
      return reference.aliases.some((alias) => {
        const normalizedAlias = normalizeText(alias);
        return ` ${name} `.includes(` ${normalizedAlias} `);
      });
    });
  }

  function renderReferenceComponents() {
    const references = MODEL_REFERENCE_COMPONENTS[selectedModel?.id] ?? [];
    ui.referenceComponents.replaceChildren();
    ui.referenceMap.hidden = references.length === 0;
    for (const reference of references) {
      const match = findReferenceMatch(selectedModel, reference);
      const row = document.createElement("p");
      row.className = "intel-reference-item";
      const name = document.createElement("strong");
      name.textContent = reference.name;
      const status = document.createElement("span");
      status.textContent = match ? `IDENTIFICADO: ${match.name}` : "NÃO IDENTIFICADO NO FICHEIRO";
      row.append(name, status);
      if (match) {
        row.tabIndex = 0;
        row.setAttribute("role", "button");
        row.setAttribute("aria-label", `Selecionar componente identificado ${match.name}`);
        row.addEventListener("click", () => setSelectedComponent(match.id));
        row.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setSelectedComponent(match.id);
          }
        });
      }
      ui.referenceComponents.append(row);
    }
  }

  function renderComponents() {
    ui.componentList.replaceChildren();
    if (!selectedModel) return;
    ui.componentCount.textContent = String(selectedModel.components.length).padStart(2, "0");
    if (selectedModel.components.length === 0) {
      const empty = document.createElement("p");
      empty.className = "intel-empty-state";
      empty.textContent = "O modelo não declara componentes selecionáveis.";
      ui.componentList.append(empty);
      return;
    }
    const childrenByParent = new Map();
    selectedModel.components.forEach((component) => {
      const siblings = childrenByParent.get(component.parentId) ?? [];
      siblings.push(component);
      childrenByParent.set(component.parentId, siblings);
    });

    function renderBranch(component) {
      const row = document.createElement("div");
      row.className = "intel-component-row";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "intel-component";
      button.dataset.componentId = component.id;
      button.setAttribute("aria-pressed", String(component.id === selectedComponent));
      const label = document.createElement("span");
      label.textContent = component.name;
      const description = document.createElement("small");
      description.textContent = `${component.type} · ${component.meshCount} malha(s) · ${component.triangles.toLocaleString("pt-PT")} triângulos`;
      button.append(label, description);
      button.addEventListener("click", () => setSelectedComponent(component.id));
      const visibility = document.createElement("button");
      visibility.type = "button";
      visibility.className = "intel-component-visibility";
      visibility.dataset.hideComponent = "";
      visibility.dataset.componentId = component.id;
      visibility.setAttribute("aria-pressed", String(hiddenComponents.has(component.id)));
      visibility.setAttribute(
        "aria-label",
        `${hiddenComponents.has(component.id) ? "Mostrar" : "Ocultar"} ${component.name}`,
      );
      visibility.textContent = hiddenComponents.has(component.id) ? "◉" : "◎";
      visibility.addEventListener("click", () => {
        const part = modelParts.get(component.id);
        if (!part) return;
        if (hiddenComponents.has(component.id)) hiddenComponents.delete(component.id);
        else hiddenComponents.add(component.id);
        part.visible = !hiddenComponents.has(component.id);
        renderComponents();
      });
      row.append(button, visibility);
      const branch = document.createElement("div");
      branch.className = "intel-component-branch";
      branch.append(row);
      const children = childrenByParent.get(component.id) ?? [];
      if (children.length) {
        const disclosure = document.createElement("details");
        disclosure.className = "intel-component-children";
        disclosure.open = component.depth === 0 || expandedComponents.has(component.id);
        if (disclosure.open) expandedComponents.add(component.id);
        disclosure.addEventListener("toggle", () => {
          if (disclosure.open) expandedComponents.add(component.id);
          else expandedComponents.delete(component.id);
        });
        const summary = document.createElement("summary");
        summary.textContent = `HIERARQUIA · ${children.length} elemento(s)`;
        const list = document.createElement("div");
        list.className = "intel-component-list intel-component-nested";
        children.forEach((child) => list.append(renderBranch(child)));
        disclosure.append(summary, list);
        branch.append(disclosure);
      }
      return branch;
    }
    (childrenByParent.get(null) ?? []).forEach((component) => {
      ui.componentList.append(renderBranch(component));
    });
    renderReferenceComponents();
  }

  function renderModelAnalysis(model) {
    const analysis = model.analysis;
    const stats = analysis?.stats;
    if (!analysis || !stats) {
      ui.specStatus.textContent = "ANÁLISE INDISPONÍVEL";
      ui.technicalSummary.textContent = "O ficheiro não forneceu métricas analisáveis.";
      ui.structureSummary.textContent = "Hierarquia indisponível.";
      ui.fridayAnalysis.textContent = "Não há dados estruturais suficientes para uma interpretação técnica.";
      return;
    }

    ui.specStatus.textContent = `${stats.meshCount} MALHA(S) · ${stats.materialCount} MATERIAL(IS)`;
    ui.technicalSummary.textContent = formatModelStats(analysis);
    ui.structureSummary.textContent = [
      `${stats.objectCount} objetos na hierarquia (${stats.groupCount} grupos e ${stats.meshCount} meshes).`,
      `${model.components.length} nós com geometria selecionáveis.`,
      `${stats.skinnedMeshCount} meshes esqueléticas; ${stats.skeletonCount} esqueleto(s), ${stats.boneCount} osso(s).`,
      stats.animations.length
        ? `Animações: ${stats.animations.map((animation) => `${animation.name} (${animation.duration.toFixed(2)} s, ${animation.trackCount} canais)`).join("; ")}.`
        : "Sem animações declaradas.",
    ].join(" ");

    const meshNames = model.components
      .filter((component) => component.parentId === null)
      .map((component) => component.name)
      .slice(0, 5);
    const structuralHint = meshNames.length
      ? `Nós de raiz com geometria: ${meshNames.join(", ")}${model.components.filter((component) => component.parentId === null).length > meshNames.length ? "…" : ""}.`
      : "O ficheiro não contém nós com geometria selecionáveis.";
    ui.fridayAnalysis.textContent = `Análise automática do ficheiro: ${stats.meshCount} mesh(es), ${stats.vertices.toLocaleString("pt-PT")} vértices, ${stats.triangles.toLocaleString("pt-PT")} triângulos e ${analysis.materials.length} materiais distintos. ${structuralHint} Funções físicas não são inferidas dos nomes dos nós.`;

    const highEmission = analysis.materialDetails.filter(
      (material) => material.emissiveIntensity > 1 && material.textureSlots.includes("emissiva"),
    );
    ui.provenanceNote.textContent = highEmission.length
      ? `Texturas e materiais lidos do ficheiro. Emissão alta detetada em ${highEmission.map((material) => material.name).join(", ")}; reduzida apenas na cópia de visualização para evitar sobre-exposição. Unidades do ficheiro não verificadas.`
      : `Materiais e texturas ligados: ${analysis.stats.textureCount}. Dimensões nas unidades declaradas pelo ficheiro; escala de origem não verificada.`;
  }

  function renderAssistantMessage(speaker, message) {
    const entry = document.createElement("p");
    entry.className = speaker === "F.R.I.D.A.Y." ? "intel-message intel-message-assistant" : "intel-message intel-message-user";
    const name = document.createElement("strong");
    name.textContent = speaker;
    const text = document.createElement("span");
    text.textContent = message;
    entry.append(name, text);
    ui.assistantMessages.append(entry);
    while (ui.assistantMessages.children.length > 12) {
      ui.assistantMessages.firstElementChild.remove();
    }
    ui.assistantMessages.scrollTop = ui.assistantMessages.scrollHeight;
    if (speaker === "F.R.I.D.A.Y.") speakFriday(message);
  }

  function getFridayVoice() {
    const voices = window.speechSynthesis.getVoices();
    const feminineVoicePattern = /female|femin|francisca|joana|maria|lucia|luciana|ana|ines|catarina|raquel/i;
    return voices
      .filter((voice) => voice.lang.toLowerCase().startsWith("pt"))
      .sort((left, right) => {
        const score = (voice) =>
          (voice.lang.toLowerCase() === "pt-pt" ? 4 : 2)
          + (feminineVoicePattern.test(voice.name) ? 3 : 0)
          + (voice.default ? 1 : 0);
        return score(right) - score(left);
      })[0];
  }

  async function speakFriday(message) {
    if (!active || !fridayVoiceEnabled) return;
    window.jarvisSpeechCoordinator.cancelFriday();
    fridayVoiceRequest?.abort();
    const request = new AbortController();
    fridayVoiceRequest = request;
    try {
      const statusResponse = await fetch("/api/friday/voice", {
        cache: "no-store",
        signal: request.signal,
      });
      const status = await statusResponse.json();
      if (!statusResponse.ok) throw new Error(status.error || "Não foi possível verificar a voz da F.R.I.D.A.Y.");
      if (!active || !fridayVoiceEnabled) return;
      if (!status.configured) {
        if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance !== "function") {
          throw new Error("A voz local da F.R.I.D.A.Y. não está disponível neste navegador.");
        }
        window.jarvisSpeechCoordinator.enqueueFriday(message, {
          lang: "pt-PT",
          rate: 0.96,
          pitch: 1.04,
          volume: 0.9,
          voice: getFridayVoice(),
        });
        return;
      }

      const response = await fetch("/api/friday/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: message }),
        signal: request.signal,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível gerar a voz da F.R.I.D.A.Y.");
      if (!active || !fridayVoiceEnabled) return;
      if (typeof result.audioUrl !== "string") {
        throw new Error("O servidor não devolveu o áudio da F.R.I.D.A.Y.");
      }
      window.jarvisSpeechCoordinator.enqueueFridayAudio(
        result.audioUrl,
        (error) => window.jarvisSpeechCoordinator.reportFridayError(error.message),
      );
    } catch (error) {
      if (error.name !== "AbortError") {
        window.jarvisSpeechCoordinator.reportFridayError(error.message);
      }
    } finally {
      if (fridayVoiceRequest === request) fridayVoiceRequest = null;
    }
  }

  function stopFridayVoice() {
    fridayVoiceRequest?.abort();
    fridayVoiceRequest = null;
    window.jarvisSpeechCoordinator.cancelFriday();
  }

  function updateVoiceToggle() {
    ui.voiceToggle.textContent = fridayVoiceEnabled ? "VOZ ATIVA" : "VOZ DESATIVADA";
    ui.voiceToggle.setAttribute("aria-pressed", String(fridayVoiceEnabled));
    ui.voiceToggle.setAttribute(
      "aria-label",
      fridayVoiceEnabled ? "Desativar voz da F.R.I.D.A.Y." : "Ativar voz da F.R.I.D.A.Y.",
    );
    ui.voiceToggle.disabled = !window.jarvisSpeechCoordinator?.enqueueFriday
      || !window.jarvisSpeechCoordinator?.enqueueFridayAudio;
    ui.voiceToggle.title = ui.voiceToggle.disabled
      ? "Síntese de voz coordenada indisponível neste navegador"
      : "Fish Audio própria quando configurada; caso contrário, voz local.";
  }

  function updateSelectedModel(model, { recordRecent = true, announce = true } = {}) {
    if (!model?.available || !model.importedScene) return;
    if (model.id === selectedModel?.id) return;
    if (modelRoot) {
      scene.remove(modelRoot);
      disposeInstance(modelRoot, false);
    }
    selectedModel = model;
    selectedComponent = null;
    exploded = false;
    hiddenComponents.clear();
    expandedComponents.clear();
    zoomFactor = 1;
    viewMode = "realistic";
    const instance = createInstance(model);
    modelRoot = instance.root;
    modelParts = instance.parts;
    modelRoot.rotation.set(-0.06, 0, 0);
    if (renderer) scene.add(modelRoot);
    controls?.target.set(0, 0, 0);
    const modelSize = modelRoot.userData.boundsSize;
    const maxDimension = modelRoot.userData.maxDimension;
    if (environmentFloor && modelSize && maxDimension) {
      environmentFloor.position.y = -modelSize.y / 2 - maxDimension * 0.025;
      environmentFloor.scale.setScalar(Math.max(maxDimension / 50, 0.01));
    }
    if (keyLight?.shadow?.camera && maxDimension) {
      const shadowCamera = keyLight.shadow.camera;
      shadowCamera.left = -maxDimension;
      shadowCamera.right = maxDimension;
      shadowCamera.top = maxDimension;
      shadowCamera.bottom = -maxDimension;
      shadowCamera.far = maxDimension * 4;
      shadowCamera.updateProjectionMatrix();
    }
    ui.rendererFallback.hidden = true;
    ui.actionButtons.forEach((button) => {
      button.disabled = button.dataset.intelAction !== "fullscreen" && !renderer;
    });
    const explodedButton = root.querySelector('[data-intel-action="mode-exploded"]');
    const explodableParts = getExplodableComponents(model);
    explodedButton.disabled = explodableParts.length < 2;
    explodedButton.title = explodableParts.length < 2
      ? "O modelo não declara componentes separáveis"
      : "Separar visualmente os componentes declarados";
    root.querySelector('[data-intel-action="mode-technical"]').disabled = !renderer;
    updateCameraFit();
    setCameraView("front");

    ui.viewerTitle.textContent = model.name;
    ui.selectedName.textContent = model.name;
    ui.selectedCategory.textContent = CATEGORIES[model.categoryId] ?? CATEGORIES.imported;
    ui.selectedDescription.textContent = model.description;
    ui.modelProvenance.textContent = model.source;
    renderModelAnalysis(model);
    renderComponents();
    if (recordRecent) {
      recentModels.splice(recentModels.indexOf(model.id), 1);
      recentModels.unshift(model.id);
      recentModels.length = Math.min(recentModels.length, 6);
    }
    renderLibrary();
    setSelectedComponent(null);
    applyViewMode(viewMode);
    if (announce) {
      renderAssistantMessage("F.R.I.D.A.Y.", `Modelo carregado: ${model.name}. ${formatModelStats(model.analysis)} A análise descreve o ficheiro; não infere a função real do objeto.`);
    }
  }

  function renderLibrary() {
    const normalizedSearch = normalizeText(searchTerm.trim());
    const visibleModels = catalog.filter((model) => {
      if (categoryFilter !== "all" && model.categoryId !== categoryFilter) return false;
      if (libraryFilter === "recent" && !recentModels.includes(model.id)) return false;
      if (libraryFilter === "favorites" && !favorites.has(model.id)) return false;
      const searchText = normalizeText(`${model.name} ${CATEGORIES[model.categoryId] ?? ""} ${model.keywords?.join(" ") ?? ""}`);
      return !normalizedSearch || searchText.includes(normalizedSearch);
    });
    ui.modelCount.textContent = String(visibleModels.length).padStart(2, "0");
    ui.modelList.replaceChildren();
    if (visibleModels.length === 0) {
      const empty = document.createElement("p");
      empty.className = "intel-empty-state";
      empty.textContent = libraryFilter === "favorites"
        ? "Ainda não há favoritos nesta sessão."
        : "Nenhum modelo corresponde aos filtros.";
      ui.modelList.append(empty);
      return;
    }
    for (const model of visibleModels) {
      const card = document.createElement("article");
      card.className = `intel-model-card${model.id === selectedModel?.id ? " is-selected" : ""}`;
      const select = document.createElement("button");
      select.type = "button";
      select.className = "intel-model-select";
      select.disabled = !model.available;
      select.setAttribute("aria-pressed", String(model.id === selectedModel?.id));
      select.setAttribute("aria-label", model.available
        ? `Pré-visualizar e selecionar ${model.name}`
        : `${model.name}: indisponível; importe um GLB/glTF real`);
      select.title = model.available ? "Pré-visualizar e selecionar modelo" : "Modelo 3D real não disponível";
      const preview = document.createElement("img");
      preview.className = "intel-model-preview";
      preview.alt = "";
      const thumbnail = thumbnails.get(model.id);
      if (thumbnail) preview.src = thumbnail;
      preview.hidden = !thumbnail;
      const text = document.createElement("span");
      text.className = "intel-model-card-copy";
      const name = document.createElement("strong");
      name.textContent = model.name;
      const category = document.createElement("small");
      category.textContent = model.available
        ? `${CATEGORIES[model.categoryId] ?? CATEGORIES.imported} · LOCAL`
        : `${CATEGORIES[model.categoryId] ?? CATEGORIES.imported} · INDISPONÍVEL`;
      text.append(name, category);
      select.append(preview, text);
      if (model.available) select.addEventListener("click", () => updateSelectedModel(model));

      const favorite = document.createElement("button");
      favorite.type = "button";
      favorite.className = "intel-favorite-button";
      favorite.textContent = favorites.has(model.id) ? "★" : "☆";
      favorite.setAttribute("aria-pressed", String(favorites.has(model.id)));
      favorite.setAttribute("aria-label", `${favorites.has(model.id) ? "Remover dos" : "Adicionar aos"} favoritos: ${model.name}`);
      favorite.addEventListener("click", () => {
        if (favorites.has(model.id)) favorites.delete(model.id);
        else favorites.add(model.id);
        renderLibrary();
      });
      card.append(select, favorite);
      ui.modelList.append(card);
    }
  }

  function setLibraryFilter(nextFilter) {
    libraryFilter = nextFilter;
    ui.filterButtons.forEach((button) => {
      const selected = button.dataset.libraryFilter === nextFilter;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    renderLibrary();
  }

  function applyViewMode(nextMode) {
    if (nextMode === "exploded" && getExplodableComponents(selectedModel ?? { components: [] }).length < 2) {
      ui.importStatus.textContent = "Vista explodida indisponível: o modelo não declara componentes separáveis.";
      return;
    }
    viewMode = nextMode;
    exploded = nextMode === "exploded";
    if (modelRoot) {
      modelRoot.traverse((node) => {
        if (!node.isMesh || !node.userData.originalMaterial) return;
        const originals = Array.isArray(node.userData.originalMaterial)
          ? node.userData.originalMaterial
          : [node.userData.originalMaterial];
        const previous = Array.isArray(node.material) ? node.material : [node.material];
        previous.forEach((material) => {
          if (!originals.includes(material)) material.dispose();
        });
        if (nextMode === "realistic" || nextMode === "exploded") {
          node.material = node.userData.originalMaterial;
          return;
        }
        const styledMaterials = originals.map((original) => {
          const material = original.clone();
          if (nextMode === "wireframe") {
            material.wireframe = true;
          } else if (nextMode === "xray") {
            material.color.set(COLORS.pale);
            material.emissive?.set(COLORS.cyan);
            if (material.emissiveIntensity !== undefined) material.emissiveIntensity = 0.3;
            material.transparent = true;
            material.opacity = 0.24;
            material.depthWrite = false;
            material.side = THREE.DoubleSide;
          } else if (nextMode === "technical") {
            material.color.set(COLORS.pale);
            material.metalness = 0.18;
            material.roughness = 0.62;
            material.emissive?.set(COLORS.blue);
            if (material.emissiveIntensity !== undefined) material.emissiveIntensity = 0.08;
            material.wireframe = true;
            material.transparent = true;
            material.opacity = 0.68;
            material.depthWrite = false;
          }
          material.needsUpdate = true;
          return material;
        });
        node.material = Array.isArray(node.userData.originalMaterial)
          ? styledMaterials
          : styledMaterials[0];
      });
    }
    root.querySelectorAll('[data-intel-action^="mode-"]').forEach((button) => {
      const selected = button.dataset.intelAction === `mode-${nextMode}`;
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("is-active", selected);
    });
    updateExplodedPositions();
    setSelectedComponent(selectedComponent);
  }

  function updateExplodedPositions() {
    if (!modelParts.size) return;
    for (const part of modelParts.values()) {
      part.userData.targetPosition = part.userData.restPosition.clone();
    }
    if (exploded && selectedModel) {
      for (const component of getExplodableComponents(selectedModel)) {
        const part = modelParts.get(component.id);
        if (part) {
          part.userData.targetPosition.add(part.userData.explodeOffset);
        }
      }
    }
    ui.viewerMode.textContent = exploded ? "VISTA EXPLODIDA" : viewMode.toUpperCase();
  }

  function resizeRenderer() {
    if (!renderer) return;
    const width = Math.floor(ui.viewport.clientWidth);
    const height = Math.floor(ui.viewport.clientHeight);
    if (width <= 0 || height <= 0 || (width === lastWidth && height === lastHeight)) return;
    lastWidth = width;
    lastHeight = height;
    if (composer) composer.setSize(width, height);
    else renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    updateCameraFit();
  }

  function updateCameraFit() {
    const boundsSize = modelRoot?.userData.boundsSize;
    if (!boundsSize || boundsSize.lengthSq() === 0) return;
    const radius = boundsSize.length() / 2;
    const verticalFov = THREE.MathUtils.degToRad(camera.fov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * camera.aspect);
    const limitingFov = Math.min(verticalFov, horizontalFov);
    fitDistance = (radius / Math.sin(limitingFov / 2)) * 1.12;
    zoomDistance = fitDistance * zoomFactor;
    const target = controls?.target ?? new THREE.Vector3();
    const direction = camera.position.clone().sub(target).normalize();
    if (direction.lengthSq() < 0.001) direction.set(0, 0, 1);
    camera.position.copy(target).addScaledVector(direction, zoomDistance);
    if (controls) controls.target.set(0, 0, 0);
    const maxDimension = modelRoot.userData.maxDimension;
    camera.near = Math.max(0.001, fitDistance / 10000);
    camera.far = Math.max(100, fitDistance * 20);
    camera.updateProjectionMatrix();
    if (composer?.passes[1] instanceof SSAOPass) {
      composer.passes[1].minDistance = maxDimension * 0.0005;
      composer.passes[1].maxDistance = maxDimension * 0.025;
    }
    if (controls) {
      controls.minDistance = Math.max(fitDistance * 0.015, 0.001);
      controls.maxDistance = Math.max(100, fitDistance * 20);
      controls.update();
    } else {
      camera.lookAt(0, 0, 0);
    }
  }

  function setCameraView(view) {
    const directions = {
      front: new THREE.Vector3(0, 0, 1),
      top: new THREE.Vector3(0, 1, 0),
      side: new THREE.Vector3(-1, 0, 0),
    };
    const direction = directions[view];
    if (!direction) return;
    activeCameraView = view;
    camera.up.set(0, 1, 0);
    if (view === "top") camera.up.set(0, 0, -1);
    controls?.target.set(0, 0, 0);
    camera.position.copy(direction).multiplyScalar(zoomDistance || fitDistance || 4.8);
    camera.lookAt(0, 0, 0);
    controls?.update();
    ui.cameraButtons.forEach((button) => {
      const selected = button.dataset.intelAction === `camera-${view}`;
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("is-active", selected);
    });
  }

  function restoreComponentVisibility() {
    modelRoot?.traverse((node) => {
      node.visible = true;
    });
    hiddenComponents.clear();
    selectedComponent = null;
    renderComponents();
    setSelectedComponent(null);
  }

  function isolateSelectedComponent() {
    if (!modelRoot || !selectedComponent) return;
    const selectedNode = modelParts.get(selectedComponent);
    if (!selectedNode) return;

    const visibleNodes = new Set([modelRoot]);
    let ancestor = selectedNode;
    while (ancestor) {
      visibleNodes.add(ancestor);
      if (ancestor === modelRoot) break;
      ancestor = ancestor.parent;
    }
    selectedNode.traverse((node) => visibleNodes.add(node));
    modelRoot.traverse((node) => {
      node.visible = visibleNodes.has(node);
    });
    hiddenComponents.clear();
    for (const component of selectedModel.components) {
      if (!modelParts.get(component.id)?.visible) hiddenComponents.add(component.id);
    }
    renderComponents();
    setSelectedComponent(selectedComponent);
  }

  function frame(time) {
    animationFrame = 0;
    if (!active || document.hidden || !renderer) return;
    const delta = lastFrameTime ? Math.min((time - lastFrameTime) / 1000, 0.05) : 0;
    lastFrameTime = time;
    resizeRenderer();
    if (modelRoot) {
      const mixer = modelRoot.userData.animationMixer;
      mixer?.update(delta);
      for (const part of modelParts.values()) {
        if (part.userData.targetPosition) part.position.lerp(part.userData.targetPosition, Math.min(delta * 7, 1));
      }
    }
    controls?.update(delta);
    if (composer) composer.render();
    else renderer.render(scene, camera);
    animationFrame = window.requestAnimationFrame(frame);
  }

  function startRendering() {
    if (active && !document.hidden && renderer && !animationFrame) {
      lastFrameTime = 0;
      resizeRenderer();
      animationFrame = window.requestAnimationFrame(frame);
    }
  }

  function stopRendering() {
    if (!animationFrame) return;
    window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    lastFrameTime = 0;
  }

  function answerQuestion(question) {
    const prompt = normalizeText(question);
    const model = selectedModel;
    if (!model) return "Não há modelo selecionado. Importe um ficheiro GLB/glTF real para consultar os dados declarados.";

    const reference = (MODEL_REFERENCE_COMPONENTS[model.id] ?? []).find((item) => (
      [item.name, ...item.aliases].some((alias) => prompt.includes(normalizeText(alias)))
    ));
    if (reference) {
      const match = findReferenceMatch(model, reference);
      return match
        ? `${reference.name} corresponde ao nó real "${match.name}" no ficheiro. ${match.description} Geometria associada: ${match.meshCount} malha(s), ${match.vertices.toLocaleString("pt-PT")} vértices e ${match.triangles.toLocaleString("pt-PT")} triângulos.`
        : `A referência de catálogo inclui "${reference.name}", mas não encontrei um nó com nome correspondente no ficheiro ${model.name}. A presença desta peça não está confirmada e não vou inferi-la.`;
    }

    const component = model.components.find((item) => {
      const label = normalizeText(item.name);
      return label.length > 2 && prompt.includes(label);
    });
    if (component) {
      const materials = component.materials?.length
        ? component.materials.join(", ")
        : "não declarados";
      const related = component.relatedComponents?.length
        ? component.relatedComponents.join(", ")
        : component.parentId
          ? `filho de ${model.components.find((item) => item.id === component.parentId)?.name ?? "grupo declarado"}`
          : "não declarados";
      return `${component.name}: ${component.description} Tipo: ${component.type.toLowerCase()}. Geometria: ${component.meshCount} malha(s), ${component.vertices.toLocaleString("pt-PT")} vértices e ${component.triangles.toLocaleString("pt-PT")} triângulos. Materiais: ${materials}. Relação: ${related}.`;
    }
    if (/\b(materiais|composicao)\b/.test(prompt)) {
      const componentMaterials = selectedComponent
        ? model.components.find((item) => item.id === selectedComponent)?.materials ?? []
        : [];
      const materials = componentMaterials.length ? componentMaterials : model.materials ?? [];
      return materials.length
        ? `${formatMaterials(model, componentMaterials.length ? componentMaterials : null)}`
        : "O ficheiro não declara nomes de materiais para este modelo ou componente.";
    }
    if (/\b(componentes|partes|pecas|elementos)\b/.test(prompt)) {
      return model.components.length
        ? `${model.components.length} nós da hierarquia contêm geometria. Os nomes são os declarados no ficheiro; expanda a árvore para os explorar.`
        : "O modelo não declara componentes separados.";
    }
    if (/\b(vertices|triangulos|malhas|geometria|poligonos|dimensoes|medidas|escala|especificacoes|especificacao)\b/.test(prompt)) {
      return formatModelStats(model.analysis);
    }
    if (/\b(estrutura|hierarquia|grupos|objetos|animacao|animacoes|esqueleto|ossos)\b/.test(prompt)) {
      return ui.structureSummary.textContent;
    }
    if (/\b(categoria|tipo|identifica|qual modelo|nome)\b/.test(prompt)) {
      return `${model.name} — categoria ${CATEGORIES[model.categoryId] ?? CATEGORIES.imported}. ${model.description}`;
    }
    if (/\b(material|potencia|desempenho|precisao|funciona)\b/.test(prompt)) {
      return "O ficheiro não fornece informação verificada sobre potência, desempenho ou funcionamento real. Posso consultar os materiais e as propriedades PBR registadas na ficha.";
    }
    if (/\b(descreve|descreva|explica|explique|sobre|modelo|objeto)\b/.test(prompt) || prompt.includes("?")) {
      const topLevelComponents = model.components
        .filter((item) => item.parentId === null)
        .slice(0, 8)
        .map((item) => item.name);
      return `${model.description} Nós com geometria na raiz da hierarquia: ${topLevelComponents.join(", ") || "nenhum identificado"}${model.components.filter((item) => item.parentId === null).length > topLevelComponents.length ? "…" : ""}.`;
    }
    const matchingModel = catalog.find((item) => {
      if (!item.available) return false;
      const searchable = normalizeText(`${item.name} ${item.keywords?.join(" ") ?? ""} ${CATEGORIES[item.categoryId] ?? ""}`);
      return item.id !== model.id && searchable.includes(prompt);
    });
    if (matchingModel) {
      return `Encontrei “${matchingModel.name}” na biblioteca. Selecione-o para abrir a respetiva ficha.`;
    }
    return "Não há informação validada na ficha para responder a essa pergunta. Posso apresentar a descrição e os componentes listados.";
  }

  ui.assistantForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const question = ui.assistantInput.value.trim();
    if (!question) return;
    renderAssistantMessage("UTILIZADOR", question);
    renderAssistantMessage("F.R.I.D.A.Y.", answerQuestion(question));
    ui.assistantInput.value = "";
  });

  updateVoiceToggle();
  ui.voiceToggle.addEventListener("click", () => {
    fridayVoiceEnabled = !fridayVoiceEnabled;
    if (!fridayVoiceEnabled) stopFridayVoice();
    updateVoiceToggle();
  });

  ui.search.addEventListener("input", () => {
    searchTerm = ui.search.value;
    renderLibrary();
  });

  ui.category.addEventListener("change", () => {
    categoryFilter = ui.category.value;
    renderLibrary();
  });

  ui.filterButtons.forEach((button) => {
    button.addEventListener("click", () => setLibraryFilter(button.dataset.libraryFilter));
  });

  ui.actionButtons.forEach((button) => {
    button.addEventListener("click", async () => {
      const { intelAction } = button.dataset;
      if (intelAction === "zoom-in") zoomFactor = Math.max(0.1, zoomFactor - 0.1);
      if (intelAction === "zoom-out") zoomFactor = Math.min(6, zoomFactor + 0.1);
      if (intelAction === "zoom-in" || intelAction === "zoom-out") {
        updateCameraFit();
      } else if (intelAction === "reset") {
        zoomFactor = 1;
        if (modelRoot) modelRoot.rotation.set(-0.06, 0, 0);
        applyViewMode("realistic");
        updateCameraFit();
        setCameraView("front");
        restoreComponentVisibility();
      } else if (intelAction === "rotate") {
        autoRotate = !autoRotate;
        if (controls) controls.autoRotate = autoRotate;
        button.setAttribute("aria-pressed", String(autoRotate));
        button.classList.toggle("is-active", autoRotate);
      } else if (intelAction.startsWith("mode-")) {
        const nextMode = intelAction.slice("mode-".length);
        if (selectedModel) applyViewMode(nextMode);
      } else if (intelAction.startsWith("camera-")) {
        setCameraView(intelAction.slice("camera-".length));
      } else if (intelAction === "fullscreen") {
        try {
          if (document.fullscreenElement === ui.viewport) await document.exitFullscreen();
          else await ui.viewport.requestFullscreen();
        } catch (error) {
          ui.importStatus.textContent = `Ecrã inteiro indisponível: ${error.message}`;
        }
      }
    });
  });

  ui.isolateButton.addEventListener("click", isolateSelectedComponent);
  ui.restoreButton.addEventListener("click", restoreComponentVisibility);
  document.addEventListener("fullscreenchange", () => {
    const fullscreen = document.fullscreenElement === ui.viewport;
    ui.fullscreenButton.setAttribute("aria-pressed", String(fullscreen));
    ui.fullscreenButton.classList.toggle("is-active", fullscreen);
    resizeRenderer();
  });

  let clickState = null;
  ui.canvas.addEventListener("pointerdown", (event) => {
    clickState = { x: event.clientX, y: event.clientY, moved: false };
  });

  ui.canvas.addEventListener("pointermove", (event) => {
    if (!clickState) return;
    if (Math.hypot(event.clientX - clickState.x, event.clientY - clickState.y) > 4) {
      clickState.moved = true;
    }
  });

  ui.canvas.addEventListener("click", (event) => {
    const didMove = clickState?.moved;
    clickState = null;
    if (didMove || !modelRoot) return;
    const bounds = ui.viewport.getBoundingClientRect();
    pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(modelRoot, true)
      .find((intersection) => intersection.object.userData.componentId);
    if (hit) setSelectedComponent(hit.object.userData.componentId);
  });

  ui.canvas.addEventListener("pointercancel", () => {
    clickState = null;
  });

  ui.importButton.addEventListener("click", () => ui.importInput.click());
  ui.importInput.addEventListener("change", async () => {
    const files = [...(ui.importInput.files ?? [])];
    if (files.length === 0) return;
    ui.importButton.disabled = true;
    const assetUrls = new Map();
    try {
      if (!renderer) throw new Error("WebGL é necessário para pré-visualizar modelos.");
      const sourceFiles = files.filter((file) => /\.(glb|gltf)$/i.test(file.name));
      if (sourceFiles.length !== 1) {
        throw new Error("Selecione exatamente um ficheiro GLB/glTF e, se necessário, os ficheiros auxiliares.");
      }
      const sourceFile = sourceFiles[0];
      const totalBytes = files.reduce((total, file) => total + file.size, 0);
      const maxImportBytes = 100 * 1024 * 1024;
      if (totalBytes > maxImportBytes) {
        throw new Error("O conjunto de ficheiros excede o limite local de 100 MB.");
      }
      const names = new Set();
      for (const file of files) {
        const normalizedName = normalizeText(file.name);
        if (names.has(normalizedName)) throw new Error(`Há ficheiros auxiliares com o mesmo nome: ${file.name}.`);
        names.add(normalizedName);
        assetUrls.set(normalizedName, URL.createObjectURL(file));
      }

      const manager = new THREE.LoadingManager();
      manager.setURLModifier((url) => {
        if (/^(?:data:|blob:)/i.test(url)) return url;
        const path = new URL(url, window.location.href).pathname;
        const fileName = decodeURIComponent(path.slice(path.lastIndexOf("/") + 1));
        return assetUrls.get(normalizeText(fileName)) ?? url;
      });
      manager.onProgress = (_url, loaded, total) => {
        ui.importStatus.textContent = `A carregar recursos do modelo: ${loaded}/${total}...`;
      };
      ui.importStatus.textContent = `A ler ${sourceFile.name} localmente...`;
      const sourceData = await sourceFile.arrayBuffer();
      const isJson = /\.gltf$/i.test(sourceFile.name);
      const parseData = isJson ? new TextDecoder().decode(sourceData) : sourceData;
      const modelLoader = createModelLoader(manager);
      let gltf;
      try {
        gltf = await new Promise((resolve, reject) => {
          modelLoader.parse(parseData, "", resolve, reject);
        });
      } finally {
        for (const url of assetUrls.values()) URL.revokeObjectURL(url);
        assetUrls.clear();
      }
      if (!gltf.scene) throw new Error("O ficheiro não contém uma cena 3D.");

      const analysis = analyzeModelScene(gltf.scene, gltf.animations ?? []);
      const sourceNodes = [];
      gltf.scene.traverse((node) => sourceNodes.push(node));
      for (const component of analysis.components) {
        const node = sourceNodes[component.nodeIndex];
        const functionText = node.userData.function ?? node.userData.description;
        const declaredRelations = node.userData.relatedComponents ?? node.userData.related_components;
        if (typeof functionText === "string" && functionText.trim()) {
          component.function = functionText.trim();
        }
        if (Array.isArray(declaredRelations)) {
          component.relatedComponents = declaredRelations
            .filter((name) => typeof name === "string" && name.trim())
            .map((name) => name.trim());
        }
      }
      const importedModel = {
        id: `imported-${Date.now()}-${++importSequence}`,
        name: sourceFile.name.replace(/\.(?:glb|gltf)$/i, "").toUpperCase(),
        categoryId: "imported",
        description: `Ficheiro ${sourceFile.name} carregado localmente. A ficha apresenta a estrutura, geometria e materiais lidos; funções, unidades físicas e especificações não verificadas não são inferidas.`,
        ...analysis,
        analysis,
        importedScene: gltf.scene,
        animations: gltf.animations ?? [],
        available: true,
        source: "FICHEIRO LOCAL · LICENÇA NÃO VERIFICADA",
      };
      let thumbnail = null;
      let thumbnailError = "";
      try {
        thumbnail = makeThumbnail(importedModel);
      } catch (error) {
        thumbnailError = error.message;
        console.error("Não foi possível gerar a miniatura local do modelo.", error);
      }
      catalog.unshift(importedModel);
      if (thumbnail) thumbnails.set(importedModel.id, thumbnail);
      ui.category.value = "imported";
      categoryFilter = "imported";
      setLibraryFilter("all");
      ui.importStatus.textContent = "Modelo importado localmente; pré-visualize a miniatura e selecione o cartão para abrir.";
      if (thumbnailError) {
        ui.importStatus.textContent = `Modelo importado, mas a miniatura falhou: ${thumbnailError}`;
      } else if (importedModel.animations.length) {
        ui.importStatus.textContent += " Animações incorporadas disponíveis.";
      }
    } catch (error) {
      ui.importStatus.textContent = `Falha ao importar modelo local: ${error.message}`;
      console.error("Falha ao ler o modelo GLB/glTF local.", error);
    } finally {
      for (const url of assetUrls.values()) URL.revokeObjectURL(url);
      assetUrls.clear();
      ui.importButton.disabled = !renderer;
      ui.importInput.value = "";
    }
  });

  ui.filterButtons.forEach((button) => {
    const selected = button.dataset.libraryFilter === libraryFilter;
    button.setAttribute("aria-pressed", String(selected));
  });
  root.querySelector('[data-intel-action="rotate"]').setAttribute("aria-pressed", String(autoRotate));
  root.querySelector('[data-intel-action="rotate"]').classList.toggle("is-active", autoRotate);
  ui.rendererFallback.hidden = !renderer;
  if (renderer) {
    ui.rendererFallback.textContent = "A carregar modelos 3D locais do catálogo.";
  } else {
    ui.importButton.disabled = true;
  }
  ui.actionButtons.forEach((button) => {
    button.disabled = button.dataset.intelAction !== "fullscreen";
  });
  ui.viewerTitle.textContent = "CATÁLOGO DE MODELOS 3D";
  ui.selectedName.textContent = "Nenhum modelo selecionado";
  ui.selectedCategory.textContent = "CATÁLOGO LOCAL";
  ui.selectedDescription.textContent = "Selecione um modelo 3D local para iniciar a exploração.";
  ui.selectedMaterials.textContent = "Indisponíveis sem um modelo selecionado.";
  ui.relatedComponents.textContent = "Indisponíveis sem um modelo selecionado.";
  ui.componentList.replaceChildren();
  ui.componentCount.textContent = "00";
  renderLibrary();
  renderAssistantMessage(
    "F.R.I.D.A.Y.",
    "Assistente contextual local pronta. O catálogo está a carregar modelos 3D locais; os metadados e a licença são apresentados apenas quando verificados.",
  );
  if (renderer) void loadLocalCatalog();

  resizeObserver = new ResizeObserver(resizeRenderer);
  resizeObserver.observe(ui.viewport);
  window.addEventListener("resize", resizeRenderer);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopRendering();
    else startRendering();
  });

  return {
    setActive(isActive) {
      active = isActive;
      root.hidden = !isActive;
      root.setAttribute("aria-hidden", String(!isActive));
      if (isActive) {
        resizeRenderer();
        startRendering();
      } else {
        stopRendering();
        stopFridayVoice();
      }
    },
  };
}
