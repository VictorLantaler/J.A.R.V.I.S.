import * as THREE from "/vendor/three/build/three.module.js";
import { GLTFLoader } from "/vendor/three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinnedModel } from "/vendor/three/examples/jsm/utils/SkeletonUtils.js";

const COLORS = Object.freeze({
  background: 0x02070c,
  cyan: 0x35d7ff,
  blue: 0x087fb8,
  pale: 0x9beeff,
  white: 0xe9fbff,
  dark: 0x0b2433,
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
  objects: "OBJETOS",
  imported: "IMPORTADOS",
});

const MODEL_CATALOG = [
  {
    id: "anatomy-torso",
    name: "TORSO HUMANO — ESQUEMA",
    categoryId: "anatomy",
    description: "Representação 3D esquemática de um torso humano, criada proceduralmente para exploração visual. Não é um modelo médico nem uma referência anatómica validada.",
    components: [
      { id: "head", name: "Cabeça", description: "Volume esférico usado para representar a cabeça nesta composição esquemática." },
      { id: "thorax", name: "Tórax", description: "Conjunto visual que representa a região superior do torso; sem detalhe anatómico validado." },
      { id: "spine", name: "Coluna", description: "Eixo segmentado representativo incluído no modelo visual." },
      { id: "arms", name: "Membros superiores", description: "Geometria articulada representativa dos braços, sem proporções clínicas." },
      { id: "legs", name: "Membros inferiores", description: "Geometria representativa das pernas, sem proporções clínicas." },
    ],
    keywords: ["corpo", "humano", "anatomia", "torso"],
  },
  {
    id: "gear-train",
    name: "CONJUNTO DE ENGRENAGENS",
    categoryId: "engineering",
    description: "Duas engrenagens e um eixo montados como uma composição geométrica procedural. Não representa um mecanismo dimensionado ou validado.",
    components: [
      { id: "frame", name: "Estrutura", description: "Placa visual que suporta os elementos geométricos do conjunto." },
      { id: "gear-a", name: "Engrenagem A", description: "Roda dentada geométrica da composição; não há dados de módulo, passo ou tolerância." },
      { id: "gear-b", name: "Engrenagem B", description: "Segunda roda dentada geométrica; relação mecânica não especificada." },
      { id: "axle", name: "Eixo", description: "Cilindro central representativo; material e dimensões não fornecidos." },
    ],
    keywords: ["engenharia", "mecânica", "engrenagem", "eixo"],
    animation: "gears",
  },
  {
    id: "automobile",
    name: "AUTOMÓVEL — ESQUEMA",
    categoryId: "automotive",
    description: "Modelo geométrico simplificado de um automóvel, composto por carroçaria, cabine, chassis e rodas. Sem marca, escala ou especificações reais.",
    components: [
      { id: "chassis", name: "Chassis", description: "Base geométrica que representa o chassis do modelo." },
      { id: "body", name: "Carroçaria", description: "Volume exterior simplificado da carroçaria." },
      { id: "cabin", name: "Cabine", description: "Volume superior representativo da cabine e dos vidros." },
      { id: "wheels", name: "Rodas", description: "Quatro cilindros usados como representação visual das rodas." },
    ],
    keywords: ["carro", "automóvel", "veículo", "automotive"],
  },
  {
    id: "aircraft",
    name: "AERONAVE — ESQUEMA",
    categoryId: "aviation",
    description: "Representação procedural simplificada de uma aeronave com fuselagem, asas, empenagem e motores. Não corresponde a um projeto aeronáutico real.",
    components: [
      { id: "fuselage", name: "Fuselagem", description: "Corpo central cilíndrico da representação." },
      { id: "wings", name: "Asas", description: "Superfícies planas representativas; perfil e aerodinâmica não modelados." },
      { id: "tail", name: "Empenagem", description: "Conjunto visual da cauda da aeronave." },
      { id: "engines", name: "Motores", description: "Volumes cilíndricos representativos; sem dados de propulsão." },
    ],
    keywords: ["avião", "aeronave", "asas", "aviação"],
  },
  {
    id: "satellite",
    name: "SATÉLITE — ESQUEMA",
    categoryId: "aerospace",
    description: "Composição espacial procedural com corpo central, painéis e antena. Não representa um satélite real nem especificações de missão.",
    components: [
      { id: "bus", name: "Corpo central", description: "Módulo geométrico central da composição." },
      { id: "solar-arrays", name: "Painéis", description: "Duas superfícies representativas; capacidade ou desempenho não especificados." },
      { id: "antenna", name: "Antena", description: "Elemento visual parabólico; frequência e função não informadas." },
    ],
    keywords: ["espaço", "satélite", "aeroespacial", "painéis solares"],
  },
  {
    id: "tower",
    name: "TORRE — ESTUDO ARQUITETÓNICO",
    categoryId: "architecture",
    description: "Estudo volumétrico procedural de uma torre com pisos, pilares e fachada. Sem escala, localização ou autoria arquitetónica associada.",
    components: [
      { id: "foundation", name: "Base", description: "Plataforma inferior que representa a base do volume." },
      { id: "floors", name: "Pisos", description: "Lajes horizontais usadas para visualizar níveis do edifício." },
      { id: "columns", name: "Pilares", description: "Elementos verticais da composição estrutural esquemática." },
      { id: "facade", name: "Fachada", description: "Painéis exteriores decorativos do estudo volumétrico." },
    ],
    keywords: ["edifício", "arquitetura", "torre", "construção"],
  },
  {
    id: "server-rack",
    name: "BASTIDOR DE COMPUTAÇÃO",
    categoryId: "technology",
    description: "Bastidor procedural com módulos visuais empilhados. Não representa hardware comercial nem características de processamento.",
    components: [
      { id: "rack", name: "Estrutura", description: "Caixa exterior representativa do bastidor." },
      { id: "modules", name: "Módulos", description: "Bandejas geométricas usadas para representar unidades empilhadas." },
      { id: "indicators", name: "Indicadores", description: "Pontos luminosos decorativos, sem ligação a telemetria real." },
    ],
    keywords: ["computador", "servidor", "tecnologia", "hardware"],
  },
  {
    id: "abstract-molecule",
    name: "ESTRUTURA MOLECULAR — ABSTRATA",
    categoryId: "science",
    description: "Esquema 3D abstrato de esferas ligadas por segmentos. Não identifica um composto ou estrutura química específica.",
    components: [
      { id: "atoms", name: "Nós", description: "Esferas geométricas abstratas; não correspondem a elementos químicos identificados." },
      { id: "bonds", name: "Ligações", description: "Segmentos visuais entre os nós; não indicam ângulos ou comprimentos moleculares reais." },
    ],
    keywords: ["molécula", "ciência", "átomo", "química"],
  },
  {
    id: "camera",
    name: "CÂMARA — ESQUEMA",
    categoryId: "objects",
    description: "Objeto procedural composto por corpo, lente e controlos visuais. Não representa um produto nem especificações óticas.",
    components: [
      { id: "camera-body", name: "Corpo", description: "Volume principal da representação da câmara." },
      { id: "lens", name: "Lente", description: "Cilindro frontal usado para representar a lente; parâmetros óticos não disponíveis." },
      { id: "controls", name: "Controlos", description: "Elementos geométricos decorativos, sem função eletrónica." },
    ],
    keywords: ["câmara", "camera", "objeto", "lente"],
  },
];

function createMaterial(color, emissiveIntensity = 0.075) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: 0.62,
    roughness: 0.34,
    emissive: color,
    emissiveIntensity,
  });
}

function addMesh(part, geometry, color, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, createMaterial(color));
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.userData.componentId = part.userData.componentId;
  part.add(mesh);
  return mesh;
}

function makeBox(part, position, size, color = COLORS.blue, rotation = [0, 0, 0]) {
  return addMesh(part, new THREE.BoxGeometry(...size), color, position, rotation);
}

function makeSphere(part, position, scale, color = COLORS.cyan, radius = 1) {
  const mesh = addMesh(part, new THREE.SphereGeometry(radius, 18, 14), color, position);
  mesh.scale.set(...scale);
  return mesh;
}

function makeCylinder(part, position, radiusTop, radiusBottom, height, color = COLORS.blue, rotation = [0, 0, 0]) {
  return addMesh(
    part,
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 18),
    color,
    position,
    rotation,
  );
}

function makeSegment(part, start, end, radius, color = COLORS.pale) {
  const from = new THREE.Vector3(...start);
  const to = new THREE.Vector3(...end);
  const direction = to.clone().sub(from);
  const mesh = addMesh(
    part,
    new THREE.CylinderGeometry(radius * 0.82, radius, direction.length(), 12),
    color,
    from.clone().add(to).multiplyScalar(0.5).toArray(),
  );
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

function createModelGroup(modelId) {
  const root = new THREE.Group();
  const parts = new Map();
  const part = (id, position = [0, 0, 0], spread = [0, 0, 0]) => {
    const node = new THREE.Group();
    node.position.set(...position);
    node.userData.componentId = id;
    node.userData.restPosition = node.position.clone();
    node.userData.explodeOffset = new THREE.Vector3(...spread);
    parts.set(id, node);
    root.add(node);
    return node;
  };

  if (modelId === "anatomy-torso") {
    const head = part("head", [0, 1.28, 0], [0, 0.35, 0]);
    makeSphere(head, [0, 0, 0], [0.34, 0.42, 0.3], COLORS.pale);
    const thorax = part("thorax", [0, 0.2, 0], [0, 0.15, 0]);
    makeSphere(thorax, [0, 0, 0], [0.56, 0.74, 0.32], COLORS.blue);
    makeBox(thorax, [0, -0.58, 0], [0.72, 0.28, 0.4], COLORS.dark);
    for (let index = 0; index < 5; index += 1) {
      const rib = new THREE.TorusGeometry(0.34 + index * 0.025, 0.018, 6, 24, Math.PI);
      addMesh(thorax, rib, COLORS.cyan, [0, 0.26 - index * 0.13, 0.12], [0, 0, Math.PI]);
    }
    const spine = part("spine", [0, 0.14, 0.24], [0, 0, 0.35]);
    for (let index = 0; index < 7; index += 1) {
      makeSphere(spine, [0, 0.46 - index * 0.14, 0], [0.09, 0.07, 0.08], COLORS.white, 0.55);
    }
    const arms = part("arms", [0, 0.2, 0], [0.32, 0, 0]);
    makeSegment(arms, [-0.48, 0.38, 0], [-0.78, -0.24, 0], 0.1);
    makeSegment(arms, [0.48, 0.38, 0], [0.78, -0.24, 0], 0.1);
    makeSegment(arms, [-0.78, -0.24, 0], [-0.92, -0.78, 0], 0.075, COLORS.cyan);
    makeSegment(arms, [0.78, -0.24, 0], [0.92, -0.78, 0], 0.075, COLORS.cyan);
    const legs = part("legs", [0, -0.68, 0], [0, -0.34, 0]);
    makeSegment(legs, [-0.2, 0, 0], [-0.28, -0.68, 0], 0.12);
    makeSegment(legs, [0.2, 0, 0], [0.28, -0.68, 0], 0.12);
    makeSegment(legs, [-0.28, -0.68, 0], [-0.32, -1.35, 0], 0.09, COLORS.cyan);
    makeSegment(legs, [0.28, -0.68, 0], [0.32, -1.35, 0], 0.09, COLORS.cyan);
  } else if (modelId === "gear-train") {
    const frame = part("frame", [0, 0, -0.18], [0, 0, -0.3]);
    makeBox(frame, [0, 0, 0], [2.4, 1.65, 0.12], COLORS.dark);
    const createGear = (id, position, radius, color, spread) => {
      const gear = part(id, position, spread);
      makeCylinder(gear, [0, 0, 0], radius, radius, 0.14, color, [Math.PI / 2, 0, 0]);
      addMesh(gear, new THREE.TorusGeometry(radius * 0.62, 0.035, 8, 24), COLORS.pale, [0, 0, 0.09]);
      makeCylinder(gear, [0, 0, 0.11], radius * 0.22, radius * 0.22, 0.12, COLORS.white, [Math.PI / 2, 0, 0]);
      for (let index = 0; index < 10; index += 1) {
        const angle = index * Math.PI * 2 / 10;
        makeBox(
          gear,
          [Math.cos(angle) * radius, Math.sin(angle) * radius, 0],
          [0.24, 0.12, 0.16],
          color,
          [0, 0, angle],
        );
      }
      return gear;
    };
    createGear("gear-a", [-0.48, 0.15, 0.12], 0.56, COLORS.cyan, [-0.18, 0.14, 0.18]);
    createGear("gear-b", [0.58, -0.18, 0.12], 0.4, COLORS.pale, [0.18, -0.14, 0.18]);
    const axle = part("axle", [0, 0, 0.12], [0, 0, 0.42]);
    makeCylinder(axle, [0, 0, 0], 0.09, 0.09, 0.55, COLORS.white);
  } else if (modelId === "automobile") {
    const chassis = part("chassis", [0, -0.24, 0], [0, -0.26, 0]);
    makeBox(chassis, [0, 0, 0], [2.3, 0.22, 0.9], COLORS.dark);
    const body = part("body", [0, -0.04, 0], [0, 0.12, 0]);
    makeBox(body, [0, 0, 0], [2.2, 0.3, 1.02], COLORS.blue);
    makeBox(body, [0.78, 0.13, 0], [0.42, 0.12, 1.08], COLORS.cyan);
    const cabin = part("cabin", [-0.08, 0.32, 0], [0, 0.34, 0]);
    makeBox(cabin, [0, 0, 0], [1.12, 0.48, 0.82], COLORS.pale);
    makeBox(cabin, [0, -0.02, 0.42], [0.82, 0.29, 0.025], COLORS.dark);
    const wheels = part("wheels", [0, -0.23, 0], [0, -0.1, 0]);
    for (const x of [-0.78, 0.78]) {
      for (const z of [-0.48, 0.48]) {
        makeCylinder(wheels, [x, -0.19, z], 0.25, 0.25, 0.15, COLORS.dark, [Math.PI / 2, 0, 0]);
        makeCylinder(wheels, [x, -0.19, z * 1.08], 0.1, 0.1, 0.17, COLORS.cyan, [Math.PI / 2, 0, 0]);
      }
    }
  } else if (modelId === "aircraft") {
    const fuselage = part("fuselage", [0, 0, 0], [0, 0, 0.32]);
    makeCylinder(fuselage, [0, 0, 0], 0.17, 0.22, 2.2, COLORS.pale, [Math.PI / 2, 0, 0]);
    makeSphere(fuselage, [0, 0, 1.08], [0.17, 0.17, 0.28], COLORS.white);
    const wings = part("wings", [0, -0.05, 0], [0.35, 0, 0]);
    makeBox(wings, [0, 0, 0.12], [2.6, 0.09, 0.48], COLORS.cyan);
    makeBox(wings, [0, 0, 0.4], [0.36, 0.07, 0.52], COLORS.blue);
    const tail = part("tail", [0, 0.1, -0.86], [0, 0.25, -0.2]);
    makeBox(tail, [0, 0, 0], [0.88, 0.07, 0.3], COLORS.blue);
    makeBox(tail, [0, 0.2, -0.04], [0.08, 0.48, 0.24], COLORS.pale);
    const engines = part("engines", [0, -0.18, 0.1], [0, -0.3, 0]);
    makeCylinder(engines, [-0.63, 0, 0], 0.12, 0.15, 0.58, COLORS.dark, [Math.PI / 2, 0, 0]);
    makeCylinder(engines, [0.63, 0, 0], 0.12, 0.15, 0.58, COLORS.dark, [Math.PI / 2, 0, 0]);
  } else if (modelId === "satellite") {
    const bus = part("bus", [0, 0, 0], [0, 0, 0.3]);
    makeBox(bus, [0, 0, 0], [0.72, 0.78, 0.62], COLORS.blue);
    makeBox(bus, [0, 0, 0.33], [0.42, 0.46, 0.04], COLORS.pale);
    const arrays = part("solar-arrays", [0, 0, 0], [0.55, 0, 0]);
    makeBox(arrays, [-1.03, 0, 0], [0.88, 0.72, 0.06], COLORS.dark);
    makeBox(arrays, [1.03, 0, 0], [0.88, 0.72, 0.06], COLORS.dark);
    for (const x of [-1.03, 1.03]) {
      for (let index = -2; index <= 2; index += 1) {
        makeBox(arrays, [x + index * 0.14, 0, 0.04], [0.018, 0.68, 0.018], COLORS.cyan);
      }
      makeBox(arrays, [x, 0, 0.04], [0.82, 0.018, 0.018], COLORS.cyan);
    }
    const antenna = part("antenna", [0, 0.22, 0.36], [0, 0.42, 0.32]);
    makeSegment(antenna, [0, 0, 0], [0, 0.62, 0], 0.025, COLORS.white);
    addMesh(antenna, new THREE.SphereGeometry(0.3, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), COLORS.pale, [0, 0.68, 0]);
  } else if (modelId === "tower") {
    const foundation = part("foundation", [0, -0.88, 0], [0, -0.24, 0]);
    makeBox(foundation, [0, 0, 0], [1.48, 0.18, 1.08], COLORS.dark);
    const floors = part("floors", [0, 0.16, 0], [0, 0.22, 0]);
    for (let level = 0; level < 5; level += 1) {
      makeBox(floors, [0, level * 0.34 - 0.78, 0], [1.2, 0.075, 0.82], level % 2 ? COLORS.blue : COLORS.pale);
    }
    const columns = part("columns", [0, 0.16, 0], [0.3, 0, 0]);
    for (const x of [-0.48, 0.48]) {
      for (const z of [-0.31, 0.31]) {
        makeCylinder(columns, [x, 0, z], 0.045, 0.045, 1.72, COLORS.cyan);
      }
    }
    const facade = part("facade", [0, 0.18, 0], [-0.28, 0, 0]);
    for (let level = 0; level < 5; level += 1) {
      makeBox(facade, [0, level * 0.34 - 0.76, 0.43], [0.76, 0.18, 0.035], COLORS.dark);
    }
  } else if (modelId === "server-rack") {
    const rack = part("rack", [0, 0, 0], [0, 0, 0.32]);
    makeBox(rack, [0, 0, 0], [1.3, 2.3, 0.62], COLORS.dark);
    makeBox(rack, [0, 0, 0.33], [1.08, 2.1, 0.06], COLORS.blue);
    const modules = part("modules", [0, 0, 0.4], [0, 0.35, 0.25]);
    for (let index = 0; index < 5; index += 1) {
      makeBox(modules, [0, 0.72 - index * 0.36, 0], [0.88, 0.24, 0.06], COLORS.dark);
      makeBox(modules, [-0.28, 0.72 - index * 0.36, 0.04], [0.22, 0.06, 0.025], COLORS.pale);
    }
    const indicators = part("indicators", [0.43, 0, 0.48], [0.25, 0, 0.48]);
    for (let index = 0; index < 5; index += 1) {
      makeSphere(indicators, [0, 0.72 - index * 0.36, 0], [0.045, 0.045, 0.025], COLORS.white, 0.7);
    }
  } else if (modelId === "abstract-molecule") {
    const bonds = part("bonds", [0, 0, 0], [0, 0, 0.25]);
    const atoms = part("atoms", [0, 0, 0], [0, 0, 0.48]);
    const points = [
      [0, 0.8, 0],
      [-0.78, 0.25, 0.1],
      [0.78, 0.25, -0.08],
      [-0.5, -0.6, -0.12],
      [0.55, -0.68, 0.1],
      [0, -0.05, 0.38],
    ];
    for (const [index, point] of points.entries()) {
      makeSphere(atoms, point, [0.22, 0.22, 0.22], index % 2 ? COLORS.cyan : COLORS.pale);
    }
    for (const [start, end] of [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 5], [1, 5], [2, 5]]) {
      makeSegment(bonds, points[start], points[end], 0.035, COLORS.white);
    }
  } else if (modelId === "camera") {
    const body = part("camera-body", [0, 0, 0], [0, 0, 0.28]);
    makeBox(body, [0, 0, 0], [1.62, 1.02, 0.56], COLORS.blue);
    makeBox(body, [-0.48, 0.62, 0], [0.54, 0.22, 0.42], COLORS.dark);
    const lens = part("lens", [0, 0, 0.38], [0, 0, 0.52]);
    makeCylinder(lens, [0, 0, 0.26], 0.34, 0.43, 0.62, COLORS.dark, [Math.PI / 2, 0, 0]);
    makeCylinder(lens, [0, 0, 0.59], 0.25, 0.25, 0.06, COLORS.cyan, [Math.PI / 2, 0, 0]);
    const controls = part("controls", [0.42, 0.56, 0], [0.32, 0.28, 0]);
    makeCylinder(controls, [0, 0, 0], 0.14, 0.14, 0.12, COLORS.pale);
    makeSphere(controls, [-0.53, 0.02, 0], [0.06, 0.06, 0.04], COLORS.white, 0.7);
  }

  const bounds = new THREE.Box3().setFromObject(root);
  const size = bounds.getSize(new THREE.Vector3());
  const maxDimension = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
    throw new Error(`O modelo esquemático "${modelId}" não contém geometria visível.`);
  }
  const center = bounds.getCenter(new THREE.Vector3());
  root.scale.setScalar(2.7 / maxDimension);
  root.position.copy(center).multiplyScalar(-root.scale.x);
  root.userData.boundsSize = size.multiplyScalar(root.scale.x);

  return { root, parts };
}

function addSceneLights(scene) {
  scene.add(new THREE.HemisphereLight(0xbdefff, 0x06121b, 1.55));
  const key = new THREE.DirectionalLight(COLORS.white, 2.25);
  key.position.set(3.2, 4.2, 5.2);
  scene.add(key);
  const rim = new THREE.PointLight(COLORS.cyan, 36, 10);
  rim.position.set(-2.2, 1.4, -2.6);
  scene.add(rim);
  const fill = new THREE.PointLight(COLORS.blue, 18, 8);
  fill.position.set(2.3, -1.3, 3);
  scene.add(fill);
}

function normalizeText(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function disposeInstance(root, disposeGeometry) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    if (disposeGeometry) node.geometry.dispose();
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      material.dispose();
    }
  });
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
    node.traverse((child) => {
      if (child.isMesh) {
        child.userData.componentId = component.id;
        child.material = Array.isArray(child.material)
          ? child.material.map((material) => material.clone())
          : child.material.clone();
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
          ? child.material.map((material) => material.clone())
          : child.material.clone();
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
  return createModelGroup(model.id);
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
  let zoomDistance = 4.8;
  let fitDistance = 4.8;
  let zoomFactor = 1;
  let dragState = null;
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
  const catalog = [...MODEL_CATALOG];
  const loader = new GLTFLoader();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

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
    renderer.toneMappingExposure = 1.08;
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
  ui.rendererStatus.textContent = renderer ? "WEBGL / ATIVO" : "WEBGL INDISPONÍVEL";

  function makeThumbnail(model) {
    if (!renderer) return null;
    const instance = createInstance(model);
    const previewScene = new THREE.Scene();
    addSceneLights(previewScene);
    previewScene.add(instance.root);
    const previewCamera = new THREE.PerspectiveCamera(39, 4 / 3, 0.1, 80);
    previewCamera.position.set(0, 0.06, 4.9);
    previewCamera.lookAt(0, 0, 0);
    renderer.setSize(120, 90, false);
    renderer.setClearColor(COLORS.background, 0);
    renderer.clear();
    renderer.render(previewScene, previewCamera);
    const preview = renderer.domElement.toDataURL("image/png");
    disposeInstance(instance.root, !instance.root.userData.isImported);
    return preview;
  }

  function populateThumbnails() {
    if (!renderer) return;
    for (const model of catalog) {
      thumbnails.set(model.id, makeThumbnail(model));
    }
  }

  function setSelectedComponent(componentId) {
    selectedComponent = componentId;
    ui.componentList.querySelectorAll("[data-component-id]").forEach((button) => {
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
      if (component) ui.viewerMode.textContent = `DETALHE / ${component.name.toUpperCase()}`;
    } else {
      ui.viewerMode.textContent = exploded ? "VISTA DETALHADA" : "VISTA COMPLETA";
    }
  }

  function renderComponents() {
    ui.componentList.replaceChildren();
    if (!selectedModel) return;
    ui.componentCount.textContent = String(selectedModel.components.length).padStart(2, "0");
    for (const component of selectedModel.components) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "intel-component";
      button.dataset.componentId = component.id;
      button.setAttribute("aria-pressed", "false");
      const label = document.createElement("span");
      label.textContent = component.name;
      const description = document.createElement("small");
      description.textContent = component.description;
      button.append(label, description);
      button.addEventListener("click", () => setSelectedComponent(component.id));
      ui.componentList.append(button);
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
    if (!model) return;
    if (model.id === selectedModel?.id) return;
    if (modelRoot) {
      scene.remove(modelRoot);
      disposeInstance(modelRoot, !modelRoot.userData.isImported);
    }
    selectedModel = model;
    selectedComponent = null;
    exploded = false;
    zoomFactor = 1;
    ui.viewerMode.textContent = "VISTA COMPLETA";
    const instance = renderer ? createInstance(model) : { root: new THREE.Group(), parts: new Map() };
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
    updateCameraFit();

    ui.viewerTitle.textContent = model.name;
    ui.selectedName.textContent = model.name;
    ui.selectedCategory.textContent = CATEGORIES[model.categoryId] ?? CATEGORIES.imported;
    ui.selectedDescription.textContent = model.description;
    ui.modelProvenance.textContent = model.source ?? "MODELO ESQUEMÁTICO · GEOMETRIA LOCAL";
    ui.specStatus.textContent = model.importedScene ? "NÃO FORNECIDAS NO FICHEIRO" : "NÃO DISPONÍVEIS";
    ui.provenanceNote.textContent = model.importedScene
      ? "Nome e componentes lidos do GLB local; especificações não foram verificadas."
      : "Geometria procedural demonstrativa; sem medidas ou características técnicas validadas.";
    renderComponents();
    if (recordRecent) {
      recentModels.splice(recentModels.indexOf(model.id), 1);
      recentModels.unshift(model.id);
      recentModels.length = Math.min(recentModels.length, 6);
    }
    renderLibrary();
    setSelectedComponent(null);
    if (announce) {
      renderAssistantMessage("F.R.I.D.A.Y.", `Modelo identificado pelo catálogo local: ${model.name}. A ficha contém ${model.components.length} componentes; especificações técnicas não disponíveis.`);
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
      select.setAttribute("aria-pressed", String(model.id === selectedModel?.id));
      select.setAttribute("aria-label", `Selecionar ${model.name}`);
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
      category.textContent = CATEGORIES[model.categoryId] ?? CATEGORIES.imported;
      text.append(name, category);
      select.append(preview, text);
      select.addEventListener("click", () => updateSelectedModel(model));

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

  function updateExplodedPositions() {
    if (!modelParts.size) return;
    for (const part of modelParts.values()) {
      part.userData.targetPosition = part.userData.restPosition.clone()
        .add(part.userData.explodeOffset.clone().multiplyScalar(exploded ? 1 : 0));
    }
    ui.viewerMode.textContent = exploded ? "VISTA DETALHADA" : "VISTA COMPLETA";
    root.querySelector('[data-intel-action="explode"]').setAttribute("aria-pressed", String(exploded));
    root.querySelector('[data-intel-action="explode"]').classList.toggle("is-active", exploded);
    setSelectedComponent(selectedComponent);
  }

  function resizeRenderer() {
    if (!renderer) return;
    const width = Math.floor(ui.viewport.clientWidth);
    const height = Math.floor(ui.viewport.clientHeight);
    if (width <= 0 || height <= 0 || (width === lastWidth && height === lastHeight)) return;
    lastWidth = width;
    lastHeight = height;
    renderer.setSize(width, height, false);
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
    camera.position.z = zoomDistance;
    camera.lookAt(0, 0, 0);
  }

  function frame(time) {
    animationFrame = 0;
    if (!active || document.hidden || !renderer) return;
    const delta = lastFrameTime ? Math.min((time - lastFrameTime) / 1000, 0.05) : 0;
    lastFrameTime = time;
    resizeRenderer();
    if (modelRoot) {
      if (autoRotate && !dragState) modelRoot.rotation.y += delta * 0.18;
      if (modelRoot.userData.targetScale) {
        modelRoot.scale.lerp(modelRoot.userData.targetScale, Math.min(delta * 3.5, 1));
      }
      if (modelRoot.userData.targetPosition) {
        modelRoot.position.lerp(modelRoot.userData.targetPosition, Math.min(delta * 3.5, 1));
      }
      if (selectedModel?.animation === "gears") {
        const gearA = modelParts.get("gear-a");
        const gearB = modelParts.get("gear-b");
        if (gearA) gearA.rotation.z += delta * 0.42;
        if (gearB) gearB.rotation.z -= delta * 0.6;
      }
      const mixer = modelRoot.userData.animationMixer;
      mixer?.update(delta);
      for (const part of modelParts.values()) {
        if (part.userData.targetPosition) part.position.lerp(part.userData.targetPosition, Math.min(delta * 7, 1));
      }
    }
    renderer.render(scene, camera);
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
    if (!model) return "Selecione primeiro um modelo da biblioteca.";

    const component = model.components.find((item) => {
      const label = normalizeText(item.name);
      return label.length > 2 && prompt.includes(label);
    });
    if (component) return `${component.name}: ${component.description}`;
    if (/\b(componentes|partes|pecas|elementos)\b/.test(prompt)) {
      return `Componentes listados para ${model.name}: ${model.components.map((item) => item.name).join(", ")}. As descrições são visuais e não equivalem a especificações técnicas.`;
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
    button.addEventListener("click", () => {
      const { intelAction } = button.dataset;
      if (intelAction === "zoom-in") zoomFactor = Math.max(0.55, zoomFactor - 0.1);
      if (intelAction === "zoom-out") zoomFactor = Math.min(2.2, zoomFactor + 0.1);
      if (intelAction === "zoom-in" || intelAction === "zoom-out") {
        updateCameraFit();
      } else if (intelAction === "reset") {
        zoomFactor = 1;
        updateCameraFit();
        camera.position.y = 0.08;
        if (modelRoot) modelRoot.rotation.set(-0.06, 0, 0);
        exploded = false;
        updateExplodedPositions();
      } else if (intelAction === "rotate") {
        autoRotate = !autoRotate;
        button.setAttribute("aria-pressed", String(autoRotate));
        button.classList.toggle("is-active", autoRotate);
      } else if (intelAction === "explode") {
        exploded = !exploded;
        updateExplodedPositions();
      }
    });
  });

  ui.viewport.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.target.closest("button")) return;
    dragState = { x: event.clientX, y: event.clientY, moved: false };
    ui.viewport.setPointerCapture(event.pointerId);
  });

  ui.viewport.addEventListener("pointermove", (event) => {
    if (!dragState || !modelRoot) return;
    const deltaX = event.clientX - dragState.x;
    const deltaY = event.clientY - dragState.y;
    if (Math.abs(deltaX) + Math.abs(deltaY) > 2) dragState.moved = true;
    modelRoot.rotation.y += deltaX * 0.008;
    modelRoot.rotation.x = THREE.MathUtils.clamp(modelRoot.rotation.x + deltaY * 0.008, -1.45, 1.45);
    dragState.x = event.clientX;
    dragState.y = event.clientY;
  });

  ui.viewport.addEventListener("pointerup", (event) => {
    if (!dragState) return;
    const didMove = dragState.moved;
    dragState = null;
    if (didMove || !modelRoot) return;
    const bounds = ui.viewport.getBoundingClientRect();
    pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(modelRoot, true)
      .find((intersection) => intersection.object.userData.componentId);
    if (hit) setSelectedComponent(hit.object.userData.componentId);
  });

  ui.viewport.addEventListener("pointercancel", () => {
    dragState = null;
  });

  ui.viewport.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoomFactor = THREE.MathUtils.clamp(zoomFactor + event.deltaY * 0.0008, 0.55, 2.2);
    updateCameraFit();
  }, { passive: false });

  ui.importButton.addEventListener("click", () => ui.importInput.click());
  ui.importInput.addEventListener("change", async () => {
    const file = ui.importInput.files?.[0];
    if (!file) return;
    if (file.size > 40 * 1024 * 1024) {
      ui.importStatus.textContent = "Ficheiro excede o limite local de 40 MB.";
      ui.importInput.value = "";
      return;
    }
    ui.importButton.disabled = true;
    ui.importStatus.textContent = "A VALIDAR FICHEIRO GLB LOCAL...";
    try {
      const arrayBuffer = await file.arrayBuffer();
      const gltf = await new Promise((resolve, reject) => {
        loader.parse(arrayBuffer, "", resolve, reject);
      });
      if (!gltf.scene) throw new Error("O ficheiro não contém uma cena 3D.");
      const components = gltf.scene.children.map((node, index) => ({
        id: `imported-part-${index}`,
        name: node.name.trim() || `ELEMENTO ${String(index + 1).padStart(2, "0")}`,
        description: node.name.trim()
          ? "Nome lido do nó no ficheiro GLB; função e especificações não verificadas."
          : "Elemento do ficheiro GLB sem nome declarado; função técnica não disponível.",
      }));
      if (components.length === 0) {
        components.push({
          id: "scene",
          name: gltf.scene.name.trim() || "CENA 3D",
          description: "Cena do ficheiro GLB; o ficheiro não declara componentes separados.",
        });
      }
      const importedModel = {
        id: `imported-${Date.now()}-${++importSequence}`,
        name: file.name.replace(/\.glb$/i, "").toUpperCase(),
        categoryId: "imported",
        description: `Ficheiro GLB carregado localmente: ${file.name}. Os metadados e especificações não foram verificados.`,
        components,
        importedScene: gltf.scene,
        animations: gltf.animations ?? [],
        source: "GLB LOCAL · NÃO ENVIADO",
      };
      const thumbnail = makeThumbnail(importedModel);
      catalog.unshift(importedModel);
      if (thumbnail) thumbnails.set(importedModel.id, thumbnail);
      ui.category.value = "imported";
      categoryFilter = "imported";
      setLibraryFilter("all");
      updateSelectedModel(importedModel);
      ui.importStatus.textContent = importedModel.animations.length
        ? "GLB carregado localmente; animação incorporada disponível."
        : "GLB carregado localmente; sem animações incorporadas.";
    } catch (error) {
      ui.importStatus.textContent = `Falha ao importar GLB: ${error.message}`;
      console.error("Falha ao ler o modelo GLB local.", error);
    } finally {
      ui.importButton.disabled = false;
      ui.importInput.value = "";
    }
  });

  ui.filterButtons.forEach((button) => {
    const selected = button.dataset.libraryFilter === libraryFilter;
    button.setAttribute("aria-pressed", String(selected));
  });
  root.querySelector('[data-intel-action="rotate"]').setAttribute("aria-pressed", String(autoRotate));
  root.querySelector('[data-intel-action="rotate"]').classList.toggle("is-active", autoRotate);
  if (renderer) populateThumbnails();
  updateSelectedModel(catalog[0], { recordRecent: false, announce: false });
  renderLibrary();
  renderAssistantMessage(
    "F.R.I.D.A.Y.",
    "Assistente contextual local pronta. As respostas usam apenas a ficha do modelo selecionado; especificações não fornecidas serão indicadas como indisponíveis.",
  );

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
