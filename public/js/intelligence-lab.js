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

function addSceneLights(scene) {
  scene.add(new THREE.HemisphereLight(0xbdefff, 0x06121b, 0.55));
  const key = new THREE.DirectionalLight(COLORS.white, 1.35);
  key.position.set(3.2, 4.2, 5.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 0.1;
  key.shadow.camera.far = 16;
  key.shadow.bias = -0.0002;
  scene.add(key);
  const rim = new THREE.PointLight(COLORS.cyan, 5, 10);
  rim.position.set(-2.2, 1.4, -2.6);
  scene.add(rim);
  const fill = new THREE.PointLight(COLORS.blue, 2.5, 8);
  fill.position.set(2.3, -1.3, 3);
  scene.add(fill);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.ShadowMaterial({ opacity: 0.18 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.4;
  floor.receiveShadow = true;
  floor.userData.isEnvironment = true;
  scene.add(floor);
}

function normalizeText(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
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
  if (Number.isFinite(clone.emissiveIntensity)) {
    clone.emissiveIntensity = Math.min(clone.emissiveIntensity, 1.25);
  }
  return clone;
}

function prepareImportedInstance(model) {
  const importedScene = cloneSkinnedModel(model.importedScene);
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
  root.scale.setScalar(2.7 / maxDimension);
  root.position.copy(center).multiplyScalar(-root.scale.x);
  root.userData.boundsSize = size.multiplyScalar(root.scale.x);
  root.updateMatrixWorld(true);

  const parts = new Map();
  const importedParts = importedScene.children;
  model.components.forEach((component, index) => {
    const node = importedParts[index];
    if (!node) return;
    node.userData.componentId = component.id;
    node.userData.restPosition = node.position.clone();
    const componentCenter = new THREE.Box3()
      .setFromObject(node)
      .getCenter(new THREE.Vector3());
    const explodeDirection = componentCenter.lengthSq() > 0.0001
      ? componentCenter.normalize()
      : new THREE.Vector3(Math.cos(index * 2.4), Math.sin(index * 2.4), index % 2 ? 0.5 : -0.5).normalize();
    node.userData.explodeOffset = explodeDirection.multiplyScalar(0.32 / root.scale.x);
    node.userData.targetPosition = node.userData.restPosition.clone();
    const materialNames = new Set();
    node.traverse((child) => {
      if (!child.isMesh) return;
      const sourceMaterials = Array.isArray(child.material) ? child.material : [child.material];
      sourceMaterials.forEach((material) => {
        if (material.name.trim()) materialNames.add(material.name.trim());
      });
    });
    component.materials = [...materialNames];
    node.traverse((child) => {
      if (child.isMesh) {
        child.userData.componentId = component.id;
        child.material = Array.isArray(child.material)
          ? child.material.map(cloneModelMaterial)
          : cloneModelMaterial(child.material);
        child.userData.originalMaterial = child.material;
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    parts.set(component.id, node);
  });
  if (parts.size === 0) {
    importedScene.userData.componentId = "scene";
    importedScene.userData.restPosition = importedScene.position.clone();
    importedScene.userData.explodeOffset = new THREE.Vector3();
    importedScene.userData.targetPosition = importedScene.userData.restPosition.clone();
    importedScene.traverse((child) => {
      if (child.isMesh) {
        child.userData.componentId = "scene";
        child.material = Array.isArray(child.material)
          ? child.material.map(cloneModelMaterial)
          : cloneModelMaterial(child.material);
        child.userData.originalMaterial = child.material;
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    parts.set("scene", importedScene);
  }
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
  const catalog = createUnavailableCatalog();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function createModelLoader(manager) {
    const modelLoader = new GLTFLoader(manager);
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
      powerPreference: "low-power",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(COLORS.background, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.88;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  } catch (error) {
    ui.rendererStatus.textContent = "WEBGL INDISPONÍVEL";
    ui.rendererFallback.hidden = false;
    ui.rendererFallback.textContent = `Não foi possível iniciar o visualizador 3D: ${error.message}`;
    console.error("Visualizador 3D de inteligência indisponível.", error);
  }

  scene = new THREE.Scene();
  addSceneLights(scene);
  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
  camera.position.set(0, 0.08, zoomDistance);
  camera.lookAt(0, 0, 0);
  if (renderer) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const ambientOcclusion = new SSAOPass(scene, camera, 1, 1);
    ambientOcclusion.kernelRadius = 8;
    ambientOcclusion.minDistance = 0.001;
    ambientOcclusion.maxDistance = 0.08;
    composer.addPass(ambientOcclusion);
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.15, 0.45, 0.93));
    composer.addPass(new OutputPass());
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnvironment = new RoomEnvironment();
    scene.environment = pmrem.fromScene(roomEnvironment, 0.04).texture;
    scene.environmentIntensity = 0.5;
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
    controls.autoRotateSpeed = 0.8;
    controls.minDistance = 0.15;
    controls.maxDistance = 40;
  }
  ui.rendererStatus.textContent = renderer ? "WEBGL / ATIVO" : "WEBGL INDISPONÍVEL";

  function makeThumbnail(model) {
    if (!renderer || !model.importedScene) return null;
    const instance = createInstance(model);
    const previewScene = new THREE.Scene();
    addSceneLights(previewScene);
    previewScene.environment = scene.environment;
    previewScene.environmentIntensity = scene.environmentIntensity;
    previewScene.add(instance.root);
    const previewCamera = new THREE.PerspectiveCamera(39, 4 / 3, 0.1, 80);
    previewCamera.position.set(0, 0.06, 4.9);
    previewCamera.lookAt(0, 0, 0);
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

        const components = gltf.scene.children.map((node, index) => ({
          id: `local-part-${entry.id}-${index}`,
          name: node.name.trim() || `OBJETO ${String(index + 1).padStart(2, "0")}`,
          description: node.name.trim()
            ? `Nó "${node.name.trim()}" declarado no modelo.`
            : "Nó sem nome declarado no modelo.",
          relatedComponents: [],
        }));
        if (components.length === 0) {
          components.push({
            id: `local-part-${entry.id}-scene`,
            name: gltf.scene.name.trim() || "CENA 3D",
            description: "Cena do ficheiro; o modelo não declara componentes separados.",
            relatedComponents: [],
          });
        }
        const materialNames = new Set();
        gltf.scene.traverse((node) => {
          if (!node.isMesh) return;
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          materials.forEach((material) => {
            if (typeof material.name === "string" && material.name.trim()) materialNames.add(material.name.trim());
          });
        });

        Object.assign(catalogEntry, {
          description: `Modelo local ${entry.fileName}. A ficha apresenta apenas componentes e materiais declarados no ficheiro.`,
          components,
          materials: [...materialNames],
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
    ui.componentList.querySelectorAll("[data-select-component]").forEach((button) => {
      const isSelected = button.dataset.componentId === componentId;
      button.setAttribute("aria-pressed", String(isSelected));
      button.classList.toggle("is-selected", isSelected);
    });
    modelRoot?.traverse((node) => {
      if (!node.isMesh) return;
      const isSelected = node.userData.componentId === componentId;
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
        ui.selectedDescription.textContent = `${component.description} Função: ${component.function ?? "não declarada no modelo"}.`;
        ui.selectedMaterials.textContent = component.materials?.length
          ? component.materials.join(", ")
          : "Não declarados no modelo.";
        ui.relatedComponents.textContent = component.relatedComponents?.length
          ? component.relatedComponents.join(", ")
          : "Não declarados no modelo.";
      }
    } else {
      ui.viewerMode.textContent = exploded ? "VISTA EXPLODIDA" : viewMode.toUpperCase();
      if (selectedModel) {
        ui.selectedDescription.textContent = selectedModel.description;
        ui.selectedMaterials.textContent = selectedModel.materials?.length
          ? selectedModel.materials.join(", ")
          : "Não declarados no modelo.";
        ui.relatedComponents.textContent = "Não declarados no modelo.";
      }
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
    for (const component of selectedModel.components) {
      const row = document.createElement("div");
      row.className = "intel-component-row";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "intel-component";
      button.dataset.selectComponent = "";
      button.dataset.componentId = component.id;
      button.setAttribute("aria-pressed", String(component.id === selectedComponent));
      const label = document.createElement("span");
      label.textContent = component.name;
      const description = document.createElement("small");
      description.textContent = component.description;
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
      ui.componentList.append(row);
    }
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
    zoomFactor = 1;
    viewMode = "realistic";
    const instance = createInstance(model);
    modelRoot = instance.root;
    modelParts = instance.parts;
    const targetScale = modelRoot.scale.clone();
    const targetPosition = modelRoot.position.clone();
    modelRoot.scale.multiplyScalar(0.76);
    modelRoot.position.multiplyScalar(0.76);
    modelRoot.userData.targetScale = targetScale;
    modelRoot.userData.targetPosition = targetPosition;
    modelRoot.rotation.set(-0.06, 0, 0);
    if (renderer) scene.add(modelRoot);
    ui.rendererFallback.hidden = true;
    ui.actionButtons.forEach((button) => {
      button.disabled = button.dataset.intelAction !== "fullscreen" && !renderer;
    });
    const explodedButton = root.querySelector('[data-intel-action="mode-exploded"]');
    explodedButton.disabled = modelParts.size < 2;
    explodedButton.title = modelParts.size < 2
      ? "O modelo não declara componentes separáveis"
      : "Separar visualmente os componentes declarados";
    updateCameraFit();

    ui.viewerTitle.textContent = model.name;
    ui.selectedName.textContent = model.name;
    ui.selectedCategory.textContent = CATEGORIES[model.categoryId] ?? CATEGORIES.imported;
    ui.selectedDescription.textContent = model.description;
    ui.modelProvenance.textContent = model.source;
    ui.specStatus.textContent = "NÃO FORNECIDAS NO FICHEIRO";
    ui.provenanceNote.textContent = "Metadados e licença não verificados; propriedades físicas e especificações não são inferidas.";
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
      renderAssistantMessage("F.R.I.D.A.Y.", `Modelo local carregado: ${model.name}. A ficha apresenta apenas nomes e materiais declarados no ficheiro; função, licença e especificações não verificadas são indicadas como indisponíveis.`);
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
    if (nextMode === "exploded" && modelParts.size < 2) {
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
      part.userData.targetPosition = part.userData.restPosition.clone()
        .add(part.userData.explodeOffset.clone().multiplyScalar(exploded ? 1 : 0));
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
    if (!boundsSize) return;
    const halfFovTangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const verticalDistance = boundsSize.y / (2 * halfFovTangent);
    const horizontalDistance = boundsSize.x / (2 * halfFovTangent * camera.aspect);
    fitDistance = Math.max(verticalDistance, horizontalDistance) * 1.12;
    zoomDistance = fitDistance * zoomFactor;
    const direction = camera.position.clone().sub(controls?.target ?? new THREE.Vector3()).normalize();
    if (direction.lengthSq() < 0.001) direction.set(0, 0, 1);
    camera.position.copy(controls?.target ?? new THREE.Vector3()).addScaledVector(direction, zoomDistance);
    controls?.target.set(0, 0, 0);
    if (controls) {
      controls.minDistance = Math.max(0.08, fitDistance * 0.04);
      controls.maxDistance = Math.max(40, fitDistance * 10);
      controls.update();
    } else {
      camera.lookAt(0, 0, 0);
    }
  }

  function frame(time) {
    animationFrame = 0;
    if (!active || document.hidden || !renderer) return;
    const delta = lastFrameTime ? Math.min((time - lastFrameTime) / 1000, 0.05) : 0;
    lastFrameTime = time;
    resizeRenderer();
    if (modelRoot) {
      if (modelRoot.userData.targetScale) {
        modelRoot.scale.lerp(modelRoot.userData.targetScale, Math.min(delta * 3.5, 1));
      }
      if (modelRoot.userData.targetPosition) {
        modelRoot.position.lerp(modelRoot.userData.targetPosition, Math.min(delta * 3.5, 1));
      }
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
        : "não declarados";
      return `${component.name}: ${component.description} Função: ${component.function ?? "não declarada"}. Materiais: ${materials}. Componentes relacionados: ${related}.`;
    }
    if (/\b(materiais|composicao)\b/.test(prompt)) {
      const componentMaterials = selectedComponent
        ? model.components.find((item) => item.id === selectedComponent)?.materials ?? []
        : [];
      const materials = componentMaterials.length ? componentMaterials : model.materials ?? [];
      return materials.length
        ? `Materiais declarados no ficheiro: ${materials.join(", ")}. A composição real não foi verificada.`
        : "O ficheiro não declara nomes de materiais para este modelo ou componente.";
    }
    if (/\b(componentes|partes|pecas|elementos)\b/.test(prompt)) {
      return model.components.length
        ? `Componentes declarados para ${model.name}: ${model.components.map((item) => item.name).join(", ")}.`
        : "O modelo não declara componentes separados.";
    }
    if (/\b(categoria|tipo|identifica|qual modelo|nome)\b/.test(prompt)) {
      return `${model.name} — categoria ${CATEGORIES[model.categoryId] ?? CATEGORIES.imported}. ${model.description}`;
    }
    if (/\b(medidas|dimensoes|material|potencia|desempenho|especificacoes|precisao|funciona)\b/.test(prompt)) {
      return "Não há informação validada sobre medidas, materiais, desempenho ou funcionamento real na ficha deste modelo.";
    }
    if (/\b(descreve|descreva|explica|explique|sobre|modelo|objeto)\b/.test(prompt) || prompt.includes("?")) {
      return `${model.description} Componentes disponíveis: ${model.components.map((item) => item.name).join(", ")}.`;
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
      if (intelAction === "zoom-in") zoomFactor = Math.max(0.55, zoomFactor - 0.1);
      if (intelAction === "zoom-out") zoomFactor = Math.min(2.2, zoomFactor + 0.1);
      if (intelAction === "zoom-in" || intelAction === "zoom-out") {
        updateCameraFit();
      } else if (intelAction === "reset") {
        zoomFactor = 1;
        controls?.target.set(0, 0, 0);
        camera.up.set(0, 1, 0);
        camera.position.set(0, 0.08, fitDistance || 4.8);
        if (modelRoot) modelRoot.rotation.set(-0.06, 0, 0);
        applyViewMode("realistic");
        updateCameraFit();
      } else if (intelAction === "rotate") {
        autoRotate = !autoRotate;
        if (controls) controls.autoRotate = autoRotate;
        button.setAttribute("aria-pressed", String(autoRotate));
        button.classList.toggle("is-active", autoRotate);
      } else if (intelAction.startsWith("mode-")) {
        const nextMode = intelAction.slice("mode-".length);
        if (selectedModel) applyViewMode(nextMode);
      } else if (intelAction.startsWith("camera-")) {
        const view = intelAction.slice("camera-".length);
        const direction = view === "top"
          ? new THREE.Vector3(0, 1, 0)
          : view === "side"
            ? new THREE.Vector3(1, 0, 0)
            : new THREE.Vector3(0, 0, 1);
        camera.up.set(0, 1, 0);
        if (view === "top") camera.up.set(0, 0, -1);
        camera.position.copy(controls?.target ?? new THREE.Vector3()).addScaledVector(direction, zoomDistance || 4.8);
        controls?.update();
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

      const components = gltf.scene.children.map((node, index) => {
        const functionText = node.userData.function ?? node.userData.description;
        const declaredRelations = node.userData.relatedComponents ?? node.userData.related_components;
        return {
          id: `imported-part-${index}`,
          name: node.name.trim() || `OBJETO ${String(index + 1).padStart(2, "0")}`,
          description: node.name.trim()
            ? `Nó "${node.name.trim()}" declarado no modelo.`
            : "Nó sem nome declarado no modelo.",
          function: typeof functionText === "string" && functionText.trim()
            ? functionText.trim()
            : undefined,
          relatedComponents: Array.isArray(declaredRelations)
            ? declaredRelations.filter((name) => typeof name === "string" && name.trim()).map((name) => name.trim())
            : [],
        };
      });
      if (components.length === 0) {
        components.push({
          id: "scene",
          name: gltf.scene.name.trim() || "CENA 3D",
          description: "Cena do ficheiro; o modelo não declara componentes separados.",
          function: undefined,
          relatedComponents: [],
        });
      }
      const materialNames = new Set();
      gltf.scene.traverse((node) => {
        if (!node.isMesh) return;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        materials.forEach((material) => {
          if (typeof material.name === "string" && material.name.trim()) {
            materialNames.add(material.name.trim());
          }
        });
      });
      const importedModel = {
        id: `imported-${Date.now()}-${++importSequence}`,
        name: sourceFile.name.replace(/\.(?:glb|gltf)$/i, "").toUpperCase(),
        categoryId: "imported",
        description: `Ficheiro ${sourceFile.name} carregado localmente. Só são apresentados metadados declarados; função, licença e especificações não verificadas não são inferidas.`,
        components,
        materials: [...materialNames],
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
