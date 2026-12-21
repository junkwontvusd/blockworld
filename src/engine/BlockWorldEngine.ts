import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  addItemToInventory,
  applyArmorDamageReduction,
  calculateArmorDefense,
  consumeSelectedSlot,
  createEmptyArmor,
  createStarterInventory,
  getAttackDamage,
  getHarvestDuration,
  HOTBAR_SIZE,
} from '../game/inventory';
import { getItemDef, isSolidBlock } from '../game/items';
import {
  BREAK_REACH,
  blockOverlapsPlayer,
  isNightTime,
  PLAYER_EYE_HEIGHT,
  resolvePlaceReach,
  stepPlayerPhysics,
  type BodyState,
} from '../game/physics';
import {
  BlockId,
  ItemConst,
  type BiomeType,
  type ChatMessage,
  type ClientMessage,
  type DropState,
  type EquippedArmor,
  type GameMode,
  type GameSettings,
  type HudSnapshot,
  type InventorySlot,
  type ItemId,
  type MobState,
  type MobType,
  type RemotePlayer,
  type SavedWorld,
  type ScreenState,
  type ServerMessage,
  type VillageStyle,
  type VillagerProfession,
  type WorldConfig,
} from '../game/types';
import { PROFESSION_LABELS, VILLAGE_STYLE_LABELS } from '../game/villagerTrades';
import {
  CHUNK_SIZE,
  VoxelWorldData,
  WORLD_HEIGHT,
  buildVillagePlan,
  computePlacementTarget,
  findEmptyVillageSiteNearPlayer,
  getBiome,
  raycastVoxel,
  worldToChunk,
  type VoxelHit,
} from '../game/worldGen';
import { GameAudio } from './audio';
import { buildChunkGeometries } from './chunkMesher';
import {
  createDropMesh,
  createMobModel,
  createPlayerModel,
  updateHeldItemVisual,
  type ArticulatedEntity,
} from './models';
import { createVoxelMaterials, getItemIconUrl, type AtlasBundle } from './textures';

const MAX_PARTICLES = 140;
const SNOW_PARTICLE_COUNT = 320;
const DAY_DURATION_SECONDS = 360; // 6 minutes per full day-night cycle

interface ChunkMeshGroup {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  opaque?: THREE.Mesh;
  cutout?: THREE.Mesh;
  water?: THREE.Mesh;
  ice?: THREE.Mesh;
  lava?: THREE.Mesh;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface ArrowProj {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  mesh: THREE.Mesh;
  kind?: 'arrow' | 'snowball';
  damage?: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onInventoryChange: (inv: (InventorySlot | null)[], armor: EquippedArmor) => void;
  onChatUpdate: (messages: ChatMessage[]) => void;
  onOpenCraftingTable: () => void;
  onOpenInventory: () => void;
  onOpenVillagerTrade: (mobId: string, profession: VillagerProfession, style: VillageStyle) => void;
  onOpenChat: () => void;
  onPauseRequest: () => void;
  onPlayerDied: () => void;
  onRoomJoined: (roomCode: string, config: WorldConfig, isHost: boolean) => void;
  onRoomError: (message: string) => void;
  onWorldConfigChanged: (config: WorldConfig) => void;
}

// Reusable scratch math objects (zero GC in animation loop)
const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _skyDay = new THREE.Color(0x7ec0f8);
const _skyDawn = new THREE.Color(0xf09f6d);
const _skyNight = new THREE.Color(0x0d152a);
const _skyPolarMist = new THREE.Color(0xd5e6f7);
const _tmpSky = new THREE.Color();

export class BlockWorldEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly isSoftwareGl: boolean;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly atlas: AtlasBundle;
  private readonly audio = new GameAudio();

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunMesh: THREE.Mesh;
  private readonly moonMesh: THREE.Mesh;
  private readonly stars: THREE.Points;
  private readonly cloudsGroup: THREE.Group;

  private readonly highlightBox: THREE.LineSegments;
  private readonly placementPreviewGroup: THREE.Group;
  private readonly placementPreviewEdges: THREE.LineSegments;
  private readonly placementPreviewFill: THREE.Mesh;
  private readonly crackBox: THREE.Mesh;
  private readonly viewModelGroup: THREE.Group;
  private readonly viewHandMesh: THREE.Mesh;
  private readonly viewItemMesh: THREE.Mesh;
  private readonly viewItemSprite: THREE.Mesh;
  private readonly viewIconTexCache = new Map<number, THREE.Texture>();

  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particles: Particle[] = [];
  private particleCursor = 0;
  private readonly snowSystem: THREE.Points;
  private readonly snowPositions: Float32Array;
  private currentBiome: BiomeType = 'plains';
  private currentSnowing = false;

  private worldConfig: WorldConfig;
  private worldData: VoxelWorldData;
  private chunkMeshes = new Map<string, ChunkMeshGroup>();
  private settings: GameSettings;
  private screenState: ScreenState = 'title';

  // Player state
  private body: BodyState = {
    x: 0.5,
    y: 22,
    z: 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
    onGround: false,
    flying: false,
    inWater: false,
    inLava: false,
    coyoteTimer: 0,
    fallPeakY: 22,
  };
  private yaw = -0.35;
  private pitch = -0.12;
  private hp = 20;
  private readonly maxHp = 20;
  private hunger = 20;
  private readonly maxHunger = 20;
  private hungerDrainTimer = 0;
  private regenTimer = 0;
  private lavaTickTimer = 0;
  private spawnPoint = { x: 0.5, y: 20, z: 0.5 };
  private selectedSlot = 0;
  private inventory: (InventorySlot | null)[] = createStarterInventory('creative');
  private armor: EquippedArmor = createEmptyArmor();

  // Time & cycle
  private timeOfDay = 0.22; // bright morning-noon
  private dayCount = 1;
  private titleTourAngle = 0;

  // Targeting & mining
  private breakHit: VoxelHit | null = null;
  private placeHit: VoxelHit | null = null;
  private targetVillager: MobState | null = null;
  private miningProgress = 0;
  private miningKey = '';
  private attackSwing = 0;
  private walkBobPhase = 0;
  private footstepDist = 0;
  private damageFlash = 0;
  private shakeTrauma = 0;
  private toast: string | null = null;
  private toastTimer = 0;

  // Input state
  private keys = new Set<string>();
  private mouseLeftHeld = false;
  private mouseRightHeld = false;
  private rightClickCooldown = 0;
  private leftClickCooldown = 0;
  private jumpJustPressed = false;
  private lastSpacePressTime = 0;
  private pointerLocked = false;
  private draggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;

  // Entities
  private mobs: MobState[] = [];
  private mobEntities = new Map<string, ArticulatedEntity>();
  private drops: DropState[] = [];
  private dropMeshes = new Map<string, THREE.Group>();
  private arrows: ArrowProj[] = [];
  private mobSpawnTimer = 2.5;
  private mobSyncTimer = 0;
  private spawnedVillageIds = new Set<string>();
  private villageScanTimer = 0;

  // Multiplayer
  private ws: WebSocket | null = null;
  private mpStatus: 'offline' | 'connecting' | 'connected' | 'error' = 'offline';
  private roomCode: string | null = null;
  private myPlayerId: string | null = null;
  private isHost = false;
  private remotePlayers = new Map<string, { state: RemotePlayer; model: ArticulatedEntity }>();
  private chatMessages: ChatMessage[] = [];
  private lastNetMoveSent = 0;

  // Loop & lifecycle
  private frameId = 0;
  private lastTime = performance.now();
  private disposed = false;
  private hudEmitTimer = 0;
  private fpsSamples: number[] = [];
  private currentFps = 60;
  private chunkBuildQueue: [number, number][] = [];
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: WorldConfig,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.worldConfig = { ...initialConfig };
    this.settings = { ...initialSettings };
    this.worldData = new VoxelWorldData(initialConfig.seed, initialConfig.terrain);
    this.audio.setVolume(initialSettings.volume);

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && initialSettings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = _skyDay.clone();
    this.scene.fog = new THREE.Fog(_skyDay.clone(), 28, 72);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const aspect = (container.clientWidth || 1280) / (container.clientHeight || 720);
    this.camera = new THREE.PerspectiveCamera(initialSettings.fov, aspect, 0.1, 180);
    this.scene.add(this.camera);

    // Warm sun directional key light + cool sky/ground hemisphere fill
    this.hemiLight = new THREE.HemisphereLight(0xbbe0ff, 0x4d3f2e, 0.64);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1cc, 0.95);
    this.sunLight.position.set(32, 48, 22);
    this.sunLight.castShadow = !this.isSoftwareGl && initialSettings.shadows;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    const sd = 28;
    this.sunLight.shadow.camera.left = -sd;
    this.sunLight.shadow.camera.right = sd;
    this.sunLight.shadow.camera.top = sd;
    this.sunLight.shadow.camera.bottom = -sd;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Sun & Moon voxel discs
    this.sunMesh = new THREE.Mesh(
      new THREE.BoxGeometry(6, 6, 1.2),
      new THREE.MeshBasicMaterial({ color: 0xfff099 }),
    );
    this.scene.add(this.sunMesh);
    this.moonMesh = new THREE.Mesh(
      new THREE.BoxGeometry(5, 5, 1.2),
      new THREE.MeshBasicMaterial({ color: 0xdbe7ff }),
    );
    this.scene.add(this.moonMesh);

    // Night starfield
    const starPositions = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.85);
      const r = 115;
      starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPositions[i * 3 + 1] = Math.cos(phi) * r;
      starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 1.35, transparent: true, opacity: 0 }),
    );
    this.scene.add(this.stars);

    // Voxel clouds
    this.cloudsGroup = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
    });
    for (let i = 0; i < 18; i++) {
      const w = 6 + (i % 4) * 3;
      const d = 4 + (i % 3) * 2.5;
      const c = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, d), cloudMat);
      c.position.set(
        ((i * 29) % 140) - 70,
        42 + (i % 3) * 2,
        ((i * 41) % 140) - 70,
      );
      this.cloudsGroup.add(c);
    }
    this.scene.add(this.cloudsGroup);

    // Voxel atlas & materials
    this.atlas = createVoxelMaterials(this.renderer);

    // Block highlight wireframe
    const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.012, 1.012, 1.012));
    this.highlightBox = new THREE.LineSegments(
      hlGeo,
      new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.72 }),
    );
    this.highlightBox.visible = false;
    this.scene.add(this.highlightBox);

    // Block placement preview (works at short and extended distances)
    this.placementPreviewGroup = new THREE.Group();
    this.placementPreviewEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006)),
      new THREE.LineBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.92 }),
    );
    this.placementPreviewFill = new THREE.Mesh(
      new THREE.BoxGeometry(1.002, 1.002, 1.002),
      new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
    );
    this.placementPreviewGroup.add(this.placementPreviewEdges);
    this.placementPreviewGroup.add(this.placementPreviewFill);
    this.placementPreviewGroup.visible = false;
    this.scene.add(this.placementPreviewGroup);

    // Mining crack overlay
    this.crackBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 1.02, 1.02),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    this.crackBox.visible = false;
    this.scene.add(this.crackBox);

    // First-person viewmodel attached to camera
    this.viewModelGroup = new THREE.Group();
    this.viewModelGroup.position.set(0.44, -0.35, -0.62);
    this.viewHandMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.36, 0.16),
      new THREE.MeshLambertMaterial({ color: 0xe3b996 }),
    );
    this.viewHandMesh.rotation.set(0.4, -0.3, -0.2);
    this.viewItemMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.28, 0.28),
      new THREE.MeshLambertMaterial({ color: 0xffffff }),
    );
    this.viewItemMesh.position.set(-0.02, 0.06, -0.05);
    this.viewItemMesh.rotation.set(0.2, 0.6, 0);
    this.viewItemMesh.visible = false;
    this.viewItemSprite = new THREE.Mesh(
      new THREE.PlaneGeometry(0.44, 0.44),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        alphaTest: 0.4,
        side: THREE.DoubleSide,
      }),
    );
    this.viewItemSprite.position.set(0.02, 0.08, -0.04);
    this.viewItemSprite.rotation.set(0.08, -0.28, 0.12);
    this.viewItemSprite.visible = false;
    this.viewModelGroup.add(this.viewHandMesh, this.viewItemMesh, this.viewItemSprite);
    this.camera.add(this.viewModelGroup);

    // Pooled particle ring buffer
    const pGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
      });
      _mat4.makeTranslation(0, -100, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Pooled snowstorm weather system for polar & alpine biomes
    this.snowPositions = new Float32Array(SNOW_PARTICLE_COUNT * 3);
    for (let i = 0; i < SNOW_PARTICLE_COUNT; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 34;
      this.snowPositions[i * 3 + 1] = Math.random() * 20;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 34;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snowSystem = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({
        color: 0xf4f9ff,
        size: 0.24,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
      }),
    );
    this.snowSystem.frustumCulled = false;
    this.snowSystem.visible = false;
    this.scene.add(this.snowSystem);

    // Load initial terrain synchronously around spawn for crisp first paint
    this.rebuildWorld(initialConfig, null, true);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.tick();
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.resizeObserver.disconnect();
    this.disconnectMultiplayer();
    this.clearChunks();
    this.clearEntities();
    this.atlas.texture.dispose();
    this.atlas.opaqueMaterial.dispose();
    this.atlas.cutoutMaterial.dispose();
    this.atlas.waterMaterial.dispose();
    this.atlas.iceMaterial.dispose();
    this.atlas.lavaMaterial.dispose();
    this.snowSystem.geometry.dispose();
    (this.snowSystem.material as THREE.PointsMaterial).dispose();
    for (const tex of this.viewIconTexCache.values()) {
      tex.dispose();
    }
    this.viewIconTexCache.clear();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private clearChunks() {
    for (const c of this.chunkMeshes.values()) {
      this.scene.remove(c.group);
      c.opaque?.geometry.dispose();
      c.cutout?.geometry.dispose();
      c.water?.geometry.dispose();
      c.ice?.geometry.dispose();
      c.lava?.geometry.dispose();
    }
    this.chunkMeshes.clear();
    this.chunkBuildQueue = [];
  }

  private clearEntities() {
    for (const ent of this.mobEntities.values()) {
      this.scene.remove(ent.group);
    }
    this.mobEntities.clear();
    this.mobs = [];
    this.spawnedVillageIds.clear();
    this.targetVillager = null;
    for (const dm of this.dropMeshes.values()) {
      this.scene.remove(dm);
    }
    this.dropMeshes.clear();
    this.drops = [];
    for (const ar of this.arrows) {
      this.scene.remove(ar.mesh);
    }
    this.arrows = [];
  }

  public rebuildWorld(
    config: WorldConfig,
    saved: SavedWorld | null,
    initialFastLoad = false,
  ) {
    this.clearChunks();
    this.clearEntities();
    this.worldConfig = { ...config };
    this.worldData = new VoxelWorldData(config.seed, config.terrain);
    if (saved?.blockDeltas) {
      this.worldData.loadDeltas(saved.blockDeltas, saved.addedVillages);
    }

    // Determine initial radius (keep software WebGL crisp & fast on first paint)
    const radius = initialFastLoad ? Math.min(2, this.settings.renderDistance) : this.settings.renderDistance;
    const sp = saved?.player
      ? { x: saved.player.spawnX, y: saved.player.spawnY, z: saved.player.spawnZ }
      : this.worldData.findSpawnPoint();
    this.spawnPoint = sp;

    const px = saved?.player?.x ?? sp.x;
    const py = saved?.player?.y ?? sp.y;
    const pz = saved?.player?.z ?? sp.z;

    this.body = {
      x: px,
      y: py,
      z: pz,
      vx: 0,
      vy: 0,
      vz: 0,
      onGround: false,
      flying: config.mode === 'creative' && Boolean(saved?.player?.flying),
      inWater: false,
      inLava: false,
      coyoteTimer: 0,
      fallPeakY: py,
    };
    this.yaw = saved?.player?.yaw ?? -0.45;
    this.pitch = saved?.player?.pitch ?? -0.08;
    this.hp = config.mode === 'creative' ? this.maxHp : (saved?.player?.hp ?? this.maxHp);
    this.hunger =
      config.mode === 'creative' ? this.maxHunger : (saved?.player?.hunger ?? this.maxHunger);
    this.timeOfDay = saved?.timeOfDay ?? 0.22;
    this.dayCount = saved?.dayCount ?? 1;
    this.selectedSlot = saved?.player?.selectedSlot ?? 0;
    this.inventory = saved?.player?.inventory
      ? saved.player.inventory.map((s) => (s ? { ...s } : null))
      : createStarterInventory(config.mode);
    this.armor = saved?.player?.armor ? { ...saved.player.armor } : createEmptyArmor();
    this.miningProgress = 0;
    this.damageFlash = 0;

    // Pre-populate chunks around player
    const pcx = worldToChunk(px);
    const pcz = worldToChunk(pz);
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        this.worldData.ensureChunk(pcx + dx, pcz + dz);
      }
    }
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        this.buildOrReplaceChunkMesh(pcx + dx, pcz + dz);
      }
    }

    // Spawn biome-specific wildlife & village residents/golems
    if (config.terrain !== 'flat') {
      this.spawnInitialAnimals();
      this.syncNearbyVillagesEntities();
    }

    this.currentBiome = getBiome(Math.floor(px), Math.floor(pz), this.worldData.seedNum, config.terrain);
    this.updateViewModelItem();
    this.callbacks.onInventoryChange(this.inventory, this.armor);
    this.emitHud();
  }

  private spawnInitialAnimals() {
    const biome = getBiome(
      Math.floor(this.spawnPoint.x),
      Math.floor(this.spawnPoint.z),
      this.worldData.seedNum,
      this.worldConfig.terrain,
    );
    const types: MobType[] =
      biome === 'arctic'
        ? ['polar_bear', 'polar_bear']
        : biome === 'antarctic'
          ? ['penguin', 'penguin', 'penguin']
          : biome === 'desert'
            ? []
            : ['sheep', 'pig', 'sheep'];
    for (let i = 0; i < types.length; i++) {
      const type = types[i];
      const ang = (i / Math.max(1, types.length)) * Math.PI * 2 + 0.6;
      const dist = 7 + i * 2.5;
      const x = Math.round(this.spawnPoint.x + Math.cos(ang) * dist) + 0.5;
      const z = Math.round(this.spawnPoint.z + Math.sin(ang) * dist) + 0.5;
      const y = this.findSurfaceY(Math.floor(x), Math.floor(z));
      if (y > 2) {
        const hp = type === 'polar_bear' ? 24 : 10;
        this.addMob({
          id: `mob_init_${i}_${Date.now()}`,
          type,
          x,
          y,
          z,
          vx: 0,
          vy: 0,
          vz: 0,
          yaw: Math.random() * Math.PI * 2,
          hp,
          maxHp: hp,
          hostile: false,
          attackCooldown: 0,
          fuseTimer: 0,
          hitFlash: 0,
          wanderTimer: 1 + Math.random() * 2,
          wanderYaw: Math.random() * Math.PI * 2,
          deadTimer: 0,
        });
      }
    }
  }

  private syncNearbyVillagesEntities() {
    if (this.mpStatus === 'connected' && !this.isHost) return;
    if (this.worldConfig.terrain === 'flat' && this.worldData.addedVillages.length === 0) return;

    const plans = this.worldData.getVillagePlansInRange(this.body.x, this.body.z, 76);
    const profSets: Record<VillageStyle, VillagerProfession[]> = {
      plains: ['farmer', 'merchant', 'blacksmith'],
      forest: ['farmer', 'merchant', 'librarian'],
      meadow: ['farmer', 'merchant', 'librarian'],
      desert: ['farmer', 'merchant', 'blacksmith'],
      arctic: ['farmer', 'researcher', 'librarian'],
      antarctic: ['researcher', 'merchant', 'blacksmith'],
      mountain: ['farmer', 'blacksmith', 'merchant'],
    };

    for (const plan of plans) {
      if (this.spawnedVillageIds.has(plan.record.id)) continue;
      this.spawnedVillageIds.add(plan.record.id);

      const style = plan.record.style;
      const profs = profSets[style];
      plan.spawnPoints.villagers.forEach((sp, idx) => {
        const sy = Math.max(sp.y, this.findSurfaceY(Math.floor(sp.x), Math.floor(sp.z)));
        this.addMob({
          id: `vil_${plan.record.id}_v${idx}`,
          type: 'villager',
          x: sp.x,
          y: sy > 2 ? sy : sp.y,
          z: sp.z,
          vx: 0,
          vy: 0,
          vz: 0,
          yaw: Math.random() * Math.PI * 2,
          hp: 20,
          maxHp: 20,
          hostile: false,
          attackCooldown: 0,
          fuseTimer: 0,
          hitFlash: 0,
          wanderTimer: 2,
          wanderYaw: 0,
          deadTimer: 0,
          villageId: plan.record.id,
          biomeStyle: style,
          profession: profs[idx % profs.length],
          homeX: sp.homeX,
          homeY: sp.homeY,
          homeZ: sp.homeZ,
          workX: sp.workX,
          workZ: sp.workZ,
        });
      });

      const gSpawn = plan.spawnPoints.golems[0];
      if (gSpawn) {
        const primaryGolem: MobType =
          style === 'desert'
            ? 'desert_golem'
            : style === 'arctic' || style === 'antarctic'
              ? 'ice_golem'
              : style === 'mountain'
                ? 'mountain_golem'
                : 'iron_golem';
        const gy = Math.max(gSpawn.y, this.findSurfaceY(Math.floor(gSpawn.x), Math.floor(gSpawn.z)));
        const gHp = style === 'mountain' ? 50 : 45;
        this.addMob({
          id: `vil_${plan.record.id}_g0`,
          type: primaryGolem,
          x: gSpawn.x,
          y: gy > 2 ? gy : gSpawn.y,
          z: gSpawn.z,
          vx: 0,
          vy: 0,
          vz: 0,
          yaw: 0,
          hp: gHp,
          maxHp: gHp,
          hostile: false,
          attackCooldown: 0,
          fuseTimer: 0,
          hitFlash: 0,
          wanderTimer: 2,
          wanderYaw: 0,
          deadTimer: 0,
          villageId: plan.record.id,
          biomeStyle: style,
          homeX: plan.record.cx + 0.5,
          homeY: plan.record.cy + 1,
          homeZ: plan.record.cz + 0.5,
          attackAnim: 0,
          specialCooldown: 0,
        });

        // Polar villages also feature a snow golem defender
        if (style === 'arctic' || style === 'antarctic') {
          const sx = gSpawn.x + 2.2;
          const sz = gSpawn.z;
          const sgy = Math.max(gSpawn.y, this.findSurfaceY(Math.floor(sx), Math.floor(sz)));
          this.addMob({
            id: `vil_${plan.record.id}_g1`,
            type: 'snow_golem',
            x: sx,
            y: sgy > 2 ? sgy : gSpawn.y,
            z: sz,
            vx: 0,
            vy: 0,
            vz: 0,
            yaw: 0,
            hp: 18,
            maxHp: 18,
            hostile: false,
            attackCooldown: 0,
            fuseTimer: 0,
            hitFlash: 0,
            wanderTimer: 2,
            wanderYaw: 0,
            deadTimer: 0,
            villageId: plan.record.id,
            biomeStyle: style,
            homeX: plan.record.cx + 0.5,
            homeY: plan.record.cy + 1,
            homeZ: plan.record.cz + 0.5,
            attackAnim: 0,
            specialCooldown: 0,
          });
        }
      }
    }
  }

  public addVillageNearPlayer(): { ok: boolean; message: string } {
    const site = findEmptyVillageSiteNearPlayer(
      this.body.x,
      this.body.z,
      this.worldData.seedNum,
      this.worldConfig.terrain,
      this.worldData.deltas,
      this.worldData.addedVillages,
    );
    if (!site) {
      const msg = '주변에 빌리지를 세울 빈 땅을 찾지 못했습니다.';
      this.showToast(msg);
      return { ok: false, message: msg };
    }

    const id = `added_vil_${Date.now()}`;
    const plan = buildVillagePlan(
      id,
      site.style,
      site.cx,
      site.cz,
      this.worldData.seedNum,
      this.worldConfig.terrain,
    );
    this.worldData.stampVillageIntoWorld(plan);

    // Rebuild chunks covering this new village so player sees it immediately
    const minCx = worldToChunk(site.cx - 22);
    const maxCx = worldToChunk(site.cx + 22);
    const minCz = worldToChunk(site.cz - 22);
    const maxCz = worldToChunk(site.cz + 22);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        this.worldData.ensureChunk(cx, cz);
        if (this.chunkMeshes.has(VoxelWorldData.chunkKey(cx, cz))) {
          this.buildOrReplaceChunkMesh(cx, cz);
        }
      }
    }

    if (this.mpStatus === 'connected') {
      for (const b of plan.blocks) {
        this.sendWs({ type: 'block:set', x: b.x, y: b.y, z: b.z, blockId: b.blockId });
      }
    }

    this.syncNearbyVillagesEntities();
    const label = VILLAGE_STYLE_LABELS[site.style];
    const msg = `${label}이(가) 주변 빈 땅에 생성되었습니다! (X: ${site.cx}, Z: ${site.cz})`;
    this.showToast(msg);
    return { ok: true, message: msg };
  }

  private findSurfaceY(bx: number, bz: number): number {
    for (let y = WORLD_HEIGHT - 2; y >= 1; y--) {
      if (isSolidBlock(this.worldData.getBlock(bx, y, bz))) {
        return y + 1;
      }
    }
    return -1;
  }

  private buildOrReplaceChunkMesh(cx: number, cz: number) {
    const key = VoxelWorldData.chunkKey(cx, cz);
    const old = this.chunkMeshes.get(key);
    if (old) {
      this.scene.remove(old.group);
      old.opaque?.geometry.dispose();
      old.cutout?.geometry.dispose();
      old.water?.geometry.dispose();
      old.ice?.geometry.dispose();
      old.lava?.geometry.dispose();
      this.chunkMeshes.delete(key);
    }

    const geos = buildChunkGeometries(this.worldData, cx, cz);
    const group = new THREE.Group();
    group.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);

    const rec: ChunkMeshGroup = { key, cx, cz, group };
    if (geos.opaque) {
      const m = new THREE.Mesh(geos.opaque, this.atlas.opaqueMaterial);
      m.castShadow = !this.isSoftwareGl && this.settings.shadows;
      m.receiveShadow = !this.isSoftwareGl && this.settings.shadows;
      rec.opaque = m;
      group.add(m);
    }
    if (geos.cutout) {
      const m = new THREE.Mesh(geos.cutout, this.atlas.cutoutMaterial);
      m.receiveShadow = !this.isSoftwareGl && this.settings.shadows;
      rec.cutout = m;
      group.add(m);
    }
    if (geos.water) {
      const m = new THREE.Mesh(geos.water, this.atlas.waterMaterial);
      m.renderOrder = 2;
      rec.water = m;
      group.add(m);
    }
    if (geos.ice) {
      const m = new THREE.Mesh(geos.ice, this.atlas.iceMaterial);
      m.renderOrder = 1;
      rec.ice = m;
      group.add(m);
    }
    if (geos.lava) {
      const m = new THREE.Mesh(geos.lava, this.atlas.lavaMaterial);
      m.renderOrder = 1;
      rec.lava = m;
      group.add(m);
    }

    this.scene.add(group);
    this.chunkMeshes.set(key, rec);
  }

  private refreshSurroundingChunks() {
    const pcx = worldToChunk(this.body.x);
    const pcz = worldToChunk(this.body.z);
    const r = this.isSoftwareGl ? Math.min(2, this.settings.renderDistance) : this.settings.renderDistance;

    // Remove far chunks
    for (const [key, c] of this.chunkMeshes.entries()) {
      if (Math.abs(c.cx - pcx) > r + 1 || Math.abs(c.cz - pcz) > r + 1) {
        this.scene.remove(c.group);
        c.opaque?.geometry.dispose();
        c.cutout?.geometry.dispose();
        c.water?.geometry.dispose();
        c.ice?.geometry.dispose();
        c.lava?.geometry.dispose();
        this.chunkMeshes.delete(key);
      }
    }

    // Queue missing nearby chunks
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = VoxelWorldData.chunkKey(cx, cz);
        if (!this.chunkMeshes.has(key)) {
          if (!this.chunkBuildQueue.some(([qx, qz]) => qx === cx && qz === cz)) {
            this.chunkBuildQueue.push([cx, cz]);
          }
        }
      }
    }

    // Build at most 1 chunk per tick so frame pacing stays silky smooth
    if (this.chunkBuildQueue.length > 0) {
      this.chunkBuildQueue.sort(
        (a, b) =>
          Math.hypot(a[0] - pcx, a[1] - pcz) - Math.hypot(b[0] - pcx, b[1] - pcz),
      );
      const next = this.chunkBuildQueue.shift();
      if (next) {
        this.worldData.ensureChunk(next[0], next[1]);
        this.buildOrReplaceChunkMesh(next[0], next[1]);
      }
    }
  }

  public setScreenState(state: ScreenState) {
    this.screenState = state;
    this.keys.clear();
    this.mouseLeftHeld = false;
    this.mouseRightHeld = false;
    this.viewModelGroup.visible = state === 'playing';
    if (state !== 'playing') {
      this.exitPointerLock();
    }
    this.emitHud();
  }

  public requestPointerLock() {
    if (this.screenState !== 'playing') return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Fallback drag-look works seamlessly if PointerLock is blocked
    }
  }

  public exitPointerLock() {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  public updateSettings(next: GameSettings) {
    this.settings = { ...next };
    this.audio.setVolume(next.volume);
    this.camera.fov = next.fov;
    this.camera.updateProjectionMatrix();
    const shadowsEnabled = !this.isSoftwareGl && next.shadows;
    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.sunLight.castShadow = shadowsEnabled;
    const fogFar = (this.isSoftwareGl ? 2.6 : next.renderDistance) * CHUNK_SIZE + 14;
    (this.scene.fog as THREE.Fog).near = fogFar * 0.45;
    (this.scene.fog as THREE.Fog).far = fogFar;
  }

  public setSelectedSlot(slot: number) {
    this.selectedSlot = Math.max(0, Math.min(HOTBAR_SIZE - 1, slot));
    this.miningProgress = 0;
    this.updateViewModelItem();
    this.emitHud();
  }

  public setInventoryAndArmor(inv: (InventorySlot | null)[], armor: EquippedArmor) {
    this.inventory = inv.map((s) => (s ? { ...s } : null));
    this.armor = { ...armor };
    this.updateViewModelItem();
    this.callbacks.onInventoryChange(this.inventory, this.armor);
  }

  public setGameMode(mode: GameMode) {
    this.worldConfig.mode = mode;
    if (mode === 'creative') {
      this.hp = this.maxHp;
      this.hunger = this.maxHunger;
    } else {
      this.body.flying = false;
    }
    this.showToast(mode === 'creative' ? '크리에이티브 모드' : '서바이벌 모드');
    if (this.mpStatus === 'connected' && this.isHost) {
      this.sendWs({ type: 'mode:set', mode });
    }
    this.callbacks.onWorldConfigChanged({ ...this.worldConfig });
    this.emitHud();
  }

  public respawnPlayer() {
    this.body.x = this.spawnPoint.x;
    this.body.y = this.spawnPoint.y;
    this.body.z = this.spawnPoint.z;
    this.body.vx = 0;
    this.body.vy = 0;
    this.body.vz = 0;
    this.body.flying = false;
    this.hp = this.maxHp;
    this.hunger = this.maxHunger;
    this.damageFlash = 0;
    this.showToast('리스폰되었습니다.');
    this.emitHud();
  }

  public eatSelectedFood(): boolean {
    const slot = this.inventory[this.selectedSlot];
    if (!slot) return false;
    const def = getItemDef(slot.itemId);
    if (!def?.nutrition) return false;
    return this.eatItemFromSlot(this.selectedSlot);
  }

  public eatItemFromSlot(slotIndex: number): boolean {
    const slot = this.inventory[slotIndex];
    if (!slot) return false;
    const def = getItemDef(slot.itemId);
    if (!def?.nutrition) return false;
    if (this.worldConfig.mode === 'survival' && this.hunger >= this.maxHunger && this.hp >= this.maxHp) {
      return false;
    }
    this.hunger = Math.min(this.maxHunger, this.hunger + def.nutrition);
    if (def.heal) {
      this.hp = Math.min(this.maxHp, this.hp + def.heal);
    }
    this.inventory = consumeSelectedSlot(this.inventory, slotIndex, this.worldConfig.mode, 1);
    this.audio.playEat();
    this.spawnBurst(this.body.x, this.body.y + 1.2, this.body.z, def.color, 6);
    this.showToast(`${def.name} 섭취 (+${def.nutrition} 배고픔)`);
    this.callbacks.onInventoryChange(this.inventory, this.armor);
    this.updateViewModelItem();
    this.emitHud();
    return true;
  }

  public dropSlotItem(slotIndex: number) {
    const slot = this.inventory[slotIndex];
    if (!slot) return;
    const dirX = -Math.sin(this.yaw);
    const dirZ = -Math.cos(this.yaw);
    const drop: DropState = {
      id: `d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      itemId: slot.itemId,
      count: 1,
      x: this.body.x + dirX * 0.9,
      y: this.body.y + 1.35,
      z: this.body.z + dirZ * 0.9,
      vx: dirX * 4.2,
      vy: 2.2,
      vz: dirZ * 4.2,
      age: 0,
    };
    this.inventory = consumeSelectedSlot(this.inventory, slotIndex, this.worldConfig.mode, 1);
    this.addDrop(drop);
    if (this.mpStatus === 'connected') {
      this.sendWs({ type: 'drop:spawn', drop });
    }
    this.callbacks.onInventoryChange(this.inventory, this.armor);
    this.updateViewModelItem();
    this.showToast('아이템을 버렸습니다.');
  }

  public sleepInBed() {
    if (!isNightTime(this.timeOfDay)) {
      this.showToast('침대는 밤에만 사용할 수 있습니다.');
      return;
    }
    if (this.mpStatus === 'connected') {
      this.sendWs({ type: 'world:sleep' });
    } else {
      this.timeOfDay = 0.06;
      this.dayCount += 1;
      this.showToast(`좋은 아침입니다! (${this.dayCount}일차)`);
    }
    this.spawnPoint = { x: this.body.x, y: this.body.y + 0.1, z: this.body.z };
    this.hp = Math.min(this.maxHp, this.hp + 4);
    this.audio.playSleepChime();
    this.emitHud();
  }

  public exportSavedWorld(): SavedWorld {
    return {
      config: { ...this.worldConfig, updatedAt: Date.now() },
      player: {
        x: this.body.x,
        y: this.body.y,
        z: this.body.z,
        yaw: this.yaw,
        pitch: this.pitch,
        hp: this.hp,
        hunger: this.hunger,
        flying: this.body.flying,
        spawnX: this.spawnPoint.x,
        spawnY: this.spawnPoint.y,
        spawnZ: this.spawnPoint.z,
        selectedSlot: this.selectedSlot,
        inventory: this.inventory.map((s) => (s ? { ...s } : null)),
        armor: { ...this.armor },
      },
      timeOfDay: this.timeOfDay,
      dayCount: this.dayCount,
      blockDeltas: this.worldData.exportDeltas(),
      addedVillages: [...this.worldData.addedVillages],
    };
  }

  public showToast(text: string) {
    this.toast = text;
    this.toastTimer = 2.6;
    this.emitHud();
  }

  private getCachedItemTexture(itemId: ItemId): THREE.Texture {
    const existing = this.viewIconTexCache.get(itemId);
    if (existing) return existing;
    const loader = new THREE.TextureLoader();
    const tex = loader.load(getItemIconUrl(itemId));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    this.viewIconTexCache.set(itemId, tex);
    return tex;
  }

  private updateViewModelItem() {
    const slot = this.inventory[this.selectedSlot];
    if (!slot) {
      this.viewHandMesh.visible = true;
      this.viewItemMesh.visible = false;
      this.viewItemSprite.visible = false;
      return;
    }
    const def = getItemDef(slot.itemId);
    if (!def) {
      this.viewHandMesh.visible = true;
      this.viewItemMesh.visible = false;
      this.viewItemSprite.visible = false;
      return;
    }
    this.viewHandMesh.visible = false;
    const tex = this.getCachedItemTexture(slot.itemId);
    if (def.placeableBlock != null && !def.crossMesh) {
      this.viewItemSprite.visible = false;
      this.viewItemMesh.visible = true;
      const mat = this.viewItemMesh.material as THREE.MeshLambertMaterial;
      mat.map = tex;
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
      this.viewItemMesh.scale.set(1, 1, 1);
      this.viewItemMesh.rotation.set(0.2, 0.6, 0);
    } else {
      this.viewItemMesh.visible = false;
      this.viewItemSprite.visible = true;
      const mat = this.viewItemSprite.material as THREE.MeshBasicMaterial;
      mat.map = tex;
      mat.needsUpdate = true;
    }
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: string, count = 8) {
    _color.set(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.5;
      p.y = y + (Math.random() - 0.5) * 0.5;
      p.z = z + (Math.random() - 0.5) * 0.5;
      p.vx = (Math.random() - 0.5) * 4.5;
      p.vy = 1.5 + Math.random() * 3.8;
      p.vz = (Math.random() - 0.5) * 4.5;
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.35;
      p.scale = 0.65 + Math.random() * 0.7;
      this.particleMesh.setColorAt(this.particleCursor, _color);
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private setBlockAndRebuild(bx: number, by: number, bz: number, blockId: BlockId, fromNet = false) {
    if (!this.worldData.setBlock(bx, by, bz, blockId)) return;
    const cx = worldToChunk(bx);
    const cz = worldToChunk(bz);
    this.buildOrReplaceChunkMesh(cx, cz);

    const lx = bx - cx * CHUNK_SIZE;
    const lz = bz - cz * CHUNK_SIZE;
    if (lx === 0) this.buildOrReplaceChunkMesh(cx - 1, cz);
    if (lx === CHUNK_SIZE - 1) this.buildOrReplaceChunkMesh(cx + 1, cz);
    if (lz === 0) this.buildOrReplaceChunkMesh(cx, cz - 1);
    if (lz === CHUNK_SIZE - 1) this.buildOrReplaceChunkMesh(cx, cz + 1);

    if (!fromNet && this.mpStatus === 'connected') {
      this.sendWs({ type: 'block:set', x: bx, y: by, z: bz, blockId });
    }
  }

  private addDrop(drop: DropState) {
    if (this.dropMeshes.has(drop.id)) return;
    this.drops.push({ ...drop });
    const mesh = createDropMesh(drop.itemId);
    mesh.position.set(drop.x, drop.y, drop.z);
    this.scene.add(mesh);
    this.dropMeshes.set(drop.id, mesh);
  }

  private removeDrop(dropId: string) {
    const idx = this.drops.findIndex((d) => d.id === dropId);
    if (idx >= 0) this.drops.splice(idx, 1);
    const mesh = this.dropMeshes.get(dropId);
    if (mesh) {
      this.scene.remove(mesh);
      this.dropMeshes.delete(dropId);
    }
  }

  private addMob(mob: MobState) {
    if (this.mobEntities.has(mob.id)) return;
    this.mobs.push(mob);
    const model = createMobModel(mob.type, {
      biomeStyle: mob.biomeStyle,
      profession: mob.profession,
    });
    model.group.position.set(mob.x, mob.y, mob.z);
    this.scene.add(model.group);
    this.mobEntities.set(mob.id, model);
  }

  private removeMob(mobId: string) {
    const idx = this.mobs.findIndex((m) => m.id === mobId);
    if (idx >= 0) this.mobs.splice(idx, 1);
    const ent = this.mobEntities.get(mobId);
    if (ent) {
      this.scene.remove(ent.group);
      this.mobEntities.delete(mobId);
    }
  }

  private triggerExplosion(x: number, y: number, z: number, radius = 2.6) {
    this.audio.playExplosion();
    this.spawnBurst(x, y + 0.5, z, '#ff9d2e', 24);
    this.spawnBurst(x, y + 0.5, z, '#6b6d70', 16);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.65);

    const bx0 = Math.floor(x);
    const by0 = Math.floor(y);
    const bz0 = Math.floor(z);
    const r = Math.ceil(radius);
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.hypot(dx, dy, dz) <= radius) {
            const id = this.worldData.getBlock(bx0 + dx, by0 + dy, bz0 + dz);
            if (id !== BlockId.Air && id !== BlockId.Bedrock && id !== BlockId.Obsidian && id !== BlockId.Water) {
              this.setBlockAndRebuild(bx0 + dx, by0 + dy, bz0 + dz, BlockId.Air);
            }
          }
        }
      }
    }

    const distToPlayer = Math.hypot(this.body.x - x, this.body.y - y, this.body.z - z);
    if (distToPlayer < 5.5 && this.worldConfig.mode === 'survival') {
      const dmg = Math.max(2, (5.5 - distToPlayer) * 2.2);
      this.damagePlayer(dmg);
    }
  }

  private damagePlayer(rawAmount: number) {
    if (this.worldConfig.mode === 'creative' || this.screenState !== 'playing') return;
    const def = calculateArmorDefense(this.armor);
    const dmg = applyArmorDamageReduction(rawAmount, def);
    this.hp = Math.max(0, this.hp - dmg);
    this.damageFlash = 1;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
    this.audio.playHurt();
    if (this.hp <= 0) {
      this.exitPointerLock();
      this.callbacks.onPlayerDied();
    }
    this.emitHud();
  }

  private tryHitMob(): boolean {
    const dir = _vec3.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const ox = this.camera.position.x;
    const oy = this.camera.position.y;
    const oz = this.camera.position.z;

    let best: MobState | null = null;
    let bestDist = 4.2;
    for (const mob of this.mobs) {
      if (mob.deadTimer > 0) continue;
      const mx = mob.x - ox;
      const my = mob.y + 0.9 - oy;
      const mz = mob.z - oz;
      const proj = mx * dir.x + my * dir.y + mz * dir.z;
      if (proj < 0.2 || proj > bestDist) continue;
      const perpSq = mx * mx + my * my + mz * mz - proj * proj;
      if (perpSq < 0.72 * 0.72) {
        best = mob;
        bestDist = proj;
      }
    }
    if (!best) return false;

    const held = this.inventory[this.selectedSlot]?.itemId ?? null;
    const dmg = getAttackDamage(held);
    const kx = dir.x * 5.2;
    const kz = dir.z * 5.2;
    this.applyMobDamage(best, dmg, kx, kz, true);
    return true;
  }

  private applyMobDamage(mob: MobState, damage: number, knockX: number, knockZ: number, localHit: boolean) {
    mob.hp -= damage;
    mob.hitFlash = 0.22;
    mob.vx = knockX;
    mob.vz = knockZ;
    mob.vy = Math.max(mob.vy, 3.8);
    if (localHit && mob.type.endsWith('_golem')) {
      mob.provokedByPlayer = true;
    }
    this.audio.playHit();
    this.spawnBurst(mob.x, mob.y + 1.0, mob.z, '#e04f4f', 7);

    if (mob.hp <= 0 && mob.deadTimer === 0) {
      mob.deadTimer = 0.45;
      if (localHit) {
        this.spawnMobDrops(mob);
      }
    }

    if (localHit && this.mpStatus === 'connected') {
      this.sendWs({ type: 'mob:damage', mobId: mob.id, damage, knockX, knockZ });
    }
  }

  private spawnMobDrops(mob: MobState) {
    const dropTable: Record<MobType, ItemId[]> = {
      zombie: [ItemConst.RottenFlesh],
      skeleton: [ItemConst.Bone, ItemConst.Arrow],
      creeper: [ItemConst.Gunpowder],
      pig: [ItemConst.RawPorkchop],
      sheep: [BlockId.WoolWhite],
      polar_bear: [ItemConst.Fish],
      penguin: [ItemConst.Fish],
      snow_golem: [ItemConst.Snowball],
      iron_golem: [ItemConst.IronIngot],
      desert_golem: [ItemConst.IronIngot],
      ice_golem: [ItemConst.IronIngot],
      mountain_golem: [ItemConst.IronIngot],
      villager: [],
    };
    const items = dropTable[mob.type] ?? [];
    for (const itemId of items) {
      const drop: DropState = {
        id: `d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemId,
        count: mob.type === 'pig' ? 2 : 1,
        x: mob.x,
        y: mob.y + 0.6,
        z: mob.z,
        vx: (Math.random() - 0.5) * 2.4,
        vy: 3.1,
        vz: (Math.random() - 0.5) * 2.4,
        age: 0,
      };
      this.addDrop(drop);
      if (this.mpStatus === 'connected') this.sendWs({ type: 'drop:spawn', drop });
    }
  }

  private findTargetedVillager(): MobState | null {
    const dir = _vec3.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const ox = this.camera.position.x;
    const oy = this.camera.position.y;
    const oz = this.camera.position.z;

    let best: MobState | null = null;
    let bestDist = 5.0;
    for (const mob of this.mobs) {
      if (mob.type !== 'villager' || mob.deadTimer > 0) continue;
      const mx = mob.x - ox;
      const my = mob.y + 1.0 - oy;
      const mz = mob.z - oz;
      const proj = mx * dir.x + my * dir.y + mz * dir.z;
      if (proj < 0.2 || proj > bestDist) continue;
      const perpSq = mx * mx + my * my + mz * mz - proj * proj;
      if (perpSq < 0.78 * 0.78) {
        best = mob;
        bestDist = proj;
      }
    }
    return best;
  }

  private handleRightClickAction() {
    if (this.targetVillager) {
      this.callbacks.onOpenVillagerTrade(
        this.targetVillager.id,
        this.targetVillager.profession ?? 'merchant',
        this.targetVillager.biomeStyle ?? 'plains',
      );
      return;
    }

    const slot = this.inventory[this.selectedSlot];

    if (this.breakHit) {
      if (this.breakHit.blockId === BlockId.CraftingTable) {
        this.callbacks.onOpenCraftingTable();
        return;
      }
      if (this.breakHit.blockId === BlockId.Bed) {
        this.sleepInBed();
        return;
      }
      if (this.breakHit.blockId === BlockId.Chest) {
        this.callbacks.onOpenInventory();
        return;
      }
      if (this.breakHit.blockId === BlockId.TNT) {
        this.setBlockAndRebuild(this.breakHit.x, this.breakHit.y, this.breakHit.z, BlockId.Air);
        this.triggerExplosion(this.breakHit.x + 0.5, this.breakHit.y + 0.5, this.breakHit.z + 0.5, 3.0);
        return;
      }
    }

    if (!slot) return;
    const def = getItemDef(slot.itemId);
    if (!def) return;

    // Food consumption on right click
    if (def.nutrition) {
      this.eatSelectedFood();
      return;
    }

    // Place block (uses extended placeHit reach independently of breakHit)
    if (def.placeableBlock != null && this.placeHit) {
      const target = computePlacementTarget(this.placeHit);
      if (!target) return;
      const { x: tx, y: ty, z: tz } = target;
      if (ty < 0 || ty >= WORLD_HEIGHT) return;
      if (def.solid && blockOverlapsPlayer(tx, ty, tz, this.body.x, this.body.y, this.body.z)) {
        return;
      }
      this.setBlockAndRebuild(tx, ty, tz, def.placeableBlock);
      this.inventory = consumeSelectedSlot(this.inventory, this.selectedSlot, this.worldConfig.mode, 1);
      this.audio.playPlace();
      this.attackSwing = 1;
      this.callbacks.onInventoryChange(this.inventory, this.armor);
      this.updateViewModelItem();
      if (this.mpStatus === 'connected') this.sendWs({ type: 'player:swing' });
    }
  }

  private breakTargetBlock(hit: VoxelHit) {
    const id = hit.blockId;
    if (this.worldConfig.mode === 'survival' && id === BlockId.Bedrock) {
      this.showToast('기반암은 파괴할 수 없습니다.');
      return;
    }
    const def = getItemDef(id);
    this.setBlockAndRebuild(hit.x, hit.y, hit.z, BlockId.Air);
    this.audio.playBreak();
    this.spawnBurst(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, def?.color ?? '#8c8c8c', 12);
    this.attackSwing = 1;

    if (this.worldConfig.mode === 'survival') {
      const dropItem = def?.dropItem ?? id;
      const drop: DropState = {
        id: `d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemId: dropItem,
        count: def?.dropCount ?? 1,
        x: hit.x + 0.5,
        y: hit.y + 0.45,
        z: hit.z + 0.5,
        vx: (Math.random() - 0.5) * 1.8,
        vy: 2.8,
        vz: (Math.random() - 0.5) * 1.8,
        age: 0,
      };
      this.addDrop(drop);
      if (this.mpStatus === 'connected') {
        this.sendWs({ type: 'drop:spawn', drop });
      }
      // Small chance of apple from oak leaves
      if (id === BlockId.OakLeaves && Math.random() < 0.14) {
        this.addDrop({
          ...drop,
          id: `d_a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          itemId: ItemConst.Apple,
          count: 1,
        });
      }
    }
  }

  private updateSkyAndLighting(dt: number) {
    if (this.screenState !== 'title') {
      this.timeOfDay = (this.timeOfDay + dt / DAY_DURATION_SECONDS) % 1;
      if (this.timeOfDay < dt / DAY_DURATION_SECONDS) {
        this.dayCount += 1;
      }
    }

    const angle = this.timeOfDay * Math.PI * 2;
    const sunElev = Math.sin(angle); // >0 day, <0 night
    const sunX = Math.cos(angle) * 85;
    const sunY = sunElev * 85;

    this.sunMesh.position.set(this.body.x + sunX, sunY, this.body.z - 28);
    this.sunMesh.lookAt(this.camera.position);
    this.moonMesh.position.set(this.body.x - sunX, -sunY, this.body.z - 28);
    this.moonMesh.lookAt(this.camera.position);

    // Smooth sky color transitions
    if (sunElev > 0.25) {
      _tmpSky.copy(_skyDay);
    } else if (sunElev > -0.1) {
      const t = (sunElev + 0.1) / 0.35;
      _tmpSky.copy(_skyDawn).lerp(_skyDay, Math.max(0, t));
    } else {
      const t = Math.min(1, (-sunElev - 0.1) / 0.3);
      _tmpSky.copy(_skyDawn).lerp(_skyNight, t);
    }

    if (this.currentSnowing) {
      _tmpSky.lerp(_skyPolarMist, 0.38);
    }

    (this.scene.background as THREE.Color).copy(_tmpSky);
    (this.scene.fog as THREE.Fog).color.copy(_tmpSky);

    const daylight = Math.max(0, Math.min(1, (sunElev + 0.15) / 0.55));
    this.sunLight.intensity = 0.2 + daylight * 0.78;
    this.sunLight.color.setHex(sunElev < 0.15 && sunElev > -0.15 ? 0xffb782 : 0xfff3d4);
    this.sunLight.position.set(
      this.body.x + Math.cos(angle) * 38,
      Math.max(12, Math.abs(sunElev) * 48 + 10),
      this.body.z + 22,
    );
    this.sunLight.target.position.set(this.body.x, this.body.y, this.body.z);
    this.hemiLight.intensity = 0.28 + daylight * 0.44;
    (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, (1 - daylight) * 0.88);
    this.stars.position.set(this.body.x, 0, this.body.z);

    // Drift voxel clouds
    this.cloudsGroup.position.x = ((this.cloudsGroup.position.x + dt * 1.2 + 70) % 140) - 70;
    this.cloudsGroup.position.z = this.body.z;
  }

  private updateSnowWeather(dt: number) {
    this.currentBiome = getBiome(
      Math.floor(this.body.x),
      Math.floor(this.body.z),
      this.worldData.seedNum,
      this.worldConfig.terrain,
    );
    const snowing =
      this.worldConfig.terrain !== 'flat' &&
      (this.currentBiome === 'arctic' ||
        this.currentBiome === 'antarctic' ||
        (this.currentBiome === 'mountains' && this.body.y >= 30));
    this.currentSnowing = snowing;
    this.snowSystem.visible = snowing;
    if (!snowing) return;

    const px = this.body.x;
    const py = this.body.y + 4;
    const pz = this.body.z;
    const halfSpan = 17;
    const halfY = 10;

    for (let i = 0; i < SNOW_PARTICLE_COUNT; i++) {
      const ix = i * 3;
      let sx = this.snowPositions[ix] - dt * 2.2;
      let sy = this.snowPositions[ix + 1] - dt * 5.6;
      let sz = this.snowPositions[ix + 2] - dt * 1.2;

      if (sy < py - halfY) sy += halfY * 2;
      else if (sy > py + halfY) sy -= halfY * 2;

      if (sx < px - halfSpan) sx += halfSpan * 2;
      else if (sx > px + halfSpan) sx -= halfSpan * 2;

      if (sz < pz - halfSpan) sz += halfSpan * 2;
      else if (sz > pz + halfSpan) sz -= halfSpan * 2;

      this.snowPositions[ix] = sx;
      this.snowPositions[ix + 1] = sy;
      this.snowPositions[ix + 2] = sz;
    }
    this.snowSystem.geometry.attributes.position.needsUpdate = true;
  }

  private updateMobs(dt: number) {
    if (this.screenState !== 'playing') return;
    const night = isNightTime(this.timeOfDay);
    const isMpGuest = this.mpStatus === 'connected' && !this.isHost;

    // Periodically spawn entities for newly approached villages
    if (!isMpGuest) {
      this.villageScanTimer += dt;
      if (this.villageScanTimer >= 1.5) {
        this.villageScanTimer = 0;
        this.syncNearbyVillagesEntities();
      }
    }

    // Ambient & hostile spawn logic (host or singleplayer)
    if (!isMpGuest) {
      this.mobSpawnTimer -= dt;
      const ambientCount = this.mobs.filter(
        (m) => !m.hostile && m.type !== 'villager' && !m.type.endsWith('_golem'),
      ).length;
      if (this.mobSpawnTimer <= 0 && this.mobs.length < 32) {
        this.mobSpawnTimer = night ? 4.5 : 8.5;
        const ang = Math.random() * Math.PI * 2;
        const dist = 12 + Math.random() * 14;
        const sx = Math.floor(this.body.x + Math.cos(ang) * dist) + 0.5;
        const sz = Math.floor(this.body.z + Math.sin(ang) * dist) + 0.5;
        const sy = this.findSurfaceY(Math.floor(sx), Math.floor(sz));
        if (sy > 2 && sy < WORLD_HEIGHT - 4) {
          const canHostile =
            night &&
            this.worldConfig.mode === 'survival' &&
            this.worldConfig.difficulty !== 'peaceful';
          const hostileCount = this.mobs.filter((m) => m.hostile).length;
          if (canHostile && hostileCount < 9) {
            const pick = Math.random();
            const type: MobType = pick < 0.45 ? 'zombie' : pick < 0.78 ? 'skeleton' : 'creeper';
            this.addMob({
              id: `mob_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              type,
              x: sx,
              y: sy,
              z: sz,
              vx: 0,
              vy: 0,
              vz: 0,
              yaw: 0,
              hp: type === 'creeper' ? 14 : 18,
              maxHp: type === 'creeper' ? 14 : 18,
              hostile: true,
              attackCooldown: 0,
              fuseTimer: 0,
              hitFlash: 0,
              wanderTimer: 1,
              wanderYaw: Math.random() * Math.PI * 2,
              deadTimer: 0,
            });
          } else if (!night && ambientCount < 7) {
            const spawnBiome = getBiome(
              Math.floor(sx),
              Math.floor(sz),
              this.worldData.seedNum,
              this.worldConfig.terrain,
            );
            let type: MobType | null = null;
            if (spawnBiome === 'arctic') type = 'polar_bear';
            else if (spawnBiome === 'antarctic') type = 'penguin';
            else if (spawnBiome !== 'desert') type = Math.random() < 0.5 ? 'sheep' : 'pig';

            if (type) {
              const hp = type === 'polar_bear' ? 24 : 10;
              this.addMob({
                id: `mob_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                type,
                x: sx,
                y: sy,
                z: sz,
                vx: 0,
                vy: 0,
                vz: 0,
                yaw: 0,
                hp,
                maxHp: hp,
                hostile: false,
                attackCooldown: 0,
                fuseTimer: 0,
                hitFlash: 0,
                wanderTimer: 2,
                wanderYaw: Math.random() * Math.PI * 2,
                deadTimer: 0,
              });
            }
          }
        }
      }
    }

    const diffMult =
      this.worldConfig.difficulty === 'easy'
        ? 0.7
        : this.worldConfig.difficulty === 'hard'
          ? 1.45
          : 1.0;

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const mob = this.mobs[i];
      const ent = this.mobEntities.get(mob.id);
      if (!ent) continue;

      if (mob.deadTimer > 0) {
        mob.deadTimer -= dt;
        ent.group.rotation.z = THREE.MathUtils.lerp(ent.group.rotation.z, Math.PI * 0.48, dt * 8);
        if (mob.deadTimer <= 0) {
          this.removeMob(mob.id);
        }
        continue;
      }

      if (mob.hitFlash > 0) {
        mob.hitFlash = Math.max(0, mob.hitFlash - dt);
      }
      if (mob.attackAnim && mob.attackAnim > 0) {
        mob.attackAnim = Math.max(0, mob.attackAnim - dt);
      }
      if (mob.slowTimer && mob.slowTimer > 0) {
        mob.slowTimer = Math.max(0, mob.slowTimer - dt);
      }

      const dx = this.body.x - mob.x;
      const dz = this.body.z - mob.z;
      const dist = Math.hypot(dx, dz);
      const isGolem = mob.type.endsWith('_golem');
      const isVillageUnit = mob.type === 'villager' || isGolem;

      if (!isMpGuest) {
        mob.attackCooldown = Math.max(0, mob.attackCooldown - dt);
        if (mob.specialCooldown && mob.specialCooldown > 0) {
          mob.specialCooldown = Math.max(0, mob.specialCooldown - dt);
        }

        const slowMult = mob.slowTimer && mob.slowTimer > 0 ? 0.45 : 1.0;

        if (mob.type === 'villager') {
          // Day/night villager schedule: work at plaza/stall/farm by day, head indoors at night
          const goalX = night ? (mob.homeX ?? mob.x) : (mob.workX ?? mob.homeX ?? mob.x);
          const goalZ = night ? (mob.homeZ ?? mob.z) : (mob.workZ ?? mob.homeZ ?? mob.z);
          const gx = goalX - mob.x;
          const gz = goalZ - mob.z;
          const gDist = Math.hypot(gx, gz);
          if (gDist > (night ? 1.8 : 4.2)) {
            mob.yaw = Math.atan2(-gx, -gz);
            mob.vx = THREE.MathUtils.lerp(mob.vx, (gx / gDist) * 1.45, dt * 3);
            mob.vz = THREE.MathUtils.lerp(mob.vz, (gz / gDist) * 1.45, dt * 3);
          } else if (dist < 4.5 && !night) {
            mob.yaw = Math.atan2(-dx, -dz);
            mob.vx = THREE.MathUtils.lerp(mob.vx, 0, dt * 4);
            mob.vz = THREE.MathUtils.lerp(mob.vz, 0, dt * 4);
          } else {
            mob.wanderTimer -= dt;
            if (mob.wanderTimer <= 0) {
              mob.wanderTimer = 2.4 + Math.random() * 2.5;
              mob.wanderYaw = Math.random() * Math.PI * 2;
            }
            mob.yaw = mob.wanderYaw;
            mob.vx = THREE.MathUtils.lerp(mob.vx, -Math.sin(mob.wanderYaw) * 0.55, dt * 2.5);
            mob.vz = THREE.MathUtils.lerp(mob.vz, -Math.cos(mob.wanderYaw) * 0.55, dt * 2.5);
          }
        } else if (isGolem) {
          // Golem village defense: engage nearest hostile mob first
          let nearestHostile: MobState | null = null;
          let nearestDist = 18;
          for (const other of this.mobs) {
            if (!other.hostile || other.deadTimer > 0) continue;
            const d = Math.hypot(other.x - mob.x, other.z - mob.z);
            if (d < nearestDist) {
              nearestDist = d;
              nearestHostile = other;
            }
          }

          if (nearestHostile) {
            const tx = nearestHostile.x - mob.x;
            const tz = nearestHostile.z - mob.z;
            mob.yaw = Math.atan2(-tx, -tz);

            if (mob.type === 'snow_golem') {
              const ideal = 6.5;
              const moveDir = nearestDist > ideal + 1 ? 1 : nearestDist < ideal - 1.5 ? -0.6 : 0;
              mob.vx = THREE.MathUtils.lerp(mob.vx, (tx / Math.max(0.1, nearestDist)) * 1.9 * moveDir, dt * 4);
              mob.vz = THREE.MathUtils.lerp(mob.vz, (tz / Math.max(0.1, nearestDist)) * 1.9 * moveDir, dt * 4);
              if (nearestDist < 15 && mob.attackCooldown <= 0) {
                mob.attackCooldown = 1.45;
                mob.attackAnim = 0.35;
                this.spawnSnowballAtMob(mob, nearestHostile);
              }
            } else {
              mob.vx = THREE.MathUtils.lerp(mob.vx, (tx / Math.max(0.1, nearestDist)) * 2.55, dt * 4);
              mob.vz = THREE.MathUtils.lerp(mob.vz, (tz / Math.max(0.1, nearestDist)) * 2.55, dt * 4);
              if (nearestDist < 2.2 && mob.attackCooldown <= 0) {
                mob.attackCooldown = 1.15;
                mob.attackAnim = 0.45;
                const dmg = mob.type === 'mountain_golem' ? 9 : 7;
                this.applyMobDamage(
                  nearestHostile,
                  dmg,
                  (tx / Math.max(0.1, nearestDist)) * 5.6,
                  (tz / Math.max(0.1, nearestDist)) * 5.6,
                  true,
                );
              }

              // Biome-specific special golem ability
              if ((mob.specialCooldown ?? 0) <= 0 && nearestDist < 4.5) {
                if (mob.type === 'desert_golem') {
                  mob.specialCooldown = 5.5;
                  mob.attackAnim = 0.45;
                  this.spawnBurst(mob.x, mob.y + 1.0, mob.z, '#e8c772', 18);
                  for (const h of this.mobs) {
                    if (!h.hostile || h.deadTimer > 0) continue;
                    const hx = h.x - mob.x;
                    const hz = h.z - mob.z;
                    const hd = Math.hypot(hx, hz);
                    if (hd < 4.5) {
                      this.applyMobDamage(h, 5, (hx / Math.max(0.1, hd)) * 6.5, (hz / Math.max(0.1, hd)) * 6.5, true);
                    }
                  }
                } else if (mob.type === 'ice_golem') {
                  mob.specialCooldown = 5.5;
                  mob.attackAnim = 0.45;
                  this.spawnBurst(mob.x, mob.y + 1.0, mob.z, '#8cd6ff', 18);
                  for (const h of this.mobs) {
                    if (!h.hostile || h.deadTimer > 0) continue;
                    const hx = h.x - mob.x;
                    const hz = h.z - mob.z;
                    const hd = Math.hypot(hx, hz);
                    if (hd < 4.5) {
                      h.slowTimer = 3.5;
                      this.applyMobDamage(h, 4, (hx / Math.max(0.1, hd)) * 4.2, (hz / Math.max(0.1, hd)) * 4.2, true);
                    }
                  }
                } else if (mob.type === 'mountain_golem') {
                  mob.specialCooldown = 6.0;
                  mob.attackAnim = 0.45;
                  this.spawnBurst(mob.x, mob.y + 0.5, mob.z, '#707880', 14);
                  this.spawnBurst(mob.x, mob.y + 1.1, mob.z, '#26d468', 8);
                  for (const h of this.mobs) {
                    if (!h.hostile || h.deadTimer > 0) continue;
                    const hx = h.x - mob.x;
                    const hz = h.z - mob.z;
                    const hd = Math.hypot(hx, hz);
                    if (hd < 4.5) {
                      this.applyMobDamage(h, 6, (hx / Math.max(0.1, hd)) * 7.5, (hz / Math.max(0.1, hd)) * 7.5, true);
                    }
                  }
                }
              }
            }
          } else if (mob.provokedByPlayer && this.worldConfig.mode === 'survival' && dist < 16) {
            mob.yaw = Math.atan2(-dx, -dz);
            mob.vx = THREE.MathUtils.lerp(mob.vx, (dx / Math.max(0.1, dist)) * 2.3, dt * 4);
            mob.vz = THREE.MathUtils.lerp(mob.vz, (dz / Math.max(0.1, dist)) * 2.3, dt * 4);
            if (dist < 2.2 && mob.attackCooldown <= 0) {
              mob.attackCooldown = 1.4;
              mob.attackAnim = 0.45;
              this.damagePlayer(4.5 * diffMult);
            }
          } else {
            // Patrol village grounds
            const homeX = mob.homeX ?? mob.x;
            const homeZ = mob.homeZ ?? mob.z;
            const hx = homeX - mob.x;
            const hz = homeZ - mob.z;
            const hDist = Math.hypot(hx, hz);
            if (hDist > 14) {
              mob.yaw = Math.atan2(-hx, -hz);
              mob.vx = THREE.MathUtils.lerp(mob.vx, (hx / hDist) * 1.4, dt * 3);
              mob.vz = THREE.MathUtils.lerp(mob.vz, (hz / hDist) * 1.4, dt * 3);
            } else {
              mob.wanderTimer -= dt;
              if (mob.wanderTimer <= 0) {
                mob.wanderTimer = 2.5 + Math.random() * 3;
                mob.wanderYaw = Math.random() * Math.PI * 2;
              }
              mob.yaw = mob.wanderYaw;
              mob.vx = THREE.MathUtils.lerp(mob.vx, -Math.sin(mob.wanderYaw) * 0.9, dt * 2.5);
              mob.vz = THREE.MathUtils.lerp(mob.vz, -Math.cos(mob.wanderYaw) * 0.9, dt * 2.5);
            }
          }
        } else if (
          mob.hostile &&
          this.worldConfig.mode === 'survival' &&
          this.worldConfig.difficulty !== 'peaceful' &&
          dist < 18
        ) {
          const targetYaw = Math.atan2(-dx, -dz);
          mob.yaw = targetYaw;

          if (mob.type === 'zombie') {
            // Chaser policy
            const spd = 2.45 * slowMult;
            mob.vx = THREE.MathUtils.lerp(mob.vx, (dx / Math.max(0.1, dist)) * spd, dt * 4);
            mob.vz = THREE.MathUtils.lerp(mob.vz, (dz / Math.max(0.1, dist)) * spd, dt * 4);
            if (dist < 1.55 && Math.abs(this.body.y - mob.y) < 1.8 && mob.attackCooldown <= 0) {
              mob.attackCooldown = 1.1;
              this.damagePlayer(2.5 * diffMult);
            }
          } else if (mob.type === 'skeleton') {
            // Ranged kiter policy
            const ideal = 8.5;
            const moveDir = dist > ideal + 1.5 ? 1 : dist < ideal - 1.5 ? -0.7 : 0;
            mob.vx = THREE.MathUtils.lerp(
              mob.vx,
              (dx / Math.max(0.1, dist)) * 2.1 * slowMult * moveDir,
              dt * 4,
            );
            mob.vz = THREE.MathUtils.lerp(
              mob.vz,
              (dz / Math.max(0.1, dist)) * 2.1 * slowMult * moveDir,
              dt * 4,
            );
            if (dist < 15 && mob.attackCooldown <= 0) {
              mob.attackCooldown = 2.5;
              this.spawnSkeletonArrow(mob);
            }
          } else if (mob.type === 'creeper') {
            // Swell & explode telegraph policy
            if (dist < 3.2) {
              if (mob.fuseTimer === 0) this.audio.playHiss();
              mob.fuseTimer += dt;
              mob.vx *= 0.6;
              mob.vz *= 0.6;
              if (mob.fuseTimer >= 1.35) {
                this.triggerExplosion(mob.x, mob.y + 0.5, mob.z, 2.8);
                this.removeMob(mob.id);
                continue;
              }
            } else {
              mob.fuseTimer = Math.max(0, mob.fuseTimer - dt * 1.4);
              mob.vx = THREE.MathUtils.lerp(mob.vx, (dx / Math.max(0.1, dist)) * 2.3 * slowMult, dt * 4);
              mob.vz = THREE.MathUtils.lerp(mob.vz, (dz / Math.max(0.1, dist)) * 2.3 * slowMult, dt * 4);
            }
          }
        } else {
          // Gentle wander
          mob.wanderTimer -= dt;
          if (mob.wanderTimer <= 0) {
            mob.wanderTimer = 2 + Math.random() * 3.5;
            mob.wanderYaw = Math.random() * Math.PI * 2;
          }
          const wanderSpd = (mob.hostile ? 0.9 : 1.05) * slowMult;
          mob.yaw = mob.wanderYaw;
          mob.vx = THREE.MathUtils.lerp(mob.vx, -Math.sin(mob.wanderYaw) * wanderSpd, dt * 2.5);
          mob.vz = THREE.MathUtils.lerp(mob.vz, -Math.cos(mob.wanderYaw) * wanderSpd, dt * 2.5);
        }

        // Apply simple voxel movement & gravity
        mob.vy -= 22 * dt;
        const nx = mob.x + mob.vx * dt;
        const nz = mob.z + mob.vz * dt;
        const blockedFront =
          isSolidBlock(this.worldData.getBlock(Math.floor(nx), Math.floor(mob.y + 0.2), Math.floor(mob.z))) ||
          isSolidBlock(this.worldData.getBlock(Math.floor(mob.x), Math.floor(mob.y + 0.2), Math.floor(nz)));
        if (blockedFront && mob.vy <= 0.1) {
          mob.vy = 6.9; // Hop up 1-block step!
        }
        if (!isSolidBlock(this.worldData.getBlock(Math.floor(nx), Math.floor(mob.y + 1.1), Math.floor(mob.z)))) {
          mob.x = nx;
        }
        if (!isSolidBlock(this.worldData.getBlock(Math.floor(mob.x), Math.floor(mob.y + 1.1), Math.floor(nz)))) {
          mob.z = nz;
        }
        const nextY = mob.y + mob.vy * dt;
        const groundY = this.findSurfaceY(Math.floor(mob.x), Math.floor(mob.z));
        if (isSolidBlock(this.worldData.getBlock(Math.floor(mob.x), Math.floor(nextY - 0.01), Math.floor(mob.z)))) {
          mob.y = Math.floor(nextY - 0.01) + 1;
          mob.vy = 0;
        } else {
          mob.y = Math.max(1, nextY);
        }
        if (groundY > 0 && mob.y < groundY && groundY - mob.y < 1.2) {
          mob.y = groundY;
          mob.vy = 0;
        }

        // Despawn if super far (keep villagers & village golems resident longer)
        if (dist > (isVillageUnit ? 115 : 48)) {
          if (mob.villageId) this.spawnedVillageIds.delete(mob.villageId);
          this.removeMob(mob.id);
          continue;
        }
      }

      // Sync visual model
      ent.group.position.set(mob.x, mob.y, mob.z);
      ent.group.rotation.y = mob.yaw;
      const spd = Math.hypot(mob.vx, mob.vz);
      const gait = Math.sin(performance.now() * 0.009 * Math.max(0.8, spd)) * Math.min(0.65, spd * 0.35);
      ent.leftLeg.rotation.x = gait;
      ent.rightLeg.rotation.x = -gait;
      if (ent.backLeftLeg && ent.backRightLeg) {
        ent.backLeftLeg.rotation.x = -gait;
        ent.backRightLeg.rotation.x = gait;
      }
      if (isGolem && ent.leftArm && ent.rightArm) {
        const swing = mob.attackAnim && mob.attackAnim > 0
          ? -Math.sin((mob.attackAnim / 0.45) * Math.PI) * 1.45
          : -gait * 0.45;
        ent.leftArm.rotation.x = swing;
        ent.rightArm.rotation.x = mob.attackAnim && mob.attackAnim > 0 ? swing : -swing;
      }

      // Creeper fuse swell + white flash telegraph
      if (mob.type === 'creeper' && mob.fuseTimer > 0) {
        const swell = 1 + (mob.fuseTimer / 1.35) * 0.25;
        ent.group.scale.set(swell, swell, swell);
        const blink = Math.floor(mob.fuseTimer * 12) % 2 === 0;
        for (const m of ent.flashMaterials) {
          m.emissive.setHex(blink ? 0xffffff : 0x000000);
          m.emissiveIntensity = blink ? 0.6 : 0;
        }
      } else {
        ent.group.scale.set(1, 1, 1);
        for (const m of ent.flashMaterials) {
          m.emissive.setHex(mob.hitFlash > 0 ? 0xff4444 : 0x000000);
          m.emissiveIntensity = mob.hitFlash > 0 ? 0.75 : 0;
        }
      }
    }

    // Update arrows & snowballs
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.life -= dt;
      a.vy -= 12 * dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.z += a.vz * dt;
      a.mesh.position.set(a.x, a.y, a.z);
      const hitBlock = isSolidBlock(this.worldData.getBlock(Math.floor(a.x), Math.floor(a.y), Math.floor(a.z)));

      if (a.kind === 'snowball') {
        let hitHostile: MobState | null = null;
        for (const m of this.mobs) {
          if (!m.hostile || m.deadTimer > 0) continue;
          if (Math.hypot(a.x - m.x, a.z - m.z) < 0.75 && a.y >= m.y && a.y <= m.y + 1.9) {
            hitHostile = m;
            break;
          }
        }
        if (hitHostile) {
          this.applyMobDamage(hitHostile, a.damage ?? 3, a.vx * 0.25, a.vz * 0.25, true);
          this.spawnBurst(a.x, a.y, a.z, '#f4f9ff', 6);
          this.scene.remove(a.mesh);
          this.arrows.splice(i, 1);
          continue;
        }
      } else {
        const hitPlayer =
          Math.hypot(a.x - this.body.x, a.z - this.body.z) < 0.55 &&
          a.y >= this.body.y &&
          a.y <= this.body.y + 1.8;
        if (hitPlayer && this.worldConfig.mode === 'survival') {
          this.damagePlayer(2.5 * diffMult);
          this.scene.remove(a.mesh);
          this.arrows.splice(i, 1);
          continue;
        }
      }

      if (hitBlock || a.life <= 0) {
        this.scene.remove(a.mesh);
        this.arrows.splice(i, 1);
      }
    }

    if (this.mpStatus === 'connected' && this.isHost) {
      this.mobSyncTimer += dt;
      if (this.mobSyncTimer > 0.25) {
        this.mobSyncTimer = 0;
        this.sendWs({ type: 'mob:sync', mobs: this.mobs });
      }
    }
  }

  private spawnSnowballAtMob(golem: MobState, target: MobState) {
    const dx = target.x - golem.x;
    const dy = target.y + 1.0 - (golem.y + 1.3);
    const dz = target.z - golem.z;
    const len = Math.max(0.1, Math.hypot(dx, dy, dz));
    const speed = 15;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.18, 0.18),
      new THREE.MeshBasicMaterial({ color: 0xf4f9ff }),
    );
    mesh.position.set(golem.x, golem.y + 1.3, golem.z);
    this.scene.add(mesh);
    this.arrows.push({
      x: golem.x,
      y: golem.y + 1.3,
      z: golem.z,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed + 1.5,
      vz: (dz / len) * speed,
      life: 2.2,
      mesh,
      kind: 'snowball',
      damage: 3,
    });
  }

  private spawnSkeletonArrow(mob: MobState) {
    const dx = this.body.x - mob.x;
    const dy = this.body.y + 1.1 - (mob.y + 1.4);
    const dz = this.body.z - mob.z;
    const len = Math.max(0.1, Math.hypot(dx, dy, dz));
    const speed = 13.5;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, 0.55),
      new THREE.MeshBasicMaterial({ color: 0xe6d2a2 }),
    );
    mesh.position.set(mob.x, mob.y + 1.4, mob.z);
    mesh.lookAt(this.body.x, this.body.y + 1.1, this.body.z);
    this.scene.add(mesh);
    this.arrows.push({
      x: mob.x,
      y: mob.y + 1.4,
      z: mob.z,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed + 1.8,
      vz: (dz / len) * speed,
      life: 2.8,
      mesh,
      kind: 'arrow',
    });
  }

  private updateDrops(dt: number) {
    const now = performance.now() * 0.003;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      d.vy -= 18 * dt;
      d.vx *= Math.exp(-3 * dt);
      d.vz *= Math.exp(-3 * dt);

      const nx = d.x + d.vx * dt;
      const nz = d.z + d.vz * dt;
      if (!isSolidBlock(this.worldData.getBlock(Math.floor(nx), Math.floor(d.y), Math.floor(d.z)))) {
        d.x = nx;
      }
      if (!isSolidBlock(this.worldData.getBlock(Math.floor(d.x), Math.floor(d.y), Math.floor(nz)))) {
        d.z = nz;
      }
      const ny = d.y + d.vy * dt;
      if (isSolidBlock(this.worldData.getBlock(Math.floor(d.x), Math.floor(ny), Math.floor(d.z)))) {
        d.y = Math.floor(ny) + 1;
        d.vy = 0;
      } else {
        d.y = ny;
      }

      const mesh = this.dropMeshes.get(d.id);
      if (mesh) {
        mesh.position.set(d.x, d.y + Math.sin(now + i) * 0.08, d.z);
        mesh.children[0].rotation.y = now + i;
      }

      // Pickup by local player
      if (d.age > 0.45 && this.screenState === 'playing') {
        const dist = Math.hypot(d.x - this.body.x, d.y - (this.body.y + 0.6), d.z - this.body.z);
        if (dist < 1.65) {
          const { next, remaining } = addItemToInventory(this.inventory, d.itemId, d.count);
          if (remaining < d.count) {
            this.inventory = next;
            this.audio.playPickup();
            this.callbacks.onInventoryChange(this.inventory, this.armor);
            this.updateViewModelItem();
            this.removeDrop(d.id);
            if (this.mpStatus === 'connected') {
              this.sendWs({ type: 'drop:pickup', dropId: d.id });
            }
          }
        }
      }
    }
  }

  private updateParticles(dt: number) {
    let anyActive = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyActive = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeTranslation(0, -100, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.scale * (1 - p.life / p.maxLife);
      _vec3.set(p.x, p.y, p.z);
      _scale.set(s, s, s);
      _mat4.compose(_vec3, _quat.identity(), _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
    }
    if (anyActive) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateRemotePlayers(dt: number) {
    const t = 1 - Math.exp(-12 * dt);
    for (const entry of this.remotePlayers.values()) {
      const { state, model } = entry;
      model.group.position.x = THREE.MathUtils.lerp(model.group.position.x, state.x, t);
      model.group.position.y = THREE.MathUtils.lerp(model.group.position.y, state.y, t);
      model.group.position.z = THREE.MathUtils.lerp(model.group.position.z, state.z, t);
      model.group.rotation.y = state.yaw;
      model.head.rotation.x = state.pitch;
      updateHeldItemVisual(model, state.heldItem);
      const bob = Math.sin(performance.now() * 0.008) * 0.2;
      model.leftLeg.rotation.x = state.flying ? 0.25 : bob * 0.5;
      model.rightLeg.rotation.x = state.flying ? -0.25 : -bob * 0.5;
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.fpsSamples.push(1 / Math.max(0.001, rawDt));
    if (this.fpsSamples.length > 12) this.fpsSamples.shift();
    this.currentFps = Math.round(
      this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length,
    );

    this.updateSkyAndLighting(dt);

    if (this.screenState === 'title') {
      // Smooth live world camera flyover on Title screen
      this.titleTourAngle += dt * 0.14;
      const r = 18;
      const cx = this.spawnPoint.x + Math.cos(this.titleTourAngle) * r;
      const cz = this.spawnPoint.z + Math.sin(this.titleTourAngle) * r;
      const cy = Math.max(this.spawnPoint.y + 8.5, 24);
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(this.spawnPoint.x, this.spawnPoint.y + 1.2, this.spawnPoint.z);
      this.highlightBox.visible = false;
      this.placementPreviewGroup.visible = false;
      this.crackBox.visible = false;
      this.viewModelGroup.visible = false;
    } else if (this.screenState === 'playing') {
      // Player input & physics
      const forward =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
      const strafe =
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
      const jumpHeld = this.keys.has('Space');
      const descendHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const sprintHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

      const { fallDamage, landed, distanceMoved } = stepPlayerPhysics(
        this.body,
        {
          forward,
          strafe,
          jumpHeld,
          jumpPressed: this.jumpJustPressed,
          descendHeld,
          sprintHeld,
          yaw: this.yaw,
        },
        dt,
        this.worldConfig.mode,
        (x, y, z) => this.worldData.getBlock(x, y, z),
      );
      this.jumpJustPressed = false;

      if (landed) {
        this.audio.playStep();
      }
      if (fallDamage > 0) {
        this.damagePlayer(fallDamage);
      }

      // Footsteps & walk bob
      if (this.body.onGround && !this.body.flying && distanceMoved > 0.005) {
        this.walkBobPhase += distanceMoved * 2.4;
        this.footstepDist += distanceMoved;
        if (this.footstepDist > 1.9) {
          this.footstepDist = 0;
          this.audio.playStep();
        }
      }

      // Survival hunger / regen / lava damage
      if (this.worldConfig.mode === 'survival') {
        this.hungerDrainTimer += dt * (sprintHeld && forward > 0 ? 1.8 : 0.45);
        if (this.hungerDrainTimer > 22) {
          this.hungerDrainTimer = 0;
          this.hunger = Math.max(0, this.hunger - 1);
          if (this.hunger === 0) {
            this.damagePlayer(1);
          }
        }
        if (this.hunger >= 18 && this.hp < this.maxHp) {
          this.regenTimer += dt;
          if (this.regenTimer > 3.5) {
            this.regenTimer = 0;
            this.hp = Math.min(this.maxHp, this.hp + 1);
          }
        }
        if (this.body.inLava) {
          this.lavaTickTimer += dt;
          if (this.lavaTickTimer > 0.65) {
            this.lavaTickTimer = 0;
            this.damagePlayer(3.5);
          }
        } else {
          this.lavaTickTimer = 0;
        }
      }

      // Camera placement & subtle bob + shake
      const bobY = this.body.onGround && !this.body.flying ? Math.sin(this.walkBobPhase) * 0.045 : 0;
      const shakeAmt = this.shakeTrauma * this.shakeTrauma * 0.14;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);
      this.camera.position.set(
        this.body.x,
        this.body.y + PLAYER_EYE_HEIGHT + bobY,
        this.body.z,
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw + (Math.random() - 0.5) * shakeAmt;
      this.camera.rotation.x = this.pitch + (Math.random() - 0.5) * shakeAmt;
      this.camera.rotation.z = 0;

      // Viewmodel swing animation
      this.attackSwing = Math.max(0, this.attackSwing - dt * 4.5);
      const swingSin = Math.sin(this.attackSwing * Math.PI);
      this.viewModelGroup.visible = true;
      this.viewModelGroup.position.set(
        0.42 - swingSin * 0.14,
        -0.34 + Math.sin(this.walkBobPhase) * 0.02 - swingSin * 0.06,
        -0.62 + swingSin * 0.12,
      );
      this.viewModelGroup.rotation.set(-swingSin * 0.75, 0, swingSin * 0.25);

      // DDA voxel raycast from camera center using max(BREAK_REACH, placeReach)
      const dir = _vec3.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      const placeReach = resolvePlaceReach(this.worldConfig.mode, this.settings.placeDistance);
      const rayMaxDist = Math.max(BREAK_REACH, placeReach);
      const rawHit = raycastVoxel(
        (x, y, z) => this.worldData.getBlock(x, y, z),
        this.camera.position.x,
        this.camera.position.y,
        this.camera.position.z,
        dir.x,
        dir.y,
        dir.z,
        rayMaxDist,
      );

      this.breakHit = rawHit && rawHit.distance <= BREAK_REACH ? rawHit : null;
      this.placeHit = rawHit && rawHit.distance <= placeReach ? rawHit : null;
      this.targetVillager = this.findTargetedVillager();

      const heldSlot = this.inventory[this.selectedSlot];
      const heldDef = heldSlot ? getItemDef(heldSlot.itemId) : undefined;
      const holdingPlaceable = heldDef?.placeableBlock != null;

      if (this.breakHit) {
        this.highlightBox.visible = true;
        this.highlightBox.position.set(
          this.breakHit.x + 0.5,
          this.breakHit.y + 0.5,
          this.breakHit.z + 0.5,
        );
        (this.highlightBox.material as THREE.LineBasicMaterial).color.setHex(0x111111);
      } else if (this.placeHit && holdingPlaceable) {
        this.highlightBox.visible = true;
        this.highlightBox.position.set(
          this.placeHit.x + 0.5,
          this.placeHit.y + 0.5,
          this.placeHit.z + 0.5,
        );
        (this.highlightBox.material as THREE.LineBasicMaterial).color.setHex(0x38bdf8);
      } else {
        this.highlightBox.visible = false;
      }

      // Live placement preview at target adjacent voxel (works at extended reach)
      const previewTarget =
        this.placeHit && holdingPlaceable ? computePlacementTarget(this.placeHit) : null;
      if (previewTarget && previewTarget.y >= 0 && previewTarget.y < WORLD_HEIGHT) {
        const blockedByPlayer = Boolean(
          heldDef?.solid &&
            blockOverlapsPlayer(
              previewTarget.x,
              previewTarget.y,
              previewTarget.z,
              this.body.x,
              this.body.y,
              this.body.z,
            ),
        );
        const previewColor = blockedByPlayer ? 0xef4444 : 0x4ade80;
        this.placementPreviewGroup.visible = true;
        this.placementPreviewGroup.position.set(
          previewTarget.x + 0.5,
          previewTarget.y + 0.5,
          previewTarget.z + 0.5,
        );
        (this.placementPreviewEdges.material as THREE.LineBasicMaterial).color.setHex(previewColor);
        (this.placementPreviewFill.material as THREE.MeshBasicMaterial).color.setHex(previewColor);
      } else {
        this.placementPreviewGroup.visible = false;
      }

      // Mining / Breaking loop (strictly limited to BREAK_REACH)
      this.leftClickCooldown = Math.max(0, this.leftClickCooldown - dt);
      this.rightClickCooldown = Math.max(0, this.rightClickCooldown - dt);

      if (this.mouseLeftHeld && this.breakHit) {
        const key = `${this.breakHit.x},${this.breakHit.y},${this.breakHit.z}`;
        if (key !== this.miningKey) {
          this.miningKey = key;
          this.miningProgress = 0;
        }
        if (this.worldConfig.mode === 'creative') {
          if (this.leftClickCooldown <= 0) {
            this.breakTargetBlock(this.breakHit);
            this.leftClickCooldown = 0.22;
            this.miningProgress = 0;
          }
        } else {
          const held = this.inventory[this.selectedSlot]?.itemId ?? null;
          const dur = getHarvestDuration(this.breakHit.blockId, held, 'survival');
          if (Number.isFinite(dur)) {
            this.miningProgress += dt / Math.max(0.1, dur);
            this.attackSwing = Math.max(this.attackSwing, 0.45);
            if (this.miningProgress >= 1) {
              this.breakTargetBlock(this.breakHit);
              this.miningProgress = 0;
            }
          }
        }
      } else {
        this.miningProgress = 0;
        this.miningKey = '';
      }

      if (this.mouseRightHeld && this.rightClickCooldown <= 0) {
        this.handleRightClickAction();
        this.rightClickCooldown = 0.26;
      }

      // Crack visual feedback on targeted block
      if (this.breakHit && this.miningProgress > 0.02) {
        this.crackBox.visible = true;
        this.crackBox.position.copy(this.highlightBox.position);
        (this.crackBox.material as THREE.MeshBasicMaterial).opacity =
          Math.min(0.55, this.miningProgress * 0.55);
      } else {
        this.crackBox.visible = false;
      }

      // Stream surrounding chunks smoothly
      this.refreshSurroundingChunks();

      // Send throttled player position over WebSocket
      if (this.mpStatus === 'connected' && now - this.lastNetMoveSent > 50) {
        this.lastNetMoveSent = now;
        this.sendWs({
          type: 'player:move',
          x: this.body.x,
          y: this.body.y,
          z: this.body.z,
          yaw: this.yaw,
          pitch: this.pitch,
          flying: this.body.flying,
          heldItem: this.inventory[this.selectedSlot]?.itemId ?? null,
          hp: this.hp,
        });
      }
    }

    this.updateSnowWeather(dt);
    this.updateMobs(dt);
    this.updateDrops(dt);
    this.updateParticles(dt);
    this.updateRemotePlayers(dt);

    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast = null;
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.1) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private emitHud() {
    const activeHit = this.breakHit ?? this.placeHit;
    const hitDef = activeHit ? getItemDef(activeHit.blockId) : undefined;
    const remoteList: RemotePlayer[] = [];
    for (const r of this.remotePlayers.values()) {
      remoteList.push(r.state);
    }
    const villagerLabel = this.targetVillager
      ? `${VILLAGE_STYLE_LABELS[this.targetVillager.biomeStyle ?? 'plains']} ${
          PROFESSION_LABELS[this.targetVillager.profession ?? 'merchant']
        }`
      : null;

    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      hunger: Math.round(this.hunger),
      maxHunger: this.maxHunger,
      armorDefense: calculateArmorDefense(this.armor),
      flying: this.body.flying,
      inWater: this.body.inWater,
      inLava: this.body.inLava,
      mode: this.worldConfig.mode,
      timeOfDay: this.timeOfDay,
      dayCount: this.dayCount,
      x: Math.floor(this.body.x),
      y: Math.floor(this.body.y),
      z: Math.floor(this.body.z),
      fps: this.currentFps,
      selectedSlot: this.selectedSlot,
      targetBlockName: hitDef?.name ?? null,
      targetBlockIsTable: this.breakHit?.blockId === BlockId.CraftingTable,
      targetBlockIsBed: this.breakHit?.blockId === BlockId.Bed,
      targetBlockIsChest: this.breakHit?.blockId === BlockId.Chest,
      miningProgress: this.miningProgress,
      pointerLocked: this.pointerLocked,
      damageFlash: this.damageFlash,
      roomCode: this.roomCode,
      mpStatus: this.mpStatus,
      players: remoteList,
      sleepingCount: remoteList.filter((p) => p.sleeping).length,
      toast: this.toast,
      isNight: isNightTime(this.timeOfDay),
      currentBiome: this.currentBiome,
      targetVillagerId: this.targetVillager?.id ?? null,
      targetVillagerLabel: villagerLabel,
      snowing: this.currentSnowing,
    });
  }

  // Multiplayer WebSocket Client
  public createMultiplayerRoom(config: WorldConfig, playerName: string, savedDeltas?: [string, number][]) {
    this.disconnectMultiplayer();
    this.mpStatus = 'connecting';
    this.emitHud();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    this.ws = ws;

    ws.onopen = () => {
      this.sendWs({
        type: 'room:create',
        playerName,
        worldConfig: config,
        blockDeltas: savedDeltas ?? this.worldData.exportDeltas(),
        timeOfDay: this.timeOfDay,
      });
    };
    ws.onmessage = (ev) => this.handleServerMessage(ev.data);
    ws.onerror = () => {
      this.mpStatus = 'error';
      this.callbacks.onRoomError('로컬 멀티플레이 서버에 연결할 수 없습니다.');
      this.emitHud();
    };
    ws.onclose = () => {
      if (this.mpStatus === 'connected') {
        this.mpStatus = 'offline';
        this.roomCode = null;
        this.showToast('멀티플레이 연결이 종료되었습니다.');
        this.emitHud();
      }
    };
  }

  public joinMultiplayerRoom(roomCode: string, playerName: string) {
    this.disconnectMultiplayer();
    this.mpStatus = 'connecting';
    this.emitHud();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    this.ws = ws;

    ws.onopen = () => {
      this.sendWs({ type: 'room:join', roomCode: roomCode.trim().toUpperCase(), playerName });
    };
    ws.onmessage = (ev) => this.handleServerMessage(ev.data);
    ws.onerror = () => {
      this.mpStatus = 'error';
      this.callbacks.onRoomError('멀티플레이 서버 연결에 실패했습니다.');
      this.emitHud();
    };
    ws.onclose = () => {
      if (this.mpStatus === 'connected') {
        this.mpStatus = 'offline';
        this.roomCode = null;
        this.emitHud();
      }
    };
  }

  public disconnectMultiplayer() {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    for (const r of this.remotePlayers.values()) {
      this.scene.remove(r.model.group);
    }
    this.remotePlayers.clear();
    this.roomCode = null;
    this.myPlayerId = null;
    this.isHost = false;
    this.mpStatus = 'offline';
  }

  public sendChatMessage(text: string) {
    const clean = text.trim();
    if (!clean) return;
    if (this.mpStatus === 'connected') {
      this.sendWs({ type: 'chat:send', text: clean });
    } else {
      const msg: ChatMessage = {
        id: `local_${Date.now()}`,
        sender: this.settings.playerName,
        senderColor: '#5ea83c',
        text: clean,
        timestamp: Date.now(),
      };
      this.chatMessages = [...this.chatMessages.slice(-49), msg];
      this.callbacks.onChatUpdate(this.chatMessages);
    }
  }

  private sendWs(msg: ClientMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private handleServerMessage(raw: string) {
    let msg: ServerMessage;
    try {
      msg = JSON.parse(raw) as ServerMessage;
    } catch {
      return;
    }

    switch (msg.type) {
      case 'room:joined': {
        this.mpStatus = 'connected';
        this.roomCode = msg.roomCode;
        this.myPlayerId = msg.playerId;
        this.isHost = msg.isHost;
        this.chatMessages = msg.chat ?? [];
        this.callbacks.onChatUpdate(this.chatMessages);

        // Load room world state (if guest or host initializing)
        if (!msg.isHost) {
          this.rebuildWorld(msg.worldConfig, {
            config: msg.worldConfig,
            player: {
              x: 0.5,
              y: 22,
              z: 0.5,
              yaw: -0.45,
              pitch: -0.08,
              hp: this.maxHp,
              hunger: this.maxHunger,
              flying: false,
              spawnX: 0.5,
              spawnY: 22,
              spawnZ: 0.5,
              selectedSlot: 0,
              inventory: createStarterInventory(msg.worldConfig.mode),
              armor: createEmptyArmor(),
            },
            timeOfDay: msg.timeOfDay,
            dayCount: msg.dayCount,
            blockDeltas: msg.blockDeltas,
          });
          const sp = this.worldData.findSpawnPoint();
          this.spawnPoint = sp;
          this.body.x = sp.x;
          this.body.y = sp.y;
          this.body.z = sp.z;
        }
        this.timeOfDay = msg.timeOfDay;
        this.dayCount = msg.dayCount;

        for (const p of msg.players) {
          if (p.id !== msg.playerId) this.upsertRemotePlayer(p);
        }
        for (const d of msg.drops) {
          this.addDrop(d);
        }
        this.callbacks.onRoomJoined(msg.roomCode, msg.worldConfig, msg.isHost);
        this.emitHud();
        break;
      }

      case 'room:error': {
        this.mpStatus = 'error';
        this.callbacks.onRoomError(msg.message);
        this.emitHud();
        break;
      }

      case 'player:joined':
      case 'player:state': {
        if (msg.player.id !== this.myPlayerId) {
          this.upsertRemotePlayer(msg.player);
        }
        break;
      }

      case 'player:left': {
        const entry = this.remotePlayers.get(msg.playerId);
        if (entry) {
          this.scene.remove(entry.model.group);
          this.remotePlayers.delete(msg.playerId);
        }
        this.emitHud();
        break;
      }

      case 'block:update': {
        if (msg.byPlayerId !== this.myPlayerId) {
          this.setBlockAndRebuild(msg.x, msg.y, msg.z, msg.blockId, true);
        }
        break;
      }

      case 'drop:added': {
        this.addDrop(msg.drop);
        break;
      }

      case 'drop:removed': {
        this.removeDrop(msg.dropId);
        break;
      }

      case 'mob:updated': {
        if (!this.isHost) {
          const seen = new Set<string>();
          for (const m of msg.mobs) {
            seen.add(m.id);
            const existing = this.mobs.find((em) => em.id === m.id);
            if (existing) {
              Object.assign(existing, m);
            } else {
              this.addMob({ ...m });
            }
          }
          for (let i = this.mobs.length - 1; i >= 0; i--) {
            if (!seen.has(this.mobs[i].id)) {
              this.removeMob(this.mobs[i].id);
            }
          }
        }
        break;
      }

      case 'mob:damaged': {
        if (msg.byPlayerId !== this.myPlayerId) {
          const mob = this.mobs.find((m) => m.id === msg.mobId);
          if (mob) {
            this.applyMobDamage(mob, msg.damage, msg.knockX, msg.knockZ, false);
          }
        }
        break;
      }

      case 'world:time': {
        this.timeOfDay = msg.timeOfDay;
        this.dayCount = msg.dayCount;
        if (msg.slept) {
          this.audio.playSleepChime();
          this.showToast(`아침(${msg.dayCount}일차)이 되었습니다.`);
        }
        break;
      }

      case 'world:mode': {
        this.worldConfig.mode = msg.mode;
        if (msg.mode === 'creative') {
          this.hp = this.maxHp;
          this.hunger = this.maxHunger;
        } else {
          this.body.flying = false;
        }
        this.callbacks.onWorldConfigChanged({ ...this.worldConfig });
        break;
      }

      case 'chat:message': {
        this.chatMessages = [...this.chatMessages.slice(-49), msg.message];
        this.callbacks.onChatUpdate(this.chatMessages);
        break;
      }
    }
  }

  private upsertRemotePlayer(p: RemotePlayer) {
    const existing = this.remotePlayers.get(p.id);
    if (existing) {
      existing.state = p;
      return;
    }
    const model = createPlayerModel(p.name, p.color);
    model.group.position.set(p.x, p.y, p.z);
    this.scene.add(model.group);
    this.remotePlayers.set(p.id, { state: p, model });
    this.emitHud();
  }

  // Event listeners
  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
      return;
    }
    if (this.screenState !== 'playing') return;

    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) {
      e.preventDefault();
    }

    if (code === 'Space' && !e.repeat) {
      const now = performance.now();
      if (this.worldConfig.mode === 'creative' && now - this.lastSpacePressTime < 300) {
        this.body.flying = !this.body.flying;
        this.body.vy = 0;
        this.audio.playFlightToggle(this.body.flying);
        this.showToast(this.body.flying ? '비행 시작' : '비행 종료');
        this.lastSpacePressTime = 0;
      } else {
        this.lastSpacePressTime = now;
        this.jumpJustPressed = true;
      }
    }

    if (code.startsWith('Digit')) {
      const num = Number(code.replace('Digit', ''));
      if (num >= 1 && num <= 9) {
        this.setSelectedSlot(num - 1);
      }
    } else if (code === 'KeyE') {
      e.preventDefault();
      this.callbacks.onOpenInventory();
    } else if (code === 'KeyT') {
      e.preventDefault();
      this.callbacks.onOpenChat();
    } else if (code === 'KeyQ') {
      e.preventDefault();
      this.dropSlotItem(this.selectedSlot);
    } else if (code === 'Escape') {
      e.preventDefault();
      this.callbacks.onPauseRequest();
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.mouseLeftHeld = false;
    this.mouseRightHeld = false;
    this.draggingLook = false;
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.screenState !== 'playing') return;
    const sens = 0.0022 * this.settings.mouseSensitivity;
    if (this.pointerLocked) {
      this.yaw -= e.movementX * sens;
      this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - e.movementY * sens));
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.yaw -= dx * sens * 1.3;
      this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy * sens * 1.3));
    }
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (this.screenState !== 'playing') return;
    if (e.target !== this.renderer.domElement) return;

    if (!this.pointerLocked && e.button === 0) {
      this.requestPointerLock();
      this.draggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    }

    if (e.button === 0) {
      this.mouseLeftHeld = true;
      this.audio.playSwing();
      this.attackSwing = 1;
      if (this.mpStatus === 'connected') this.sendWs({ type: 'player:swing' });
      // Try melee attack on mob first
      if (this.tryHitMob()) {
        this.leftClickCooldown = 0.3;
      }
    } else if (e.button === 2) {
      e.preventDefault();
      this.mouseRightHeld = true;
      this.handleRightClickAction();
      this.rightClickCooldown = 0.28;
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseLeftHeld = false;
      this.draggingLook = false;
    } else if (e.button === 2) {
      this.mouseRightHeld = false;
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.screenState !== 'playing') return;
    const dir = e.deltaY > 0 ? 1 : -1;
    this.setSelectedSlot((this.selectedSlot + dir + HOTBAR_SIZE) % HOTBAR_SIZE);
  };

  private handleContextMenu = (e: MouseEvent) => {
    if (this.screenState === 'playing') {
      e.preventDefault();
    }
  };

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  private unbindEvents() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('wheel', this.handleWheel);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
  }
}
