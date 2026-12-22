import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildBossRig,
  buildCheckpointMesh,
  buildCrateMesh,
  buildExitPortalMesh,
  buildFragmentMesh,
  buildObserverRig,
  buildPlayerRig,
  buildTerminalMesh,
  type BossRig,
  type ObserverRig,
  type PlayerRig,
} from './models3d';
import type { ParticlePool } from './particles';
import {
  getHazardCycleWarning,
  getMovingHazardRect,
  getRotatingLaserSegment,
  isHazardActive,
  isPhaseActive,
} from './physics';
import {
  getLevelVisualTheme,
  type LevelVisualTheme,
} from './themes';
import { createProceduralTextures, type ProceduralTextureSet } from './textures3d';
import { BiomeWorlds3D, buildSkyDome, type SkyDomeRig } from './world3d';
import type {
  BossRuntime,
  CrateRuntime,
  CrumbleRuntime,
  Dimension,
  LevelDef,
  MovingPlatformRuntime,
  ObserverRuntime,
  PlayerRuntime,
} from './types';

export const WORLD_SCALE = 1 / 28;
const SLAB_DEPTH = 3.6;

// Pre-allocated scratch helpers (zero GC inside render loop!)
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();
const _targetColorA = new THREE.Color(0x030914);
const _targetColorB = new THREE.Color(0x1c030a);
const _curBgColor = new THREE.Color(0x030914);
const _camTargetFov = { value: 45 };

function scaleBoxUVs(geo: THREE.BoxGeometry, w: number, h: number, d: number, tileSize = 4.2): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  const dims = [
    [d, h], // +x
    [d, h], // -x
    [w, d], // +y
    [w, d], // -y
    [w, h], // +z
    [w, h], // -z
  ];
  for (let face = 0; face < 6; face++) {
    const [su, sv] = dims[face];
    const ru = Math.max(0.5, su / tileSize);
    const rv = Math.max(0.5, sv / tileSize);
    for (let v = 0; v < 4; v++) {
      const idx = face * 4 + v;
      uv.setXY(idx, uv.getX(idx) * ru, uv.getY(idx) * rv);
    }
  }
  uv.needsUpdate = true;
}

export interface Render3DState {
  level: LevelDef;
  player: PlayerRuntime;
  dimension: Dimension;
  movingPlatforms: MovingPlatformRuntime[];
  crumbles: CrumbleRuntime[];
  observers: ObserverRuntime[];
  crates: CrateRuntime[];
  boss: BossRuntime | null;
  collectedFragments: ReadonlySet<string>;
  activeSwitches: ReadonlySet<string>;
  activatedCheckpoints: ReadonlySet<string>;
  exitUnlocked: boolean;
  hazardClock: number;
  worldTime: number;
  timeFrozen: boolean;
  freezeFlash: number;
  rewinding: boolean;
  glitchIntensity: number;
  dimShiftPulse: number;
  trauma: number;
  particles: ParticlePool;
  isTitleScreen: boolean;
  qualityPerf: boolean;
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function makeHintSprite(text: string, keyBadge?: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 320, 96);

  if (keyBadge) {
    ctx.font = '600 22px "JetBrains Mono", monospace';
    const bw = Math.max(58, ctx.measureText(keyBadge).width + 32);
    ctx.fillStyle = 'rgba(7, 16, 27, 0.85)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.fillRect(160 - bw * 0.5, 8, bw, 38);
    ctx.strokeRect(160 - bw * 0.5, 8, bw, 38);
    ctx.fillStyle = '#eef5fc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(keyBadge, 160, 28);
  }

  ctx.font = '600 21px "Chakra Petch", sans-serif';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.82)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 160, keyBadge ? 68 : 48);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(4.2, 1.26, 1);
  return sp;
}

interface BuiltPlatform {
  id: string;
  phase: 'both' | 'A' | 'B';
  kind: string;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  decoGroup: THREE.Group;
  trimMat: THREE.MeshStandardMaterial;
  wire: THREE.LineSegments;
}

export class GlitchboundRenderer3D {
  public readonly isSoftwareGl: boolean;
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private fog: THREE.FogExp2;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private bounceLight: THREE.DirectionalLight;
  private playerLight: THREE.PointLight;
  private portalLight: THREE.PointLight;

  private levelGroup = new THREE.Group();
  private skyGroup = new THREE.Group();
  private midCityGroup = new THREE.Group();
  private depthMidGroup = new THREE.Group();
  private nearBgGroup = new THREE.Group();
  private fgParallaxGroup = new THREE.Group();
  private depthForeGroup = new THREE.Group();
  private builtLevelId = -1;
  private worldH = 800;

  private playerRig: PlayerRig;
  private platforms: BuiltPlatform[] = [];
  private movingMeshes: Array<{ group: THREE.Group; bodyMat: THREE.MeshStandardMaterial; trimMat: THREE.MeshStandardMaterial }> = [];
  private hazardMeshes: Array<{
    id: string;
    type: string;
    group: THREE.Group;
    beamMat?: THREE.MeshBasicMaterial;
    beamArm?: THREE.Group;
    bodyMat?: THREE.MeshStandardMaterial;
    fieldMat?: THREE.MeshBasicMaterial;
    phase: 'both' | 'A' | 'B';
  }> = [];
  private rechargeMeshes: Array<{
    group: THREE.Group;
    ring: THREE.Mesh;
    coreMat: THREE.MeshStandardMaterial;
    phase: 'both' | 'A' | 'B';
  }> = [];
  private doorMeshes: Array<{ id: string; group: THREE.Group; fieldMat: THREE.MeshBasicMaterial; openInDimensionB: boolean }> = [];
  private switchMeshes: Array<{ id: string; pad: THREE.Mesh; padMat: THREE.MeshStandardMaterial; phase: 'both' | 'A' | 'B' }> = [];
  private fragmentMeshes: Array<{ id: string; group: THREE.Group; outer: THREE.Mesh; core: THREE.Mesh; phase: 'both' | 'A' | 'B'; baseY: number }> = [];
  private checkpointMeshes: Array<{ id: string; beacon: THREE.Mesh; beaconMat: THREE.MeshStandardMaterial }> = [];
  private observerRigs: ObserverRig[] = [];
  private crateMeshes: Array<{ group: THREE.Group; edgeMat: THREE.MeshStandardMaterial; shadowMesh: THREE.Mesh; phase: 'both' | 'A' | 'B' }> = [];
  private portalObj: ReturnType<typeof buildExitPortalMesh> | null = null;
  private bossRig: BossRig | null = null;
  private hintSprites: THREE.Sprite[] = [];
  private gravityZoneMeshes: THREE.Mesh[] = [];
  private bgMachinery: THREE.Group[] = [];
  private dustPoints: THREE.Points | null = null;
  private skyDome: SkyDomeRig | null = null;
  private biomeWorlds: BiomeWorlds3D | null = null;
  private currentTheme: LevelVisualTheme = getLevelVisualTheme(1);
  private nullBlend = 0;
  private legacyTowers: THREE.Object3D[] = [];
  private moonObjects: THREE.Object3D[] = [];
  private cloudWisps: THREE.Mesh[] = [];
  private cloudMat: THREE.MeshBasicMaterial | null = null;
  private cityMat: THREE.MeshStandardMaterial | null = null;
  private cityCurtainMat: THREE.MeshStandardMaterial | null = null;
  private farCityMat: THREE.MeshStandardMaterial | null = null;
  private midArchMat: THREE.MeshStandardMaterial | null = null;
  private midArchTrimMat: THREE.MeshBasicMaterial | null = null;
  private farVeilMat: THREE.MeshBasicMaterial | null = null;
  private midMistMat: THREE.MeshBasicMaterial | null = null;
  private orbitalRingMat: THREE.MeshBasicMaterial | null = null;
  private shaftMats: THREE.MeshBasicMaterial[] = [];
  private beacons: THREE.Mesh[] = [];
  private beaconMat: THREE.MeshBasicMaterial | null = null;
  private lampHaloMat: THREE.SpriteMaterial | null = null;
  private transitPods: THREE.InstancedMesh | null = null;
  private transitTrails: THREE.InstancedMesh | null = null;
  private transitMeta: Array<{ x: number; y: number; z: number; speed: number; scale: number }> = [];
  private splashMesh: THREE.InstancedMesh | null = null;
  private splashMeta: Array<{ x: number; y: number; age: number; life: number; active: boolean }> = [];
  private splashTargets: Array<{ minX: number; maxX: number; y: number }> = [];
  private nullRifts: THREE.Group | null = null;
  private nullRiftMat: THREE.MeshBasicMaterial | null = null;
  private nullShards: THREE.InstancedMesh | null = null;
  private nullShardMeta: Array<{ x: number; y: number; z: number; speed: number; rot: number; scale: number }> = [];
  private rainLines: THREE.LineSegments | null = null;
  private rainPos: Float32Array | null = null;
  private rainSpeeds: Float32Array | null = null;
  private rainMat: THREE.LineBasicMaterial | null = null;
  private arcLines: THREE.LineSegments | null = null;
  private arcPos: Float32Array | null = null;
  private arcMat: THREE.LineBasicMaterial | null = null;
  private afterimageMeshes: THREE.Mesh[] = [];
  private afterimageHistory: Array<{ x: number; y: number; rotY: number; rotZ: number; active: boolean }> = [];
  private afterimageAccum = 0;
  private starPoints: THREE.Points | null = null;
  private horizonMist: THREE.Mesh | null = null;
  private horizonMistMat: THREE.MeshBasicMaterial | null = null;
  private particleMesh: THREE.InstancedMesh;
  private particleCount = 160;
  private projMesh: THREE.InstancedMesh;
  private maxProjectiles = 32;
  private dimRiftRing: THREE.Mesh;
  private crumbleCache = new Map<string, CrumbleRuntime>();

  private camPosX = 0;
  private camPosY = 0;
  private camPosZ = 21;
  private camLookX = 0;
  private camLookY = 0;
  private camRoll = 0;
  private camFov = 45;
  private smoothFacingY = 0;
  private smoothLeanZ = 0;
  private smoothRootRotZ = 0;
  private camInitialized = false;
  private contextLost = false;
  private appliedQualityPerf: boolean | null = null;
  private prevParticleCount = 0;
  private prevProjCount = 0;
  private prevIsTitleScreen: boolean | null = null;
  private lastRainCamX = Number.NaN;
  private lastRainCamY = Number.NaN;
  private prevBossActive = false;
  private prevBossPhase = 1;
  private prevBossHp = 4;
  private bossShockTimer = 0;
  private prevGravityAxis = 'down';
  private grvPulseTimer = 0;
  private lightningFlash = 0;
  private envTexture: THREE.Texture | null = null;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    this.renderer.domElement.setAttribute('aria-label', 'GLITCHBOUND 3D game viewport');

    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this.onContextRestoredBound = () => {
      this.contextLost = false;
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = _curBgColor.clone();
    this.fog = new THREE.FogExp2(0x040a14, 0.0095);
    this.scene.fog = this.fog;

    // Mandatory studio environment reflection map for metallic bevels & visors
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    this.camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.5, 280);
    this.camera.position.set(14, 12, 22.5);

    // Night-themed 3-point lighting rig (crisp cool moonlight key + deep night hemi + neon rim)
    this.hemiLight = new THREE.HemisphereLight(0x4b80bf, 0x060b14, 0.78);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xd8ecff, 2.25);
    this.keyLight.position.set(16, 26, 22);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.bias = -0.00035;
    this.keyLight.shadow.normalBias = 0.025;
    const d = 28;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 90;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 1.85);
    this.rimLight.position.set(-14, 14, -15);
    this.scene.add(this.rimLight);

    // Shadowless colored chasm bounce light tying underside trusses & boots to abyss illumination
    this.bounceLight = new THREE.DirectionalLight(0x255b8f, 0.92);
    this.bounceLight.position.set(0, -18, 6);
    this.scene.add(this.bounceLight);

    // Active dynamic point lights (budget <= 4)
    this.playerLight = new THREE.PointLight(0x38bdf8, 6.2, 14.5, 1.35);
    this.scene.add(this.playerLight);
    this.portalLight = new THREE.PointLight(0x34d399, 9.0, 18, 1.3);
    this.scene.add(this.portalLight);

    // Build multi-layered 2.5D parallax world: matte sky -> far haze -> viaduct midground -> gameplay slabs -> foreground framing
    this.scene.add(this.skyGroup);
    this.scene.add(this.midCityGroup);
    this.scene.add(this.depthMidGroup);
    this.scene.add(this.nearBgGroup);
    this.scene.add(this.fgParallaxGroup);
    this.scene.add(this.depthForeGroup);
    this.buildNightBackdrop();
    this.buildLayeredDepthArchitecture();

    // Protagonist rig
    this.playerRig = buildPlayerRig(this.textures.contactShadowMap);
    this.scene.add(this.playerRig.root);
    this.scene.add(this.playerRig.contactShadow);
    for (const sm of this.playerRig.scarfMeshes) {
      this.scene.add(sm);
    }

    // Pooled InstancedMesh 3D particles (zero GC!)
    const pGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.particleCount);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);

    // Pooled InstancedMesh for Boss Plasma Orbs (zero GC!)
    const orbGeo = new THREE.SphereGeometry(0.4, 10, 8);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    this.projMesh = new THREE.InstancedMesh(orbGeo, orbMat, this.maxProjectiles);
    this.projMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.projMesh.frustumCulled = false;
    this.projMesh.count = 0;
    this.scene.add(this.projMesh);

    // Dimension shift shockwave rift ring
    this.dimRiftRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.08, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0, depthWrite: false })
    );
    this.scene.add(this.dimRiftRing);

    // Pooled temporal afterimage ghost silhouettes for REW / FRZ / DIM / fast sprints
    const ghostGeo = new THREE.BoxGeometry(0.55, 1.55, 0.35);
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(ghostGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.afterimageMeshes.push(mesh);
      this.afterimageHistory.push({ x: 0, y: 0, rotY: 0, rotZ: 0, active: false });
    }

    this.scene.add(this.levelGroup);
    this.resize();
  }

  private buildNightBackdrop(): void {
    // 0. True 3D Spherical Sky Dome (atmospheric scattering ShaderMaterial — ZERO flat image planes!)
    this.skyDome = buildSkyDome();
    this.scene.add(this.skyDome.mesh);

    // 1. Dedicated real-time 3D monumental biome worlds for Levels 2–5 (Level 1 uses the 3D Megacity below)
    this.biomeWorlds = new BiomeWorlds3D(this.textures);
    this.scene.add(this.biomeWorlds.root);

    // 2. Crisp optical-bokeh starfield with astronomical color temperatures
    const starCount = 460;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const tmpCol = new THREE.Color();
    for (let i = 0; i < starCount; i++) {
      positions[i * 3] = -60 + Math.random() * 190;
      positions[i * 3 + 1] = 10 + Math.random() * 48;
      positions[i * 3 + 2] = -52 - Math.random() * 50;
      const t = Math.random();
      if (t > 0.84) tmpCol.setHex(0xbae6fd);
      else if (t < 0.1) tmpCol.setHex(0xfde68a);
      else tmpCol.setHex(0xf1f5ff);
      const bright = 0.48 + Math.random() * 0.52;
      colors[i * 3] = tmpCol.r * bright;
      colors[i * 3 + 1] = tmpCol.g * bright;
      colors[i * 3 + 2] = tmpCol.b * bright;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.95,
      map: this.textures.softGlowDot,
      vertexColors: true,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.starPoints = new THREE.Points(starGeo, starMat);
    this.skyGroup.add(this.starPoints);

    // 3. Fractured Abandoned Orbital Megastructure Ring arcing across the upper sky
    const orbitalGrp = new THREE.Group();
    const orbCoreMat = new THREE.MeshBasicMaterial({ color: 0x07111f, transparent: true, opacity: 0.86, fog: false });
    const orbArcA = new THREE.Mesh(new THREE.TorusGeometry(49, 0.82, 8, 64, Math.PI * 1.15), orbCoreMat);
    const orbArcB = new THREE.Mesh(new THREE.TorusGeometry(49, 0.72, 8, 36, Math.PI * 0.55), orbCoreMat);
    orbArcB.rotation.z = Math.PI * 1.24;
    this.orbitalRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const orbTrimA = new THREE.Mesh(new THREE.TorusGeometry(48.1, 0.14, 6, 64, Math.PI * 1.15), this.orbitalRingMat);
    const orbTrimB = new THREE.Mesh(new THREE.TorusGeometry(48.1, 0.12, 6, 36, Math.PI * 0.55), this.orbitalRingMat);
    orbTrimB.rotation.z = Math.PI * 1.24;
    // Faint orbital elevator tether lines anchoring ring to far horizon
    const tetherMat = new THREE.MeshBasicMaterial({ color: 0x0a1728, transparent: true, opacity: 0.5, fog: false });
    const tetherGeo = new THREE.BoxGeometry(0.28, 34, 0.28);
    const tL = new THREE.Mesh(tetherGeo, tetherMat);
    tL.position.set(-28, 22, 0);
    const tR = new THREE.Mesh(tetherGeo, tetherMat);
    tR.position.set(34, 24, 0);
    orbitalGrp.add(orbArcA, orbArcB, orbTrimA, orbTrimB, tL, tR);
    orbitalGrp.position.set(28, -9, -86);
    orbitalGrp.rotation.set(0.32, 0.14, -0.18);
    this.skyGroup.add(orbitalGrp);
    this.legacyTowers.push(orbitalGrp);
    this.bgMachinery.push(orbitalGrp);

    // 4. Luminous full cratered moon + soft radial corona + drifting high-altitude clouds (framed cleanly above skyline!)
    const moonGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshBasicMaterial({
        map: this.textures.moonGlowMap,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    );
    moonGlow.position.set(22, 26.5, -80);
    this.skyGroup.add(moonGlow);
    this.moonObjects.push(moonGlow);

    const moon = new THREE.Mesh(
      new THREE.PlaneGeometry(8.2, 8.2),
      new THREE.MeshBasicMaterial({
        map: this.textures.moonSurfaceMap,
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
        fog: false,
      })
    );
    moon.position.set(22, 26.5, -79);
    this.skyGroup.add(moon);
    this.moonObjects.push(moon);

    this.cloudMat = new THREE.MeshBasicMaterial({
      map: this.textures.cloudWispMap,
      color: 0x7cb0e8,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      fog: false,
    });
    const cloudGeo = new THREE.PlaneGeometry(24, 7.2);
    for (let i = 0; i < 6; i++) {
      const cw = new THREE.Mesh(cloudGeo, this.cloudMat);
      cw.position.set(-18 + i * 20, 22 + (i % 3) * 3.5, -74 + (i % 2) * 3);
      cw.scale.set(0.85 + (i % 3) * 0.32, 0.78 + (i % 2) * 0.22, 1);
      this.skyGroup.add(cw);
      this.cloudWisps.push(cw);
    }

    // 5. FAR LAYER — Colossal Fog-Faded Arcology Monoliths (softly recessed behind mist!)
    this.farCityMat = new THREE.MeshStandardMaterial({
      color: 0x040b16,
      roughness: 0.94,
      metalness: 0.08,
      emissive: 0x07152a,
      emissiveIntensity: 0.35,
      envMapIntensity: 0.2,
    });
    const farBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const farCylGeo = new THREE.CylinderGeometry(0.54, 0.78, 1, 8);
    let seed = 4207;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 16; i++) {
      const fx = -52 + i * 10.5 + (rand() - 0.5) * 3.0;
      // Carve a deliberate sky canyon opening behind the full moon
      const moonGap = Math.abs(fx - 22) < 13 ? 0.56 : 1;
      const fz = -58 - rand() * 18;
      const fw = 6.5 + rand() * 8.5;
      const fh = (18 + rand() * 18) * moonGap;
      const arch = new THREE.Mesh(i % 4 === 2 ? farCylGeo : farBoxGeo, this.farCityMat);
      arch.position.set(fx, fh * 0.5 - 14.5, fz);
      arch.scale.set(fw, fh, fw * 0.75);
      this.skyGroup.add(arch);
      this.legacyTowers.push(arch);
      if (i % 3 === 0 && moonGap === 1) {
        const crown = new THREE.Mesh(farBoxGeo, this.farCityMat);
        crown.position.set(fx, fh - 14.5 + 3.0, fz);
        crown.scale.set(fw * 0.44, 6, fw * 0.44);
        this.skyGroup.add(crown);
        this.legacyTowers.push(crown);
      }
    }

    // 6. MIDGROUND ABANDONED MEGACITY — Clean brutalist setbacks, spires, buttresses & skybridges (NO shiny cone roofs!)
    this.cityMat = new THREE.MeshStandardMaterial({
      color: 0x050c17,
      map: this.textures.cityWindowMapA,
      emissive: 0x3b82f6,
      emissiveMap: this.textures.cityWindowMapA,
      emissiveIntensity: 0.85,
      roughness: 0.78,
      metalness: 0.22,
      envMapIntensity: 0.25,
    });
    this.cityCurtainMat = new THREE.MeshStandardMaterial({
      color: 0x06101e,
      map: this.textures.cityCurtainMapA,
      emissive: 0x38bdf8,
      emissiveMap: this.textures.cityCurtainMapA,
      emissiveIntensity: 0.82,
      roughness: 0.58,
      metalness: 0.36,
      envMapIntensity: 0.3,
    });
    const trimSteelMat = new THREE.MeshStandardMaterial({
      color: 0x07101c,
      metalness: 0.38,
      roughness: 0.72,
      envMapIntensity: 0.25,
    });
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const unitSpire = new THREE.CylinderGeometry(0.05, 0.14, 1, 6);

    this.beaconMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.9,
      fog: false,
    });
    const beaconGeo = new THREE.SphereGeometry(0.18, 6, 6);
    const bridgeStripMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.36,
    });

    const towers: Array<{ x: number; z: number; topY: number; w: number }> = [];
    for (let i = 0; i < 34; i++) {
      const style = i % 5;
      const w = 3.6 + rand() * 4.2;
      const d = 3.2 + rand() * 3.4;
      const x = -48 + i * 4.4 + (rand() - 0.5) * 1.4;
      const z = -26 - rand() * 20;
      // Leave a cinematic framing vista opening around the moon so the skyline frames it!
      const moonVista = Math.abs(x - 16) < 9 ? 0.64 : 1;
      const h = (14 + rand() * 14) * moonVista;
      const baseY = -14.5;
      const mat = style === 1 || style === 3 ? this.cityCurtainMat : this.cityMat;
      const grp = new THREE.Group();
      grp.position.set(x, baseY, z);

      let topY = baseY + h;
      if (style === 0) {
        // Stepped Brutalist Ziggurat Tower + recessed mechanical crown + spire
        const pod = new THREE.Mesh(unitBox, mat);
        pod.scale.set(w * 1.12, h * 0.48, d * 1.1);
        pod.position.y = h * 0.24;
        const mid = new THREE.Mesh(unitBox, mat);
        mid.scale.set(w * 0.78, h * 0.4, d * 0.84);
        mid.position.y = h * 0.48 + h * 0.2;
        const crown = new THREE.Mesh(unitBox, trimSteelMat);
        crown.scale.set(w * 0.46, h * 0.14, d * 0.52);
        crown.position.y = h * 0.88 + h * 0.07;
        const spire = new THREE.Mesh(unitSpire, trimSteelMat);
        spire.scale.set(1, 4.4, 1);
        spire.position.set(w * 0.1, h + 2.2, 0);
        grp.add(pod, mid, crown, spire);
        topY = baseY + h + 4.4;
      } else if (style === 1) {
        // Sleek Stepped Corporate Obelisk with razor parapet fins & lit cornice line
        const shaft = new THREE.Mesh(unitBox, mat);
        shaft.scale.set(w * 0.86, h, d * 0.82);
        shaft.position.y = h * 0.5;
        const upper = new THREE.Mesh(unitBox, mat);
        upper.scale.set(w * 0.58, 3.2, d * 0.62);
        upper.position.set(-w * 0.1, h + 1.6, 0);
        const fin = new THREE.Mesh(unitBox, trimSteelMat);
        fin.scale.set(0.28, 5.2, d * 0.72);
        fin.position.set(w * 0.22, h + 2.6, 0);
        const antenna = new THREE.Mesh(unitSpire, trimSteelMat);
        antenna.scale.set(0.7, 3.2, 0.7);
        antenna.position.set(w * 0.22, h + 6.4, 0);
        grp.add(shaft, upper, fin, antenna);
        topY = baseY + h + 7.6;
      } else if (style === 2) {
        // Industrial Twin-Buttress Tower with rooftop crane boom
        const core = new THREE.Mesh(unitBox, mat);
        core.scale.set(w * 0.72, h, d * 0.85);
        core.position.y = h * 0.5;
        const ribL = new THREE.Mesh(unitBox, trimSteelMat);
        ribL.scale.set(w * 0.18, h * 0.94, d * 0.95);
        ribL.position.set(-w * 0.4, h * 0.47, 0);
        const ribR = new THREE.Mesh(unitBox, trimSteelMat);
        ribR.scale.set(w * 0.18, h * 0.94, d * 0.95);
        ribR.position.set(w * 0.4, h * 0.47, 0);
        const cap = new THREE.Mesh(unitBox, trimSteelMat);
        cap.scale.set(w * 1.04, 0.75, d);
        cap.position.y = h + 0.38;
        const mast = new THREE.Mesh(unitSpire, trimSteelMat);
        mast.scale.set(1.1, 3.8, 1.1);
        mast.position.set(-w * 0.15, h + 2.25, 0);
        const boom = new THREE.Mesh(unitBox, trimSteelMat);
        boom.scale.set(5.8, 0.24, 0.24);
        boom.position.set(1.4, h + 3.8, 0);
        boom.rotation.z = 0.08;
        grp.add(core, ribL, ribR, cap, mast, boom);
        topY = baseY + h + 4.1;
      } else if (style === 3) {
        // Split Twin-Shaft Skyscraper linked by horizontal sky-deck brace
        const left = new THREE.Mesh(unitBox, mat);
        left.scale.set(w * 0.38, h, d * 0.75);
        left.position.set(-w * 0.26, h * 0.5, 0);
        const right = new THREE.Mesh(unitBox, mat);
        right.scale.set(w * 0.38, h * 0.82, d * 0.75);
        right.position.set(w * 0.26, h * 0.41, 0);
        const deck = new THREE.Mesh(unitBox, trimSteelMat);
        deck.scale.set(w * 0.94, 0.95, d * 0.82);
        deck.position.set(0, h * 0.68, 0);
        grp.add(left, right, deck);
        topY = baseY + h;
      } else {
        // Cantilevered brutalist server block with rooftop HVAC penthouse
        const main = new THREE.Mesh(unitBox, mat);
        main.scale.set(w, h * 0.84, d);
        main.position.y = h * 0.42;
        const overhang = new THREE.Mesh(unitBox, trimSteelMat);
        overhang.scale.set(w * 1.16, h * 0.16, d * 1.06);
        overhang.position.set(w * 0.06, h * 0.88, 0);
        const hvac = new THREE.Mesh(unitBox, trimSteelMat);
        hvac.scale.set(w * 0.42, 1.35, d * 0.52);
        hvac.position.set(-w * 0.18, h * 0.96 + 0.68, 0);
        grp.add(main, overhang, hvac);
        topY = baseY + h * 0.96 + 1.35;
      }

      this.midCityGroup.add(grp);
      this.legacyTowers.push(grp);
      towers.push({ x, z, topY, w });

      if (topY > 6 && this.beacons.length < 18) {
        const b = new THREE.Mesh(beaconGeo, this.beaconMat);
        b.position.set(x, topY + 0.25, z);
        this.midCityGroup.add(b);
        this.legacyTowers.push(b);
        this.beacons.push(b);
      }
    }

    // Elevated Truss Skybridges connecting neighboring midground skyscrapers
    for (let i = 1; i < towers.length; i++) {
      const a = towers[i - 1];
      const b = towers[i];
      if (i % 3 === 0 && Math.abs(a.z - b.z) < 14) {
        const dist = Math.hypot(b.x - a.x, b.z - a.z);
        if (dist > 3.5 && dist < 18) {
          const bridgeY = Math.min(a.topY, b.topY) - 5.2 - (i % 2) * 2.8;
          if (bridgeY > -2) {
            const bg = new THREE.Group();
            const deck = new THREE.Mesh(new THREE.BoxGeometry(dist, 0.56, 0.96), trimSteelMat);
            const roof = new THREE.Mesh(new THREE.BoxGeometry(dist, 0.24, 0.88), trimSteelMat);
            roof.position.y = 1.05;
            const rail = new THREE.Mesh(new THREE.BoxGeometry(dist, 0.11, 1.06), bridgeStripMat);
            rail.position.y = -0.22;
            bg.add(deck, roof, rail);
            const strutCount = Math.max(2, Math.floor(dist / 3.2));
            const sGeo = new THREE.BoxGeometry(0.14, 1.35, 0.14);
            for (let si = 0; si < strutCount; si++) {
              const sx = -dist * 0.42 + (si / Math.max(1, strutCount - 1)) * dist * 0.84;
              const strut = new THREE.Mesh(sGeo, trimSteelMat);
              strut.position.set(sx, 0.48, 0.44);
              strut.rotation.z = si % 2 === 0 ? 0.55 : -0.55;
              bg.add(strut);
            }
            bg.position.set((a.x + b.x) * 0.5, bridgeY, (a.z + b.z) * 0.5);
            bg.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
            this.midCityGroup.add(bg);
            this.legacyTowers.push(bg);
          }
        }
      }
    }

    // 7. NEAR-BACKGROUND INDUSTRIAL LAYER — Shadowy Pylons, Conduit Pipes, Mounted Vent Fans & Looped Cables
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0x050c16,
      metalness: 0.42,
      roughness: 0.72,
      envMapIntensity: 0.25,
    });
    const fanBladeGeo = new THREE.BoxGeometry(0.3, 2.8, 0.1);
    const fanRimGeo = new THREE.TorusGeometry(1.65, 0.2, 8, 24);
    const pylonXs = [-14, 2, 34, 58, 84, 112];
    for (let i = 0; i < pylonXs.length; i++) {
      const px = pylonXs[i];
      const pz = -15.5 - (i % 2) * 3.0;
      const pyGroup = new THREE.Group();
      pyGroup.position.set(px, 0, pz);

      const col = new THREE.Mesh(new THREE.BoxGeometry(1.15, 42, 1.1), pylonMat);
      col.position.y = 8;
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 40, 8), pylonMat);
      pipe.position.set(0.85, 8, 0.25);
      // Mounting crossbar arm connecting pylon solidly to exhaust housing
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.32, 0.32), pylonMat);
      arm.position.set(1.5, 6.2 + (i % 2) * 3.2, -0.35);
      pyGroup.add(col, pipe, arm);

      const housing = new THREE.Group();
      housing.position.set(2.2, 6.2 + (i % 2) * 3.2, -0.45);
      const rim = new THREE.Mesh(fanRimGeo, pylonMat);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 8).rotateX(Math.PI * 0.5), pylonMat);
      housing.add(rim, hub);
      const turbine = new THREE.Group();
      for (let bi = 0; bi < 3; bi++) {
        const blade = new THREE.Mesh(fanBladeGeo, pylonMat);
        blade.rotation.z = (bi * Math.PI) / 3;
        turbine.add(blade);
      }
      housing.add(turbine);
      pyGroup.add(housing);
      this.bgMachinery.push(turbine);

      if (i < pylonXs.length - 1) {
        const span = pylonXs[i + 1] - px;
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= 10; s++) {
          const t = s / 10;
          pts.push(new THREE.Vector3(t * span, 15.2 - Math.sin(t * Math.PI) * 3.0, 0.2));
        }
        const cableGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const cable = new THREE.Line(
          cableGeo,
          new THREE.LineBasicMaterial({ color: 0x0d1a2c, transparent: true, opacity: 0.72 })
        );
        pyGroup.add(cable);
      }

      this.nearBgGroup.add(pyGroup);
    }

    // 8. FOREGROUND PARALLAX FRAMING (subtle overhead cable catenaries ONLY — zero vertical view blockers!)
    for (let i = 0; i < 4; i++) {
      const fx = -16 + i * 34;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 10; s++) {
        const t = s / 10;
        pts.push(new THREE.Vector3(fx + t * 34, 19.6 - Math.sin(t * Math.PI) * 1.15, 7.2));
      }
      const cLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x03070e, transparent: true, opacity: 0.72, fog: false })
      );
      this.fgParallaxGroup.add(cLine);
    }

    // 9. Sweeping Diagonal Volumetric Moonlight Shafts slicing through the rain
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.textures.lightShaftMap,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      });
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(14 + (i % 2) * 5, 64), mat);
      shaft.position.set(-10 + i * 27, 17, -22 - (i % 2) * 8);
      shaft.rotation.z = -0.34 + (i % 2) * 0.08;
      this.midCityGroup.add(shaft);
      this.shaftMats.push(mat);
    }

    // 10. Sleek Aerial Transit Craft with glowing headlight/taillight streaks (replaces plain gray dashes!)
    const podCount = 14;
    const podGeo = new THREE.BoxGeometry(0.95, 0.14, 0.24);
    const podMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd });
    this.transitPods = new THREE.InstancedMesh(podGeo, podMat, podCount);
    this.transitPods.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.transitPods.frustumCulled = false;

    const trailGeo = new THREE.BoxGeometry(2.6, 0.055, 0.1);
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.transitTrails = new THREE.InstancedMesh(trailGeo, trailMat, podCount);
    this.transitTrails.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.transitTrails.frustumCulled = false;

    for (let i = 0; i < podCount; i++) {
      this.transitMeta.push({
        x: -36 + Math.random() * 140,
        y: 4 + Math.random() * 19,
        z: -24 - Math.random() * 20,
        speed: (Math.random() > 0.5 ? 1 : -1) * (2.6 + Math.random() * 4.4),
        scale: 0.65 + Math.random() * 0.72,
      });
    }
    this.midCityGroup.add(this.transitPods);
    this.midCityGroup.add(this.transitTrails);

    // 11. Atmospheric Horizon Mist Band separating foreground platforms from skyline
    this.horizonMistMat = new THREE.MeshBasicMaterial({
      map: this.textures.horizonMistMap,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      fog: false,
    });
    this.horizonMist = new THREE.Mesh(new THREE.PlaneGeometry(240, 34), this.horizonMistMat);
    this.horizonMist.position.set(36, 4.8, -22);
    this.skyGroup.add(this.horizonMist);

    // Shared sprite material for grounded industrial bulkhead lamp halos
    this.lampHaloMat = new THREE.SpriteMaterial({
      map: this.textures.softGlowDot,
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Razor-sharp Crimson World-Rupture Void Fractures (blazing open ONLY in NULL dimension!)
    this.nullRifts = new THREE.Group();
    this.nullRiftMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    for (let i = 0; i < 6; i++) {
      const shape = new THREE.BufferGeometry();
      const verts = new Float32Array([
        0.0, -15, 0,  -0.18, -7, 0,   0.18, -7, 0,
        -0.18, -7, 0,  0.34, 0, 0,    0.18, -7, 0,
        -0.18, -7, 0,  0.05, 0, 0,    0.34, 0, 0,
        0.05, 0, 0,   -0.28, 7, 0,    0.34, 0, 0,
        -0.28, 7, 0,   0.04, 15, 0,   0.02, 7, 0,
        0.18, -2, 0,   1.4, 2.2, 0,   0.26, -1.6, 0,
        -0.2, 4, 0,   -1.3, 8.1, 0,  -0.12, 4.4, 0,
      ]);
      shape.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      const rift = new THREE.Mesh(shape, this.nullRiftMat);
      rift.position.set(-12 + i * 21, 14 + (i % 2) * 3, -27 - (i % 3) * 8);
      rift.rotation.z = (i % 2 === 0 ? 1 : -1) * (0.12 + (i % 3) * 0.08);
      rift.scale.set(1.1 + (i % 2) * 0.35, 1.0, 1);
      this.nullRifts.add(rift);
    }
    this.skyGroup.add(this.nullRifts);

    // Floating Corrupted Obsidian/Crimson Crystal Splinters (rising upward in NULL!)
    const shardCount = this.isSoftwareGl ? 22 : 40;
    const shardGeo = new THREE.OctahedronGeometry(0.32, 0);
    shardGeo.scale(0.55, 2.2, 0.55);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x16030a,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.8,
      metalness: 0.9,
      roughness: 0.16,
    });
    this.nullShards = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
    this.nullShards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.nullShards.frustumCulled = false;
    this.nullShards.visible = false;
    for (let i = 0; i < shardCount; i++) {
      this.nullShardMeta.push({
        x: -20 + Math.random() * 140,
        y: Math.random() * 28,
        z: -14 + Math.random() * 12,
        speed: 0.8 + Math.random() * 1.9,
        rot: Math.random() * Math.PI,
        scale: 0.55 + Math.random() * 1.15,
      });
    }
    this.skyGroup.add(this.nullShards);

    // Soft floating atmospheric night dust / bokeh particles
    const dustCount = this.isSoftwareGl ? 56 : 110;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = -25 + Math.random() * 145;
      dustPos[i * 3 + 1] = Math.random() * 34;
      dustPos[i * 3 + 2] = -6 + Math.random() * 10;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0x93c5fd,
      size: 0.38,
      map: this.textures.softGlowDot,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.skyGroup.add(this.dustPoints);

    // 3D Slanted Cinematic Rain System (pooled LineSegments — freezes on FRZ, reverses on REW!)
    const rainCount = this.isSoftwareGl ? 150 : 260;
    this.rainPos = new Float32Array(rainCount * 6);
    this.rainSpeeds = new Float32Array(rainCount);
    for (let i = 0; i < rainCount; i++) {
      const rx = -18 + Math.random() * 68;
      const ry = Math.random() * 34;
      const rz = -5 + Math.random() * 16;
      const len = 0.8 + Math.random() * 0.9;
      this.rainSpeeds[i] = 18 + Math.random() * 12;
      this.rainPos[i * 6] = rx;
      this.rainPos[i * 6 + 1] = ry;
      this.rainPos[i * 6 + 2] = rz;
      this.rainPos[i * 6 + 3] = rx - len * 0.22;
      this.rainPos[i * 6 + 4] = ry - len;
      this.rainPos[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

    // Pooled Rain Splash Rings hitting wet platform top decks!
    const splashCount = this.isSoftwareGl ? 18 : 28;
    const splashGeo = new THREE.PlaneGeometry(0.55, 0.55);
    splashGeo.rotateX(-Math.PI * 0.5);
    const splashMat = new THREE.MeshBasicMaterial({
      map: this.textures.splashRingMap,
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.splashMesh = new THREE.InstancedMesh(splashGeo, splashMat, splashCount);
    this.splashMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.splashMesh.frustumCulled = false;
    this.splashMesh.count = 0;
    for (let i = 0; i < splashCount; i++) {
      this.splashMeta.push({ x: 0, y: 0, age: Math.random() * 0.45, life: 0.36 + Math.random() * 0.22, active: false });
    }
    this.scene.add(this.splashMesh);

    // Animated Electrical Arcs / Lightning Bolts crackling near megastructures
    const arcSegs = 12;
    this.arcPos = new Float32Array(arcSegs * 6);
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(this.arcPos, 3));
    this.arcMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.arcLines = new THREE.LineSegments(arcGeo, this.arcMat);
    this.arcLines.frustumCulled = false;
    this.scene.add(this.arcLines);
  }

  private toX(px: number): number {
    return px * WORLD_SCALE;
  }

  private toY(py: number): number {
    return (this.worldH - py) * WORLD_SCALE;
  }

  /**
   * Dedicated, biome-aware 2.5D midground & foreground architectural layers that sit strictly
   * BELOW hero focal landmarks so they bridge painted matte backdrops and 3D gameplay slabs
   * with genuine spatial parallax separation instead of floating boxes on a flat painting.
   */
  private buildLayeredDepthArchitecture(): void {
    // 1. Far aerial-perspective haze veil between matte sky (z=-56) and 3D midground (z=-17)
    this.farVeilMat = new THREE.MeshBasicMaterial({
      map: this.textures.horizonMistMap,
      color: 0x1a4269,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      fog: false,
    });
    const farVeil = new THREE.Mesh(new THREE.PlaneGeometry(240, 26), this.farVeilMat);
    farVeil.position.set(42, -3.5, -34);
    this.depthMidGroup.add(farVeil);

    // 2. Low-horizon 3D box-girder viaducts, concrete bridge piers & illuminated service catwalks (z = -17..-10.5)
    this.midArchMat = new THREE.MeshStandardMaterial({
      color: 0x0c192b,
      map: this.textures.concreteColor,
      roughnessMap: this.textures.concreteRoughness,
      metalness: 0.22,
      roughness: 0.82,
      envMapIntensity: 0.35,
    });
    this.midArchTrimMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.62,
    });

    const deckSpanGeo = new THREE.BoxGeometry(28, 0.85, 2.2);
    const trussRailGeo = new THREE.BoxGeometry(28, 0.16, 0.3);
    const pierGeo = new THREE.BoxGeometry(2.1, 24, 2.6);
    const pierCapGeo = new THREE.BoxGeometry(3.2, 0.72, 3.2);
    const lampStripGeo = new THREE.BoxGeometry(2.2, 0.08, 0.14);

    // Back viaduct span (deeper layer, z = -17.5, y = 0.2)
    for (let i = -1; i <= 4; i++) {
      const x = i * 26;
      const g = new THREE.Group();
      g.position.set(x, -1.5 + (i % 2) * 1.4, -17.5);
      const deck = new THREE.Mesh(deckSpanGeo, this.midArchMat);
      const rail = new THREE.Mesh(trussRailGeo, this.midArchMat);
      rail.position.set(0, -1.1, 0.8);
      const pier = new THREE.Mesh(pierGeo, this.midArchMat);
      pier.position.set(-12, -12.4, -0.2);
      const cap = new THREE.Mesh(pierCapGeo, this.midArchMat);
      cap.position.set(-12, -0.6, -0.2);
      g.add(deck, rail, pier, cap);

      // Subtle repeating illuminated maintenance bay markers along the viaduct deck
      for (let li = -1; li <= 1; li++) {
        const bulb = new THREE.Mesh(lampStripGeo, this.midArchTrimMat);
        bulb.position.set(li * 8.2, 0.48, 1.12);
        g.add(bulb);
      }
      this.depthMidGroup.add(g);
    }

    // Closer suspended industrial catwalk & angled support struts (z = -10.8, y = -3.8)
    const pipeGeo = new THREE.CylinderGeometry(0.18, 0.18, 28, 6);
    pipeGeo.rotateZ(Math.PI * 0.5);
    const midPierGeo = new THREE.BoxGeometry(1.15, 22, 1.4);
    for (let i = -1; i <= 5; i++) {
      const x = i * 22 + 9;
      const g = new THREE.Group();
      g.position.set(x, -4.6 + ((i + 2) % 3) * 0.9, -10.8);
      const walkway = new THREE.Mesh(new THREE.BoxGeometry(22, 0.42, 1.6), this.midArchMat);
      const pipeA = new THREE.Mesh(pipeGeo, this.midArchMat);
      pipeA.position.set(0, -0.75, 0.45);
      const strut = new THREE.Mesh(midPierGeo, this.midArchMat);
      strut.position.set(0, -11.2, 0);
      const sideEdge = new THREE.Mesh(new THREE.BoxGeometry(22, 0.06, 0.1), this.midArchTrimMat);
      sideEdge.position.set(0, 0.24, 0.82);
      g.add(walkway, pipeA, strut, sideEdge);
      this.depthMidGroup.add(g);
    }

    // Midground chasm mist curtain separating viaducts (z=-10.8) from gameplay slabs (z=0)
    this.midMistMat = new THREE.MeshBasicMaterial({
      map: this.textures.horizonMistMap,
      color: 0x1a4269,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      fog: false,
    });
    const midMist = new THREE.Mesh(new THREE.PlaneGeometry(240, 18), this.midMistMat);
    midMist.position.set(42, -5.8, -6.4);
    this.depthMidGroup.add(midMist);

    // 3. Tasteful lower-margin FOREGROUND parallax silhouette framing (z = +7.8..+8.4, never obscures gameplay!)
    const foreMat = new THREE.MeshBasicMaterial({
      color: 0x03070e,
      transparent: true,
      opacity: 0.88,
      fog: false,
    });
    const forePipeGeo = new THREE.CylinderGeometry(0.14, 0.14, 14, 6);
    forePipeGeo.rotateZ(Math.PI * 0.5);
    const foreBraceGeo = new THREE.BoxGeometry(0.55, 6.2, 0.55);
    for (let i = 0; i < 6; i++) {
      const fx = i * 32 - 8;
      const fg = new THREE.Group();
      fg.position.set(fx, -1.8, 7.9 + (i % 2) * 0.45);
      // Angled low corner girder stub & horizontal bottom utility conduit
      const brace = new THREE.Mesh(foreBraceGeo, foreMat);
      brace.position.set(0, -1.8, 0);
      brace.rotation.z = i % 2 === 0 ? -0.42 : 0.42;
      const pipe = new THREE.Mesh(forePipeGeo, foreMat);
      pipe.position.set(5.5, -2.55, 0.1);
      fg.add(brace, pipe);
      this.depthForeGroup.add(fg);
    }
  }

  /** Fast zero-GC downward ground lookup for projecting contact shadows beneath Runner & crates */
  private findGroundYBelow(
    wx: number,
    wy: number,
    halfW: number,
    maxDrop: number,
    state: Render3DState
  ): number | null {
    let bestY: number | null = null;
    for (let i = 0; i < state.level.platforms.length; i++) {
      const p = state.level.platforms[i];
      if (!isPhaseActive(p.phase ?? 'both', state.dimension)) continue;
      if (this.crumbleCache.get(p.id)?.state === 'broken') continue;
      const pLeft = this.toX(p.x);
      const pRight = this.toX(p.x + p.w);
      if (wx + halfW < pLeft || wx - halfW > pRight) continue;
      const topY = this.toY(p.y);
      if (topY <= wy + 0.18 && topY >= wy - maxDrop) {
        if (bestY === null || topY > bestY) bestY = topY;
      }
    }
    for (let i = 0; i < state.movingPlatforms.length; i++) {
      const mp = state.movingPlatforms[i];
      if (!isPhaseActive(mp.def.phase, state.dimension)) continue;
      const pLeft = this.toX(mp.x);
      const pRight = this.toX(mp.x + mp.def.w);
      if (wx + halfW < pLeft || wx - halfW > pRight) continue;
      const topY = this.toY(mp.y);
      if (topY <= wy + 0.18 && topY >= wy - maxDrop) {
        if (bestY === null || topY > bestY) bestY = topY;
      }
    }
    return bestY;
  }

  private clearLevelMeshes(): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    const texs = new Set<THREE.Texture>();
    this.levelGroup.traverse((obj) => {
      const meshLike = obj as THREE.Mesh & THREE.Line & THREE.Sprite;
      if (meshLike.isMesh || meshLike.isLine) {
        if (meshLike.geometry) geos.add(meshLike.geometry);
        if (Array.isArray(meshLike.material)) {
          meshLike.material.forEach((m) => mats.add(m));
        } else if (meshLike.material) {
          mats.add(meshLike.material);
        }
      } else if (meshLike.isSprite && meshLike.material) {
        mats.add(meshLike.material);
        if (meshLike.material.map) texs.add(meshLike.material.map);
      }
    });
    texs.forEach((t) => t.dispose());
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    this.levelGroup.clear();
    this.platforms = [];
    this.movingMeshes = [];
    this.hazardMeshes = [];
    this.rechargeMeshes = [];
    this.doorMeshes = [];
    this.switchMeshes = [];
    this.fragmentMeshes = [];
    this.checkpointMeshes = [];
    this.observerRigs = [];
    this.crateMeshes = [];
    this.hintSprites = [];
    this.gravityZoneMeshes = [];
    this.portalObj = null;
    this.bossRig = null;
    this.prevBossActive = false;
    this.prevBossPhase = 1;
    this.prevBossHp = 4;
    this.bossShockTimer = 0;
    this.prevIsTitleScreen = null;
    this.splashTargets = [];
  }

  private buildLevel(level: LevelDef): void {
    this.clearLevelMeshes();
    this.builtLevelId = level.id;
    this.worldH = level.worldHeight;
    this.camInitialized = false;
    this.currentTheme = getLevelVisualTheme(level.id);
    if (this.biomeWorlds) {
      this.biomeWorlds.setActiveBiome(level.id);
    }

    // 1. Static & crumble platforms + architectural detailing & environmental storytelling props
    for (const p of level.platforms) {
      const phase = p.phase ?? 'both';
      const w = p.w * WORLD_SCALE;
      const h = p.h * WORLD_SCALE;
      const cx = this.toX(p.x + p.w * 0.5);
      const cy = this.toY(p.y + p.h * 0.5);

      const group = new THREE.Group();
      group.position.set(cx, cy, 0);

      const isGlass = p.kind === 'glass';
      const isBridge = p.kind === 'bridge';
      const isPhase = phase === 'A' || phase === 'B' || isGlass;
      const isCrumble = p.kind === 'crumble';
      const isNullCorrupt = phase === 'B';
      const useConcrete =
        !isBridge &&
        !isGlass &&
        !isNullCorrupt &&
        !isCrumble &&
        (this.currentTheme.primaryMaterial === 'concrete' || h >= 4.0);

      const isTallWall = h >= 6.0 && w <= 4.5 && !isGlass && !isNullCorrupt && !isCrumble && !isPhase;
      const baseColor = isCrumble
        ? 0x453122
        : isNullCorrupt
          ? 0xffffff
          : isGlass
            ? 0x7dd3fc
            : phase === 'A'
              ? 0x1a4668
              : isTallWall
                ? new THREE.Color(this.currentTheme.platformBodyHex).multiplyScalar(0.58).getHex()
                : this.currentTheme.platformBodyHex;
      const trimColor = isCrumble
        ? 0xf59e0b
        : isNullCorrupt
          ? 0xfb7185
          : phase === 'A'
            ? 0x38bdf8
            : this.currentTheme.platformTrimHex;

      const bodyGeo = new THREE.BoxGeometry(w, h, SLAB_DEPTH);
      scaleBoxUVs(bodyGeo, w, h, SLAB_DEPTH, useConcrete ? 4.8 : 4.2);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        map: isGlass
          ? this.textures.glassGridMap
          : isNullCorrupt
            ? this.textures.corruptFractureMap
            : useConcrete
              ? this.textures.concreteColor
              : this.textures.panelColorA,
        normalMap: isGlass ? null : this.textures.panelNormal,
        normalScale: useConcrete ? new THREE.Vector2(0.45, 0.45) : new THREE.Vector2(0.95, 0.95),
        roughnessMap: isGlass
          ? null
          : useConcrete
            ? this.textures.concreteRoughness
            : this.textures.panelRoughness,
        emissive: isNullCorrupt ? 0xf43f5e : 0x000000,
        emissiveMap: isNullCorrupt ? this.textures.corruptFractureMap : null,
        emissiveIntensity: isNullCorrupt ? 0.85 : 0,
        roughness: isGlass ? 0.12 : useConcrete ? 0.88 : isPhase ? 0.34 : 0.42,
        metalness: isGlass ? 0.65 : useConcrete ? 0.08 : isPhase ? 0.68 : 0.72,
        envMapIntensity: isGlass ? 1.9 : useConcrete ? 0.34 : 1.15,
        transparent: isPhase || isCrumble,
        opacity: isGlass ? 0.72 : 1,
      });
      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      bodyMesh.castShadow = !isPhase;
      bodyMesh.receiveShadow = true;
      group.add(bodyMesh);

      const decoGroup = new THREE.Group();
      group.add(decoGroup);

      // Register wet top deck surface for rain splash rings
      if (!isPhase && !isCrumble && w >= 2.2) {
        this.splashTargets.push({ minX: cx - w * 0.45, maxX: cx + w * 0.45, y: cy + h * 0.5 + 0.04 });
      }

      // Overhanging cantilevered dark wet-slate walkway deck (creates real top-vs-front volume!)
      const overhangX = isPhase || w < 1.8 ? 0.08 : 0.28;
      const capH = Math.min(0.24, Math.max(0.14, h * 0.36));
      const capGeo = new THREE.BoxGeometry(w + overhangX, capH, SLAB_DEPTH + 0.36);
      scaleBoxUVs(capGeo, w + overhangX, capH, SLAB_DEPTH + 0.36, 3.6);
      const capColor = isCrumble
        ? 0x3b2618
        : isNullCorrupt
          ? 0x2c101e
          : isGlass
            ? 0x1b4564
            : new THREE.Color(this.currentTheme.platformDeckHex).multiplyScalar(useConcrete ? 0.52 : 0.62).getHex();
      const capMat = new THREE.MeshStandardMaterial({
        color: capColor,
        map: isNullCorrupt
          ? this.textures.panelTopDeckB
          : useConcrete
            ? this.textures.concreteColor
            : this.textures.panelTopDeckA,
        normalMap: isGlass ? null : this.textures.panelNormal,
        normalScale: useConcrete ? new THREE.Vector2(0.32, 0.32) : new THREE.Vector2(0.55, 0.55),
        roughnessMap: useConcrete ? this.textures.concreteRoughness : this.textures.panelRoughness,
        roughness: isGlass ? 0.2 : useConcrete ? 0.54 : 0.36,
        metalness: isGlass ? 0.72 : useConcrete ? 0.18 : 0.58,
        envMapIntensity: isGlass ? 1.4 : useConcrete ? 0.55 : 0.95,
      });
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = h * 0.5 - capH * 0.38;
      cap.receiveShadow = true;
      decoGroup.add(cap);

      // Baked Ambient Occlusion shadow band tucked directly underneath cantilevered deck overhang
      if (!isGlass && h >= 0.9) {
        const aoH = Math.min(0.85, h * 0.55);
        const aoMat = new THREE.MeshBasicMaterial({
          map: this.textures.aoStripMap,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        });
        const aoBand = new THREE.Mesh(new THREE.PlaneGeometry(w, aoH), aoMat);
        aoBand.position.set(0, h * 0.5 - capH * 0.85 - aoH * 0.5, SLAB_DEPTH * 0.5 + 0.015);
        decoGroup.add(aoBand);
      }

      // Crisp integrated edge illumination rail tucked beneath cantilevered overhang lip
      const lipH = Math.min(0.068, h * 0.24);
      const trimGeo = new THREE.BoxGeometry(w + overhangX - 0.04, lipH, 0.08);
      const trimMat = new THREE.MeshStandardMaterial({
        color: trimColor,
        emissive: trimColor,
        emissiveIntensity: isPhase || isCrumble ? 1.45 : 0.92,
        roughness: 0.16,
      });
      const frontLip = new THREE.Mesh(trimGeo, trimMat);
      frontLip.position.set(0, h * 0.5 - capH * 0.22, (SLAB_DEPTH + 0.36) * 0.5 + 0.015);
      decoGroup.add(frontLip);

      // 3D steel armor side-edge cheek plates visible on left/right platform ends during parallax
      if (!isGlass && h >= 0.65 && w >= 1.6) {
        const cheekMat = new THREE.MeshStandardMaterial({
          color: 0x0e1826,
          metalness: 0.78,
          roughness: 0.34,
          envMapIntensity: 1.0,
        });
        const cheekGeo = new THREE.BoxGeometry(0.14, Math.min(h * 0.92, h), SLAB_DEPTH * 0.94);
        const cL = new THREE.Mesh(cheekGeo, cheekMat);
        cL.position.set(-w * 0.5 - 0.04, -0.02, 0);
        const cR = new THREE.Mesh(cheekGeo, cheekMat);
        cR.position.set(w * 0.5 + 0.04, -0.02, 0);
        decoGroup.add(cL, cR);
      }

      // Architectural structural pilasters, chasm foundation piers & grounded storytelling props
      if (!isPhase && !isCrumble && w >= 4.0) {
        const structMat = new THREE.MeshStandardMaterial({
          color: 0x0d1726,
          metalness: 0.82,
          roughness: 0.34,
          envMapIntensity: 0.9,
        });
        const pilasterCount = Math.max(2, Math.floor(w / 5.4));
        const pGeo = new THREE.BoxGeometry(0.32, Math.max(0.4, h - capH * 0.8), 0.28);
        for (let pi = 0; pi <= pilasterCount; pi++) {
          const pxOff = -w * 0.45 + (w * 0.9 * pi) / pilasterCount;
          const pilaster = new THREE.Mesh(pGeo, structMat);
          pilaster.position.set(pxOff, -capH * 0.4, SLAB_DEPTH * 0.5 + 0.06);
          decoGroup.add(pilaster);
        }

        // Grounded storytelling props along the rear edge (z = -1.18, never collides with gameplay!)
        if (h >= 2.2 && w >= 8.0) {
          // Industrial bulkhead lamp post casting downward volumetric light cone + deck pool
          const lampX = -w * 0.28;
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 3.3, 6), structMat);
          pole.position.set(lampX, h * 0.5 + 1.65, -1.28);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.09, 0.14), structMat);
          arm.position.set(lampX + 0.32, h * 0.5 + 3.24, -1.28);
          const bulb = new THREE.Mesh(
            new THREE.BoxGeometry(0.34, 0.07, 0.16),
            new THREE.MeshBasicMaterial({ color: this.currentTheme.lampHaloHex })
          );
          bulb.position.set(lampX + 0.5, h * 0.5 + 3.16, -1.28);
          decoGroup.add(pole, arm, bulb);

          if (this.lampHaloMat) {
            const halo = new THREE.Sprite(this.lampHaloMat);
            halo.scale.set(3.2, 3.2, 1);
            halo.position.set(lampX + 0.5, h * 0.5 + 3.05, -1.2);
            decoGroup.add(halo);
          }

          // Volumetric light cone spilling down onto the platform surface
          const cone = new THREE.Mesh(
            new THREE.PlaneGeometry(3.4, 3.25),
            new THREE.MeshBasicMaterial({
              map: this.textures.lightConeMap,
              color: this.currentTheme.lampHaloHex,
              transparent: true,
              opacity: 0.22,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
              side: THREE.DoubleSide,
            })
          );
          cone.position.set(lampX + 0.5, h * 0.5 + 1.56, -1.16);
          decoGroup.add(cone);

          // Soft pool of illuminated wetness on the deck directly below the streetlamp
          const pool = new THREE.Mesh(
            new THREE.PlaneGeometry(4.2, 2.4),
            new THREE.MeshBasicMaterial({
              map: this.textures.softGlowDot,
              color: this.currentTheme.lampHaloHex,
              transparent: true,
              opacity: 0.2,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            })
          );
          pool.rotation.x = -Math.PI / 2;
          pool.position.set(lampX + 0.5, h * 0.5 + 0.045, -0.58);
          decoGroup.add(pool);

          // Low weathered rooftop vent box / abandoned relay cabinet with grounded AO base
          const ventX = w * 0.24;
          const vent = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.78, 0.72), structMat);
          vent.position.set(ventX, h * 0.5 + 0.39, -1.28);
          const ventAo = new THREE.Mesh(
            new THREE.PlaneGeometry(2.1, 1.5),
            new THREE.MeshBasicMaterial({
              map: this.textures.contactShadowMap,
              transparent: true,
              opacity: 0.78,
              depthWrite: false,
            })
          );
          ventAo.rotation.x = -Math.PI / 2;
          ventAo.position.set(ventX, h * 0.5 + 0.032, -1.26);
          decoGroup.add(vent, ventAo);
        }
        if (w >= 11.0 && h >= 1.8) {
          // Tall telemetry antenna mast near slab edge
          const antX = -w * 0.44;
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.08, 4.8, 6), structMat);
          mast.position.set(antX, h * 0.5 + 2.4, -1.26);
          const cross = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.055, 0.055), structMat);
          cross.position.set(antX, h * 0.5 + 4.05, -1.26);
          const tip = new THREE.Mesh(
            new THREE.SphereGeometry(0.085, 6, 6),
            new THREE.MeshBasicMaterial({ color: 0xf43f5e })
          );
          tip.position.set(antX, h * 0.5 + 4.85, -1.26);
          decoGroup.add(mast, cross, tip);
        }
      }

      // Deep abyssal concrete foundation piers on wide floating platforms so worlds feel anchored & massive
      if (!isPhase && !isCrumble && w >= 6.2 && h <= 3.0 && cy > 0.5 && cy < 11) {
        const pierH = 18;
        const pierMat = new THREE.MeshStandardMaterial({
          color: this.currentTheme.midArchHex,
          map: this.textures.concreteColor,
          roughness: 0.9,
          metalness: 0.1,
        });
        const pierGeo = new THREE.BoxGeometry(1.15, pierH, 1.5);
        for (const sx of [-1, 1]) {
          const pier = new THREE.Mesh(pierGeo, pierMat);
          pier.position.set(sx * w * 0.34, -h * 0.5 - pierH * 0.5 - 0.12, -0.55);
          decoGroup.add(pier);
        }
      }

      // Industrial warning chevron stripe on crumbling / unstable platforms
      if (isCrumble) {
        const chevGeo = new THREE.PlaneGeometry(w, 0.24);
        const chevMat = new THREE.MeshBasicMaterial({
          map: this.textures.hazardChevronMap,
          transparent: true,
          opacity: 0.92,
        });
        const chev = new THREE.Mesh(chevGeo, chevMat);
        chev.position.set(0, h * 0.5 - capH * 0.92 - 0.08, SLAB_DEPTH * 0.5 + 0.03);
        decoGroup.add(chev);
      }

      // Under-deck industrial steel girder truss + diagonal cross-braces + hanging cables on floating slabs
      if (!isPhase && w >= 3.8 && h <= 3.2) {
        const trussH = 0.78;
        const trussMat = new THREE.MeshStandardMaterial({
          color: 0x0b1420,
          metalness: 0.84,
          roughness: 0.34,
        });
        const beam = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95, 0.18, 0.48), trussMat);
        beam.position.set(0, -h * 0.5 - trussH * 0.78, 0.26);
        decoGroup.add(beam);
        const struts = Math.max(2, Math.floor(w / 2.8));
        for (let s = 0; s <= struts; s++) {
          const sx = -w * 0.44 + (w * 0.88 * s) / struts;
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, trussH, 0.32), trussMat);
          post.position.set(sx, -h * 0.5 - trussH * 0.38, 0.26);
          decoGroup.add(post);
          if (s < struts) {
            const nx = -w * 0.44 + (w * 0.88 * (s + 1)) / struts;
            const spanX = nx - sx;
            const diagLen = Math.hypot(spanX, trussH * 0.76);
            const diag = new THREE.Mesh(new THREE.BoxGeometry(diagLen, 0.075, 0.15), trussMat);
            diag.position.set((sx + nx) * 0.5, -h * 0.5 - trussH * 0.42, 0.26);
            diag.rotation.z = Math.atan2(trussH * 0.76, spanX) * (s % 2 === 0 ? 1 : -1);
            decoGroup.add(diag);
          }
        }
        // Subtle hanging conduit cable loop beneath slab
        const cPts: THREE.Vector3[] = [];
        for (let ci = 0; ci <= 8; ci++) {
          const ct = ci / 8;
          cPts.push(new THREE.Vector3(-w * 0.36 + ct * w * 0.72, -h * 0.5 - trussH * 0.8 - Math.sin(ct * Math.PI) * 0.78, 0.12));
        }
        const cable = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(cPts),
          new THREE.LineBasicMaterial({ color: 0x0e1d2e, transparent: true, opacity: 0.76 })
        );
        decoGroup.add(cable);
      }

      // Blueprint wireframe shown when inactive dimension or broken crumble
      const edgesGeo = new THREE.EdgesGeometry(bodyGeo);
      const wire = new THREE.LineSegments(
        edgesGeo,
        new THREE.LineBasicMaterial({
          color: isCrumble ? 0xf59e0b : phase === 'B' ? 0xfb7185 : 0x38bdf8,
          transparent: true,
          opacity: 0.62,
        })
      );
      wire.visible = false;
      group.add(wire);

      this.levelGroup.add(group);
      this.platforms.push({ id: p.id, phase, kind: p.kind ?? 'solid', group, bodyMesh, bodyMat, decoGroup, trimMat, wire });
    }

    // 2. Moving platforms + overhanging deck, underside thruster pods & guide rails
    for (const mp of level.movingPlatforms) {
      const w = mp.w * WORLD_SCALE;
      const h = mp.h * WORLD_SCALE;
      const group = new THREE.Group();
      const bodyGeo = new THREE.BoxGeometry(w, h, SLAB_DEPTH * 0.9);
      scaleBoxUVs(bodyGeo, w, h, SLAB_DEPTH * 0.9, 3.8);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x243b55,
        map: this.textures.panelColorA,
        normalMap: this.textures.panelNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: this.textures.panelRoughness,
        metalness: 0.76,
        roughness: 0.3,
        envMapIntensity: 1.4,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.2,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(bodyGeo, bodyMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      // Overhanging wet walkway deck cap
      const mpCap = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.18, 0.12, SLAB_DEPTH * 0.98),
        new THREE.MeshStandardMaterial({ color: 0x101c2a, metalness: 0.5, roughness: 0.42 })
      );
      mpCap.position.y = h * 0.5 - 0.02;
      group.add(mpCap);

      const edge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.065, 0.09), trimMat);
      edge.position.set(0, h * 0.5 + 0.005, SLAB_DEPTH * 0.49 + 0.02);
      group.add(edge);

      // Twin underside repulsor thruster housings
      const podGeo = new THREE.CylinderGeometry(0.28, 0.18, 0.28, 8);
      const glowDiscGeo = new THREE.CircleGeometry(0.18, 8);
      glowDiscGeo.rotateX(Math.PI * 0.5);
      for (const sx of [-1, 1]) {
        const pod = new THREE.Mesh(podGeo, bodyMat);
        pod.position.set(sx * w * 0.3, -h * 0.5 - 0.12, 0);
        const nozzle = new THREE.Mesh(glowDiscGeo, trimMat);
        nozzle.position.set(sx * w * 0.3, -h * 0.5 - 0.27, 0);
        group.add(pod, nozzle);
      }

      this.levelGroup.add(group);
      this.movingMeshes.push({ group, bodyMat, trimMat });

      // Guide rail connecting ax,ay to bx,by
      const pts = [
        new THREE.Vector3(this.toX(mp.ax + mp.w * 0.5), this.toY(mp.ay + mp.h * 0.5), -0.6),
        new THREE.Vector3(this.toX(mp.bx + mp.w * 0.5), this.toY(mp.by + mp.h * 0.5), -0.6),
      ];
      const railGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const rail = new THREE.Line(
        railGeo,
        new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.48 })
      );
      this.levelGroup.add(rail);
    }

    // 3. Hazards (spikes, cycling lasers, rotating lasers, hydraulic crushers, moving spikes, electric decks, energy fields)
    for (const h of level.hazards) {
      const group = new THREE.Group();
      const w = h.w * WORLD_SCALE;
      const hh = h.h * WORLD_SCALE;
      const cx = this.toX(h.x + h.w * 0.5);
      const cy = this.toY(h.y + h.h * 0.5);
      group.position.set(cx, cy, 0);

      if (h.type === 'spikes') {
        const up = (h.orientation ?? 'up') === 'up';
        const spikeCount = Math.max(1, Math.floor(h.w / 20));
        const step = w / spikeCount;
        const coneGeo = new THREE.ConeGeometry(step * 0.45, hh * 0.92, 4);
        const spikeMat = new THREE.MeshStandardMaterial({
          color: 0x3f0a1a,
          emissive: 0xe11d48,
          emissiveIntensity: 1.05,
          metalness: 0.85,
          roughness: 0.18,
          envMapIntensity: 1.35,
        });
        for (let i = 0; i < spikeCount; i++) {
          const s = new THREE.Mesh(coneGeo, spikeMat);
          s.position.set(-w * 0.5 + step * (i + 0.5), 0, 0);
          if (!up) s.rotation.z = Math.PI;
          group.add(s);
        }
        this.hazardMeshes.push({ id: h.id, type: 'spikes', group, phase: h.phase ?? 'both' });
      } else if (h.type === 'moving_spikes') {
        // Guide track connecting travel extremes
        const tx = (h.travelX ?? 120) * WORLD_SCALE;
        const ty = -(h.travelY ?? 0) * WORLD_SCALE;
        const railGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(cx, cy, -0.55),
          new THREE.Vector3(cx + tx, cy + ty, -0.55),
        ]);
        this.levelGroup.add(
          new THREE.Line(
            railGeo,
            new THREE.LineBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.42 })
          )
        );
        const baseMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          metalness: 0.8,
          roughness: 0.3,
        });
        const shuttle = new THREE.Mesh(new THREE.BoxGeometry(w, Math.max(0.24, hh * 0.45), 1.4), baseMat);
        shuttle.position.y = -hh * 0.22;
        group.add(shuttle);

        const spikeCount = Math.max(2, Math.floor(h.w / 18));
        const step = w / spikeCount;
        const coneGeo = new THREE.ConeGeometry(step * 0.42, Math.max(0.35, hh * 0.72), 4);
        const spikeMat = new THREE.MeshStandardMaterial({
          color: 0x4c0519,
          emissive: 0xf43f5e,
          emissiveIntensity: 1.15,
          metalness: 0.88,
          roughness: 0.16,
          envMapIntensity: 1.4,
        });
        for (let i = 0; i < spikeCount; i++) {
          const s = new THREE.Mesh(coneGeo, spikeMat);
          s.position.set(-w * 0.5 + step * (i + 0.5), hh * 0.16, 0);
          group.add(s);
        }
        this.hazardMeshes.push({ id: h.id, type: 'moving_spikes', group, bodyMat: spikeMat, phase: h.phase ?? 'both' });
      } else if (h.type === 'crusher') {
        // Static overhead hydraulic rail
        const tx = (h.travelX ?? 0) * WORLD_SCALE;
        const ty = -(h.travelY ?? 96) * WORLD_SCALE;
        const trackGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(cx, cy + hh * 0.5, -0.45),
          new THREE.Vector3(cx + tx, cy + ty - hh * 0.5, -0.45),
        ]);
        this.levelGroup.add(
          new THREE.Line(
            trackGeo,
            new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.35 })
          )
        );
        const bodyMat = new THREE.MeshStandardMaterial({
          color: 0x283242,
          emissive: 0x7c2d12,
          emissiveIntensity: 0.35,
          metalness: 0.78,
          roughness: 0.36,
        });
        const block = new THREE.Mesh(new THREE.BoxGeometry(w, hh, SLAB_DEPTH * 0.86), bodyMat);
        block.castShadow = true;
        block.receiveShadow = true;
        group.add(block);

        // Industrial hazard chevron plate on front face
        const chev = new THREE.Mesh(
          new THREE.PlaneGeometry(w * 0.96, Math.min(0.45, hh * 0.42)),
          new THREE.MeshBasicMaterial({ map: this.textures.hazardChevronMap, transparent: true, opacity: 0.95 })
        );
        chev.position.set(0, -hh * 0.5 + Math.min(0.24, hh * 0.24), SLAB_DEPTH * 0.43 + 0.02);
        group.add(chev);

        // Overhead hydraulic piston rod
        const rod = new THREE.Mesh(
          new THREE.CylinderGeometry(Math.min(0.32, w * 0.14), Math.min(0.32, w * 0.14), 3.6, 10),
          new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.88, roughness: 0.24 })
        );
        rod.position.y = hh * 0.5 + 1.8;
        group.add(rod);

        this.hazardMeshes.push({ id: h.id, type: 'crusher', group, bodyMat, phase: h.phase ?? 'both' });
      } else if (h.type === 'rotating_laser') {
        const radius = (h.radius ?? 110) * WORLD_SCALE;
        const hubMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          metalness: 0.85,
          roughness: 0.25,
          emissive: 0xf43f5e,
          emissiveIntensity: 0.5,
        });
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 16), hubMat);
        hub.rotation.x = Math.PI * 0.5;
        group.add(hub);

        const beamArm = new THREE.Group();
        const beamMat = new THREE.MeshBasicMaterial({
          color: 0xf43f5e,
          transparent: true,
          opacity: 0.92,
        });
        const beamGeo = new THREE.CylinderGeometry(0.11, 0.11, radius, 10);
        beamGeo.rotateZ(Math.PI * 0.5);
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.x = radius * 0.5;
        beamArm.add(beam);
        // Tip spark node
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), beamMat);
        tip.position.x = radius;
        beamArm.add(tip);
        group.add(beamArm);

        this.hazardMeshes.push({
          id: h.id,
          type: 'rotating_laser',
          group,
          beamMat,
          beamArm,
          phase: h.phase ?? 'both',
        });
      } else if (h.type === 'electric') {
        const plateMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          emissive: 0x06b6d4,
          emissiveIntensity: 1.5,
          metalness: 0.72,
          roughness: 0.25,
        });
        const coil = new THREE.Mesh(new THREE.BoxGeometry(w, Math.max(0.2, hh), SLAB_DEPTH * 0.88), plateMat);
        group.add(coil);
        const arcMat = new THREE.MeshBasicMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
        });
        const arcStrip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, Math.max(0.14, hh * 1.4), 0.24), arcMat);
        arcStrip.position.z = SLAB_DEPTH * 0.25;
        group.add(arcStrip);
        this.hazardMeshes.push({
          id: h.id,
          type: 'electric',
          group,
          bodyMat: plateMat,
          beamMat: arcMat,
          phase: h.phase ?? 'both',
        });
      } else if (h.type === 'energy_field') {
        const fieldColor = h.phase === 'B' ? 0xf43f5e : h.phase === 'A' ? 0x38bdf8 : 0xc084fc;
        const fieldMat = new THREE.MeshBasicMaterial({
          color: fieldColor,
          transparent: true,
          opacity: 0.48,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, hh, SLAB_DEPTH * 0.82), fieldMat);
        group.add(wall);
        const edgeMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          metalness: 0.8,
          roughness: 0.3,
        });
        const capTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.22, 1.1), edgeMat);
        capTop.position.y = hh * 0.5;
        const capBot = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.22, 1.1), edgeMat);
        capBot.position.y = -hh * 0.5;
        group.add(capTop, capBot);
        this.hazardMeshes.push({
          id: h.id,
          type: 'energy_field',
          group,
          fieldMat,
          phase: h.phase ?? 'both',
        });
      } else {
        const capMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.35 });
        const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.28, 0.9), capMat);
        topCap.position.y = hh * 0.5;
        const botCap = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.28, 0.9), capMat);
        botCap.position.y = -hh * 0.5;
        group.add(topCap, botCap);

        const beamMat = new THREE.MeshBasicMaterial({
          color: 0xf43f5e,
          transparent: true,
          opacity: 0.85,
        });
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, hh, 10), beamMat);
        group.add(beam);
        this.hazardMeshes.push({ id: h.id, type: 'laser', group, beamMat, phase: h.phase ?? 'both' });
      }
      this.levelGroup.add(group);
    }

    // 3b. Energy Recharge Stations (glowing emerald-cyan capacitor pylons)
    for (const rc of level.rechargeStations ?? []) {
      const rg = new THREE.Group();
      rg.position.set(this.toX(rc.x), this.toY(rc.y), -0.45);
      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x0f1f2b,
        metalness: 0.82,
        roughness: 0.3,
      });
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 1.9,
        roughness: 0.15,
        metalness: 0.4,
      });
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.72, 0.26, 8), baseMat);
      pedestal.position.y = 0.13;
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.55, 8), baseMat);
      pylon.position.y = 0.9;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), coreMat);
      core.position.y = 1.95;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.045, 8, 28),
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
        })
      );
      ring.position.y = 1.95;
      rg.add(pedestal, pylon, core, ring);
      this.levelGroup.add(rg);
      this.rechargeMeshes.push({ group: rg, ring, coreMat, phase: rc.phase ?? 'both' });
    }

    // 4. Gravity Zones (subtle translucent volumetric curtain)
    for (const z of level.gravityZones) {
      const w = z.w * WORLD_SCALE;
      const hh = z.h * WORLD_SCALE;
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, hh),
        new THREE.MeshBasicMaterial({
          color: 0x2dd4bf,
          transparent: true,
          opacity: 0.08,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      mesh.position.set(this.toX(z.x + z.w * 0.5), this.toY(z.y + z.h * 0.5), -1.1);
      this.levelGroup.add(mesh);
      this.gravityZoneMeshes.push(mesh);
    }

    // 5. Doors — Armored 3D Containment Bulkhead Gates (jambs, header lintel, laser bars!)
    const doorFrameMat = new THREE.MeshStandardMaterial({
      color: 0x162232,
      metalness: 0.82,
      roughness: 0.3,
      envMapIntensity: 1.35,
    });
    const doorTrimMat = new THREE.MeshStandardMaterial({
      color: 0x3b4f68,
      metalness: 0.88,
      roughness: 0.22,
    });
    for (const d of level.doors) {
      const w = d.w * WORLD_SCALE;
      const hh = d.h * WORLD_SCALE;
      const group = new THREE.Group();
      group.position.set(this.toX(d.x + d.w * 0.5), this.toY(d.y + d.h * 0.5), 0);
      const accentHex = d.openInDimensionB ? 0x38bdf8 : 0xfb7185;
      const fieldMat = new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, hh, SLAB_DEPTH * 0.72), fieldMat);
      group.add(panel);

      // Horizontal glowing containment emitter bars across barrier
      const barGeo = new THREE.BoxGeometry(w + 0.08, 0.08, SLAB_DEPTH * 0.78);
      const barMat = new THREE.MeshBasicMaterial({ color: accentHex });
      const barCount = Math.max(2, Math.floor(hh / 0.85));
      for (let bi = 0; bi < barCount; bi++) {
        const b = new THREE.Mesh(barGeo, barMat);
        b.position.y = -hh * 0.4 + (bi / Math.max(1, barCount - 1)) * hh * 0.8;
        group.add(b);
      }

      // Armored steel bulkhead side jambs & top/bottom threshold lintels
      const jambGeo = new THREE.BoxGeometry(0.24, hh + 0.42, SLAB_DEPTH * 0.92);
      const jL = new THREE.Mesh(jambGeo, doorFrameMat);
      jL.position.x = -w * 0.5 - 0.08;
      const jR = new THREE.Mesh(jambGeo, doorFrameMat);
      jR.position.x = w * 0.5 + 0.08;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.52, 0.34, SLAB_DEPTH * 0.98), doorTrimMat);
      lintel.position.y = hh * 0.5 + 0.14;
      const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.46, 0.18, SLAB_DEPTH * 0.96), doorFrameMat);
      sill.position.y = -hh * 0.5 - 0.06;
      const beaconGeo = new THREE.SphereGeometry(0.11, 8, 8);
      const bL = new THREE.Mesh(beaconGeo, barMat);
      bL.position.set(-w * 0.46, hh * 0.5 + 0.16, SLAB_DEPTH * 0.52);
      const bR = new THREE.Mesh(beaconGeo, barMat);
      bR.position.set(w * 0.46, hh * 0.5 + 0.16, SLAB_DEPTH * 0.52);
      group.add(jL, jR, lintel, sill, bL, bR);

      this.levelGroup.add(group);
      this.doorMeshes.push({
        id: d.id,
        group,
        fieldMat,
        openInDimensionB: Boolean(d.openInDimensionB),
      });
    }

    // 6. Switches — Chamfered Industrial Pressure-Plate Assemblies
    const swMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1b2738,
      metalness: 0.78,
      roughness: 0.32,
    });
    const swBracketMat = new THREE.MeshStandardMaterial({
      color: 0x475e78,
      metalness: 0.88,
      roughness: 0.22,
    });
    for (const s of level.switches) {
      const sw = s.w * WORLD_SCALE;
      const g = new THREE.Group();
      g.position.set(this.toX(s.x + s.w * 0.5), this.toY(s.y + s.h * 0.5), 0);
      const base = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.46, 0.18, 1.56), swMetalMat);
      g.add(base);
      const cornerGeo = new THREE.BoxGeometry(0.22, 0.26, 0.22);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const br = new THREE.Mesh(cornerGeo, swBracketMat);
          br.position.set(sx * (sw * 0.5 + 0.14), 0.08, sz * 0.64);
          g.add(br);
        }
      }
      const padMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.25,
        roughness: 0.22,
        metalness: 0.45,
      });
      const pad = new THREE.Mesh(new THREE.BoxGeometry(sw * 0.94, 0.22, 1.16), padMat);
      pad.position.y = 0.2;
      g.add(pad);
      this.levelGroup.add(g);
      this.switchMeshes.push({ id: s.id, pad, padMat, phase: s.phase ?? 'both' });
    }

    // 7. Terminals (with procedural scanline data UI, grounded AO & bounce pool!)
    for (const t of level.terminals) {
      const tm = buildTerminalMesh(
        this.textures.terminalScreenMap,
        this.textures.contactShadowMap,
        this.textures.softGlowDot
      );
      tm.position.set(this.toX(t.x), this.toY(t.y), -0.65);
      this.levelGroup.add(tm);
    }

    // 8. Checkpoints
    for (const cp of level.checkpoints) {
      const built = buildCheckpointMesh(this.textures.contactShadowMap);
      built.group.position.set(this.toX(cp.x), this.toY(cp.y), -0.8);
      this.levelGroup.add(built.group);
      this.checkpointMeshes.push({ id: cp.id, beacon: built.beacon, beaconMat: built.beaconMat });
    }

    // 9. Fragments (with golden prism variant for secret hidden collectibles)
    for (const f of level.fragments) {
      const built = buildFragmentMesh(f.phase, Boolean(f.secret));
      built.group.position.set(this.toX(f.x), this.toY(f.y), 0);
      this.levelGroup.add(built.group);
      this.fragmentMeshes.push({
        id: f.id,
        group: built.group,
        outer: built.outer,
        core: built.core,
        phase: f.phase ?? 'both',
        baseY: f.y,
      });
    }

    // 10. Exit Portal
    const ex = level.exit;
    this.portalObj = buildExitPortalMesh(
      ex.w * WORLD_SCALE,
      ex.h * WORLD_SCALE,
      ex.requiredSwitches?.length ?? 0,
      this.textures.contactShadowMap,
      this.textures.softGlowDot
    );
    this.portalObj.group.position.set(this.toX(ex.x + ex.w * 0.5), this.toY(ex.y + ex.h), -0.3);
    this.levelGroup.add(this.portalObj.group);
    this.portalLight.position.set(this.toX(ex.x + ex.w * 0.5), this.toY(ex.y + ex.h * 0.5), 2.5);

    // 11. Enemy Archetypes (Sentinel / Phantom / Chrono Stalker)
    for (let i = 0; i < level.observers.length; i++) {
      const def = level.observers[i];
      const rig = buildObserverRig(def.archetype ?? 'sentinel');
      this.levelGroup.add(rig.root);
      this.levelGroup.add(rig.beamMesh);
      this.observerRigs.push(rig);
    }

    // 11b. Multi-Phase Boss Rig (Level 05 — THE OBSERVER)
    if (level.boss) {
      this.bossRig = buildBossRig(this.textures.softGlowDot);
      this.levelGroup.add(this.bossRig.root);
      this.levelGroup.add(this.bossRig.beamMesh);
      this.levelGroup.add(this.bossRig.beamMeshB);
    }

    // 12. Dynamic Physics Crates + projected contact shadows
    for (const c of level.crates ?? []) {
      const built = buildCrateMesh(c.size * WORLD_SCALE, c.phase, this.textures.contactShadowMap);
      this.levelGroup.add(built.group);
      this.levelGroup.add(built.shadowMesh);
      this.crateMeshes.push({
        group: built.group,
        edgeMat: built.edgeMat,
        shadowMesh: built.shadowMesh,
        phase: c.phase ?? 'both',
      });
    }

    // 13. Diegetic world hint sprites (hidden on title screen)
    for (const h of level.hints) {
      const sp = makeHintSprite(h.text, h.keyBadge);
      sp.position.set(this.toX(h.x), this.toY(h.y), 0.6);
      this.levelGroup.add(sp);
      this.hintSprites.push(sp);
    }
  }

  public resize(): void {
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public afterDraw(cb: () => void): number {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      return window.setTimeout(cb, 80);
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    let timerId = 0;
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        timerId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        timerId = window.setTimeout(cb, 80);
      }
    };
    timerId = window.setTimeout(poll, 6);
    return timerId;
  }

  public render(state: Render3DState, dt: number): void {
    if (this.contextLost) return;
    if (this.appliedQualityPerf !== state.qualityPerf) {
      this.appliedQualityPerf = state.qualityPerf;
      const targetDpr = this.isSoftwareGl
        ? 1
        : state.qualityPerf
          ? 1
          : Math.min(window.devicePixelRatio || 1, 1.5);
      this.renderer.setPixelRatio(targetDpr);
      const enableShadows = !this.isSoftwareGl && !state.qualityPerf;
      this.renderer.shadowMap.enabled = enableShadows;
      this.keyLight.castShadow = enableShadows;
      if (this.rainLines && this.rainSpeeds) {
        const activeRain = state.qualityPerf
          ? Math.floor(this.rainSpeeds.length * 0.55)
          : this.rainSpeeds.length;
        this.rainLines.geometry.setDrawRange(0, activeRain * 2);
      }
    }
    if (this.builtLevelId !== state.level.id) {
      this.buildLevel(state.level);
    }

    const theme = this.currentTheme;
    const isB = state.dimension === 'B';
    const accentHex = state.timeFrozen ? 0x67e8f9 : isB ? 0xf43f5e : theme.platformTrimHex;
    const accentColor = _color.setHex(accentHex);

    // DRAMATIC dual-reality world split: active level biome (ECHO) vs crimson rupture (NULL)
    _targetColorA.setHex(theme.bgColor);
    const targetBg = isB ? _targetColorB : _targetColorA;
    _curBgColor.lerp(targetBg, Math.min(1, dt * 6.5));
    // Subtle distant lightning illumination tint (zero extra lights!)
    const flashAdd = this.lightningFlash * 0.22;
    (this.scene.background as THREE.Color).setRGB(
      Math.min(1, _curBgColor.r + flashAdd * (isB ? 1.15 : 0.65)),
      Math.min(1, _curBgColor.g + flashAdd * (isB ? 0.3 : 0.85)),
      Math.min(1, _curBgColor.b + flashAdd * (isB ? 0.45 : 1.25))
    );
    this.fog.color.copy(this.scene.background as THREE.Color);
    this.fog.density = state.timeFrozen ? 0.0135 : isB ? 0.0112 : theme.fogDensity;

    const bossEscalation =
      state.boss && state.boss.active && !state.boss.defeated
        ? state.boss.phase >= 4
          ? 0.55
          : state.boss.phase >= 3
            ? 0.3
            : 0.1
        : 0;
    this.rimLight.color.setHex(
      state.boss && state.boss.active && !state.boss.defeated && state.boss.phase >= 3
        ? 0xf43f5e
        : isB
          ? 0xf43f5e
          : theme.rimLightHex
    );
    this.rimLight.intensity = (isB ? 2.25 : theme.rimIntensity) + bossEscalation + this.lightningFlash * 1.1;
    this.hemiLight.color.setHex(isB ? 0x8b1e3a : theme.hemiSkyHex);
    this.hemiLight.groundColor.setHex(isB ? 0x1e050d : theme.hemiGroundHex);
    this.keyLight.color.setHex(isB ? 0xffc6d4 : theme.keyLightHex);
    this.keyLight.intensity = isB ? 2.15 : theme.keyLightIntensity;
    this.bounceLight.color.setHex(isB ? 0x991b38 : theme.bounceLightHex);
    this.bounceLight.intensity = isB ? 1.15 : theme.bounceIntensity;
    this.playerLight.color.setHex(state.rewinding ? 0xf59e0b : accentHex);

    // Sync midground architectural viaducts & aerial haze veils with active biome & NULL rupture
    if (this.midArchMat) {
      this.midArchMat.color.setHex(isB ? 0x16050c : theme.midArchHex).multiplyScalar(isB ? 1 : 0.66);
    }
    if (this.midArchTrimMat) {
      this.midArchTrimMat.color.setHex(isB ? 0xf43f5e : theme.midArchTrimHex);
      this.midArchTrimMat.opacity = isB ? 0.42 : 0.3;
    }
    if (this.farVeilMat) {
      this.farVeilMat.color.setHex(isB ? 0x5c1125 : theme.mistHex);
      this.farVeilMat.opacity = isB ? 0.38 : 0.34;
    }
    if (this.midMistMat) {
      this.midMistMat.color.setHex(isB ? 0x4d0d1d : theme.mistHex);
      this.midMistMat.opacity = isB ? 0.46 : 0.42;
    }

    // Live real-time 3D biome & ECHO <-> NULL world transformation (ZERO flat backdrop images!)
    const targetNullBlend = isB ? 1 : 0;
    this.nullBlend += (targetNullBlend - this.nullBlend) * Math.min(1, dt * 6.5);
    const isMegacity = state.level.id === 1;
    const isChrono = state.level.id === 2;
    const isGravity = state.level.id === 3;
    const isCitadel = state.level.id === 5;

    // Toggle authentic 3D world architecture per level
    for (let i = 0; i < this.legacyTowers.length; i++) {
      this.legacyTowers[i].visible = isMegacity;
    }
    for (let i = 0; i < this.moonObjects.length; i++) {
      this.moonObjects[i].visible = isMegacity || isGravity || isCitadel;
    }
    this.nearBgGroup.visible = isMegacity || isChrono;

    if (this.skyDome) {
      const u = this.skyDome.uniforms;
      u.uTime.value = state.worldTime;
      u.uTopColor.value.setHex(isB ? 0x16030a : theme.bgColor);
      u.uMidColor.value.setHex(isB ? 0x2a0815 : theme.hemiGroundHex).lerp(new THREE.Color(isB ? 0x3f0d1f : theme.mistHex), 0.35);
      u.uHorizonColor.value.setHex(isB ? 0x541126 : theme.mistHex);
      u.uGlowColor.value.setHex(state.timeFrozen ? 0x67e8f9 : isB ? 0xf43f5e : theme.shaftHex);
    }

    if (this.biomeWorlds) {
      this.biomeWorlds.update({
        levelId: state.level.id,
        time: state.worldTime,
        dt,
        nullBlend: this.nullBlend,
        timeFrozen: state.timeFrozen,
        rewinding: state.rewinding,
        isB,
        qualityPerf: state.qualityPerf,
        skyTopHex: theme.bgColor,
        skyHorizonHex: theme.mistHex,
        accentHex: theme.orbitalHex,
        mistHex: theme.mistHex,
      });
    }

    if (this.cloudMat) {
      this.cloudMat.color.setHex(isB ? 0xc05270 : 0x7cb0e8);
      this.cloudMat.opacity = isMegacity || isGravity ? 0.42 : 0.22;
      if (!state.timeFrozen) {
        const cloudMul = state.rewinding ? -1.8 : 1;
        for (let i = 0; i < this.cloudWisps.length; i++) {
          const cw = this.cloudWisps[i];
          cw.position.x += (0.5 + (i % 3) * 0.25) * dt * cloudMul;
          if (cw.position.x > 96) cw.position.x = -30;
          if (cw.position.x < -30) cw.position.x = 96;
        }
      }
    }
    if (isMegacity && this.farCityMat) {
      this.farCityMat.emissive.setHex(isB ? 0x260813 : 0x0a1c36);
    }
    if (isMegacity && this.cityMat) {
      const targetWinMap = isB ? this.textures.cityWindowMapB : this.textures.cityWindowMapA;
      if (this.cityMat.map !== targetWinMap) {
        this.cityMat.map = targetWinMap;
        this.cityMat.emissiveMap = targetWinMap;
        this.cityMat.needsUpdate = true;
      }
      this.cityMat.emissive.setHex(isB ? 0xf43f5e : 0x3b82f6);
      this.cityMat.emissiveIntensity = isB ? 1.65 : 1.55;
    }
    if (isMegacity && this.cityCurtainMat) {
      const targetCurtainMap = isB ? this.textures.cityCurtainMapB : this.textures.cityCurtainMapA;
      if (this.cityCurtainMat.map !== targetCurtainMap) {
        this.cityCurtainMat.map = targetCurtainMap;
        this.cityCurtainMat.emissiveMap = targetCurtainMap;
        this.cityCurtainMat.needsUpdate = true;
      }
      this.cityCurtainMat.emissive.setHex(isB ? 0xfb7185 : 0x38bdf8);
      this.cityCurtainMat.emissiveIntensity = isB ? 1.45 : 1.38;
    }
    if (this.lampHaloMat) {
      this.lampHaloMat.color.setHex(isB ? 0xfb7185 : theme.lampHaloHex);
    }
    if (this.orbitalRingMat) {
      this.orbitalRingMat.color.setHex(isB ? 0xf43f5e : theme.orbitalHex);
      this.orbitalRingMat.opacity = isB ? 0.48 : 0.34;
    }
    if (this.horizonMistMat) {
      this.horizonMistMat.color.setHex(isB ? 0xf43f5e : theme.mistHex);
      this.horizonMistMat.opacity = 0.62;
    }
    for (let i = 0; i < this.shaftMats.length; i++) {
      this.shaftMats[i].color.setHex(state.timeFrozen ? 0x67e8f9 : isB ? 0xf43f5e : theme.shaftHex);
      this.shaftMats[i].opacity = (isCitadel ? 0.14 : 0.22) + Math.sin(state.worldTime * 0.7 + i * 1.4) * 0.035;
    }
    if (this.beaconMat) {
      const pulse = Math.sin(state.worldTime * 3.8) > 0.25 ? 1 : 0.25;
      this.beaconMat.color.setHex(isB ? 0xfbbf24 : 0xf43f5e);
      this.beaconMat.opacity = pulse;
    }
    // NULL crimson world-rupture void fractures
    if (this.nullRifts && this.nullRiftMat) {
      const targetRiftOpacity = isB ? 0.58 + Math.sin(state.worldTime * 7.5) * 0.14 : 0;
      this.nullRiftMat.opacity += (targetRiftOpacity - this.nullRiftMat.opacity) * Math.min(1, dt * 8);
      this.nullRifts.visible = this.nullRiftMat.opacity > 0.015;
    }
    // Floating corrupted shards rising upward in NULL
    if (this.nullShards) {
      this.nullShards.visible = isB;
      if (isB) {
        const freezeMul = state.timeFrozen ? 0 : state.rewinding ? -1.4 : 1;
        for (let i = 0; i < this.nullShardMeta.length; i++) {
          const sm = this.nullShardMeta[i];
          sm.y += sm.speed * dt * freezeMul;
          if (sm.y > 30) sm.y = -2;
          if (sm.y < -2) sm.y = 30;
          _pos.set(sm.x, sm.y, sm.z);
          _euler.set(sm.rot + state.worldTime * 0.8 * freezeMul, state.worldTime * 1.1 * freezeMul, 0);
          _quat.setFromEuler(_euler);
          _scale.setScalar(sm.scale);
          _mat4.compose(_pos, _quat, _scale);
          this.nullShards.setMatrixAt(i, _mat4);
        }
        this.nullShards.instanceMatrix.needsUpdate = true;
      }
    }
    // Moving aerial transit craft + glowing light trails drifting across sky corridors (skip when frozen!)
    if (this.transitPods && this.transitTrails && !state.timeFrozen) {
      const podMul = state.rewinding ? -2.2 : 1;
      for (let i = 0; i < this.transitMeta.length; i++) {
        const tm = this.transitMeta[i];
        tm.x += tm.speed * dt * podMul;
        if (tm.x > 105) tm.x = -38;
        if (tm.x < -38) tm.x = 105;
        _pos.set(tm.x, tm.y, tm.z);
        _quat.identity();
        _scale.setScalar(tm.scale);
        _mat4.compose(_pos, _quat, _scale);
        this.transitPods.setMatrixAt(i, _mat4);

        const dir = tm.speed >= 0 ? -1 : 1;
        _pos.set(tm.x + dir * 1.45 * tm.scale, tm.y, tm.z);
        _scale.set(tm.scale, tm.scale, tm.scale);
        _mat4.compose(_pos, _quat, _scale);
        this.transitTrails.setMatrixAt(i, _mat4);
      }
      this.transitPods.instanceMatrix.needsUpdate = true;
      this.transitTrails.instanceMatrix.needsUpdate = true;
      (this.transitPods.material as THREE.MeshBasicMaterial).color.setHex(isB ? 0xfecdd3 : 0xe0f2fe);
      (this.transitTrails.material as THREE.MeshBasicMaterial).color.setHex(isB ? 0xf43f5e : 0x38bdf8);
    }

    // Update hint visibility only when title state actually changes
    if (this.prevIsTitleScreen !== state.isTitleScreen) {
      this.prevIsTitleScreen = state.isTitleScreen;
      for (let i = 0; i < this.hintSprites.length; i++) {
        this.hintSprites[i].visible = !state.isTitleScreen;
      }
    }

    // Update platforms & crumble shakes (zero heap allocation via reused crumbleCache!)
    this.crumbleCache.clear();
    for (let i = 0; i < state.crumbles.length; i++) {
      const c = state.crumbles[i];
      this.crumbleCache.set(c.id, c);
    }
    for (let i = 0; i < this.platforms.length; i++) {
      const bp = this.platforms[i];
      const pDef = state.level.platforms[i];
      const active = isPhaseActive(bp.phase, state.dimension);
      const crumble = this.crumbleCache.get(bp.id);

      const baseCX = this.toX(pDef.x + pDef.w * 0.5);
      const halfW = pDef.w * WORLD_SCALE * 0.5;
      // Camera-distance X-frustum culling to protect mobile 60 FPS on sprawling levels
      if (this.camInitialized && Math.abs(baseCX - this.camPosX) > halfW + 56) {
        bp.group.visible = false;
        continue;
      }
      bp.group.visible = true;

      if (crumble?.state === 'broken') {
        bp.bodyMesh.visible = false;
        bp.decoGroup.visible = false;
        bp.wire.visible = true;
        continue;
      }

      if (!active) {
        bp.bodyMesh.visible = false;
        bp.decoGroup.visible = false;
        bp.wire.visible = true;
      } else {
        bp.bodyMesh.visible = true;
        bp.decoGroup.visible = true;
        bp.bodyMat.opacity = bp.kind === 'glass' ? 0.72 : bp.phase === 'both' ? 1 : 0.92;
        bp.wire.visible = false;
        const baseCY = this.toY(pDef.y + pDef.h * 0.5);
        if (crumble?.state === 'shaking') {
          bp.group.position.x = baseCX + Math.sin(state.worldTime * 68) * 0.12;
          bp.group.position.y = baseCY + Math.cos(state.worldTime * 54) * 0.08;
        } else {
          bp.group.position.x = baseCX;
          bp.group.position.y = baseCY;
        }
      }
    }

    // Update moving platforms
    for (let i = 0; i < state.movingPlatforms.length; i++) {
      const mp = state.movingPlatforms[i];
      const mm = this.movingMeshes[i];
      if (!mm) continue;
      mm.group.visible = isPhaseActive(mp.def.phase, state.dimension);
      mm.group.position.set(
        this.toX(mp.x + mp.def.w * 0.5),
        this.toY(mp.y + mp.def.h * 0.5),
        0
      );
      mm.trimMat.color.setHex(state.timeFrozen ? 0x67e8f9 : isB ? 0xf59e0b : 0x38bdf8);
      mm.trimMat.emissive.setHex(state.timeFrozen ? 0x67e8f9 : isB ? 0xf59e0b : 0x38bdf8);
    }

    // Update hazards
    for (let i = 0; i < state.level.hazards.length; i++) {
      const h = state.level.hazards[i];
      const hm = this.hazardMeshes[i];
      if (!hm) continue;
      const phaseOn = isPhaseActive(hm.phase, state.dimension);
      hm.group.visible = phaseOn;
      if (!phaseOn) continue;

      if (hm.type === 'laser' && hm.beamMat) {
        const active = isHazardActive(h, state.hazardClock, state.dimension);
        const warn = getHazardCycleWarning(h, state.hazardClock);
        if (active) {
          hm.beamMat.color.setHex(state.timeFrozen ? 0x67e8f9 : 0xf43f5e);
          hm.beamMat.opacity = 0.92;
        } else if (warn > 0.05) {
          hm.beamMat.color.setHex(0xfbbf24);
          hm.beamMat.opacity = 0.25 + warn * 0.45;
        } else {
          hm.beamMat.opacity = 0.06;
        }
      } else if (hm.type === 'rotating_laser' && hm.beamArm && hm.beamMat) {
        const seg = getRotatingLaserSegment(h, state.hazardClock);
        // Note: world Y is inverted relative to physics Y (+down -> -up)
        hm.beamArm.rotation.z = -seg.angle;
        hm.beamMat.color.setHex(state.timeFrozen ? 0x67e8f9 : 0xf43f5e);
        hm.beamMat.opacity = state.timeFrozen ? 0.55 : 0.94;
      } else if ((hm.type === 'crusher' || hm.type === 'moving_spikes')) {
        const rect = getMovingHazardRect(h, state.hazardClock);
        let shakeX = 0;
        if (hm.type === 'crusher') {
          const period = h.cyclePeriod ?? 2.6;
          const offset = h.cycleOffset ?? 0;
          const p = ((((state.hazardClock + offset) % period) + period) % period) / period;
          const warning = p > 0.22 && p < 0.35;
          if (warning && !state.timeFrozen) {
            shakeX = Math.sin(state.worldTime * 70) * 0.09;
          }
          if (hm.bodyMat) {
            hm.bodyMat.emissive.setHex(state.timeFrozen ? 0x0e7490 : warning ? 0xf59e0b : 0x7c2d12);
            hm.bodyMat.emissiveIntensity = warning ? 1.6 : 0.4;
          }
        }
        hm.group.position.set(
          this.toX(rect.x + rect.w * 0.5) + shakeX,
          this.toY(rect.y + rect.h * 0.5),
          0
        );
      } else if (hm.type === 'electric') {
        const active = isHazardActive(h, state.hazardClock, state.dimension);
        const warn = getHazardCycleWarning(h, state.hazardClock);
        const flicker = Math.sin(state.worldTime * 42 + i) > 0 ? 1 : 0.65;
        if (hm.bodyMat && hm.beamMat) {
          if (active) {
            hm.bodyMat.emissive.setHex(state.timeFrozen ? 0x67e8f9 : 0x38bdf8);
            hm.bodyMat.emissiveIntensity = 1.9 * flicker;
            hm.beamMat.color.setHex(state.timeFrozen ? 0xa5f3fc : 0xfde047);
            hm.beamMat.opacity = 0.85 * flicker;
          } else if (warn > 0.08) {
            hm.bodyMat.emissive.setHex(0xfbbf24);
            hm.bodyMat.emissiveIntensity = 0.5 + warn * 0.9;
            hm.beamMat.opacity = 0.2 + warn * 0.3;
          } else {
            hm.bodyMat.emissiveIntensity = 0.15;
            hm.beamMat.opacity = 0.04;
          }
        }
      } else if (hm.type === 'energy_field' && hm.fieldMat) {
        const active = isHazardActive(h, state.hazardClock, state.dimension);
        const pulse = 0.38 + Math.sin(state.worldTime * 11 + i) * 0.14;
        hm.fieldMat.opacity = active ? (state.timeFrozen ? 0.32 : pulse) : 0.04;
      }
    }

    // Animate Recharge Stations (skip offscreen pylons!)
    for (let i = 0; i < this.rechargeMeshes.length; i++) {
      const rm = this.rechargeMeshes[i];
      const vis =
        isPhaseActive(rm.phase, state.dimension) &&
        Math.abs(rm.group.position.x - this.camPosX) <= 38;
      rm.group.visible = vis;
      if (!vis) continue;
      rm.ring.rotation.y = state.worldTime * 1.6 + i;
      rm.ring.rotation.x = Math.sin(state.worldTime * 1.4 + i) * 0.45;
      rm.coreMat.emissiveIntensity = 1.4 + Math.sin(state.worldTime * 5 + i) * 0.65;
    }

    // Update doors
    for (let i = 0; i < state.level.doors.length; i++) {
      const d = state.level.doors[i];
      const dm = this.doorMeshes[i];
      if (!dm) continue;
      let open = dm.openInDimensionB && state.dimension === 'B';
      for (const s of state.level.switches) {
        if (s.targetDoorId === d.id && state.activeSwitches.has(s.id)) open = true;
      }
      dm.fieldMat.opacity = open ? 0.08 : 0.62;
      dm.fieldMat.color.setHex(open ? 0x34d399 : dm.openInDimensionB ? 0x38bdf8 : 0xfb7185);
    }

    // Update switches
    for (const sm of this.switchMeshes) {
      const on = state.activeSwitches.has(sm.id);
      sm.pad.position.y = on ? 0.1 : 0.19;
      sm.padMat.color.setHex(on ? 0x34d399 : sm.phase === 'B' ? 0xfb7185 : 0xf59e0b);
      sm.padMat.emissive.setHex(on ? 0x34d399 : sm.phase === 'B' ? 0xfb7185 : 0xf59e0b);
    }

    // Update checkpoints
    for (const cm of this.checkpointMeshes) {
      const lit = state.activatedCheckpoints.has(cm.id);
      cm.beacon.rotation.y = state.worldTime * 1.8;
      cm.beaconMat.color.setHex(lit ? 0x34d399 : 0x64748b);
      cm.beaconMat.emissive.setHex(lit ? 0x34d399 : 0x1e293b);
      cm.beaconMat.emissiveIntensity = lit ? 2.0 : 0.4;
    }

    // Update fragments (using pre-cached baseY & offscreen culling!)
    for (let i = 0; i < this.fragmentMeshes.length; i++) {
      const fm = this.fragmentMeshes[i];
      if (state.collectedFragments.has(fm.id)) {
        fm.group.visible = false;
        continue;
      }
      if (Math.abs(fm.group.position.x - this.camPosX) > 38) {
        fm.group.visible = false;
        continue;
      }
      const active = isPhaseActive(fm.phase, state.dimension);
      fm.group.visible = true;
      const targetScale = active ? 1 : 0.52;
      const curScale = fm.group.scale.x + (targetScale - fm.group.scale.x) * Math.min(1, dt * 10);
      fm.group.scale.setScalar(curScale);
      fm.outer.rotation.x = state.worldTime * 1.15;
      fm.outer.rotation.y = state.worldTime * 1.55;
      fm.core.rotation.y = -state.worldTime * 2.05;
      fm.group.position.y =
        this.toY(fm.baseY + Math.sin(state.worldTime * 2.8 + fm.group.position.x) * 6);
    }

    // Update exit portal
    if (this.portalObj) {
      this.portalObj.ring.rotation.z = state.worldTime * (state.exitUnlocked ? 1.8 : 0.25);
      this.portalObj.fieldMat.color.setHex(state.exitUnlocked ? 0x34d399 : 0xf43f5e);
      this.portalObj.fieldMat.opacity = state.exitUnlocked ? 0.45 : 0.18;
      this.portalObj.floorGlowMat.color.setHex(state.exitUnlocked ? 0x34d399 : 0xf43f5e);
      this.portalObj.floorGlowMat.opacity = state.exitUnlocked ? 0.36 : 0.16;
      this.portalLight.color.setHex(state.exitUnlocked ? 0x34d399 : 0xf43f5e);
      const req = state.level.exit.requiredSwitches ?? [];
      req.forEach((swId, idx) => {
        const m = this.portalObj!.lockMats[idx];
        if (!m) return;
        const on = state.activeSwitches.has(swId);
        m.emissive.setHex(on ? 0x34d399 : 0xf43f5e);
      });
    }

    // Update dynamic 3D Physics Crates + projected contact shadows
    for (let i = 0; i < state.crates.length; i++) {
      const c = state.crates[i];
      const cm = this.crateMeshes[i];
      if (!cm) continue;
      const active = isPhaseActive(cm.phase, state.dimension);
      cm.group.visible = active;
      const cx = this.toX(c.x + c.w * 0.5);
      const cy = this.toY(c.y + c.h * 0.5);
      const botY = this.toY(c.y + c.h);
      cm.group.position.set(cx, cy, 0);
      cm.group.rotation.z = -c.rotZ;
      cm.edgeMat.emissiveIntensity = 1.0 + c.impactFlash * 2.2;

      const groundY = active ? this.findGroundYBelow(cx, botY, c.w * WORLD_SCALE * 0.4, 9.5, state) : null;
      if (groundY !== null) {
        const drop = Math.max(0, botY - groundY);
        const fade = Math.max(0.18, 1 - drop / 9.5);
        cm.shadowMesh.visible = true;
        cm.shadowMesh.position.set(cx, groundY + 0.036, 0);
        cm.shadowMesh.scale.setScalar(1 + drop * 0.06);
        (cm.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.78 * fade;
      } else {
        cm.shadowMesh.visible = false;
      }
    }

    // Update Gravity Zone gentle pulse
    for (const gm of this.gravityZoneMeshes) {
      (gm.material as THREE.MeshBasicMaterial).opacity =
        0.065 + Math.sin(state.worldTime * 2.6) * 0.02;
    }

    // Update Observer Sentinels
    for (let i = 0; i < state.observers.length; i++) {
      const obs = state.observers[i];
      const rig = this.observerRigs[i];
      if (!rig) continue;
      const sameDim = isPhaseActive(obs.activePhase, state.dimension);
      const ox = this.toX(obs.x);
      const oy = this.toY(obs.y) + Math.sin(obs.pulsePhase) * 0.14;
      rig.root.position.set(ox, oy, 0);
      rig.root.scale.setScalar(sameDim ? 1 : 0.72);
      const isAlert = obs.state === 'CHASE' || obs.state === 'ATTACK';
      const isDetect = obs.state === 'DETECT' || obs.state === 'SEARCH';
      const eyeHex = obs.frozen
        ? 0x67e8f9
        : isAlert
          ? 0xf43f5e
          : isDetect
            ? 0xf59e0b
            : obs.activePhase === 'B'
              ? 0xfb7185
              : 0x38bdf8;
      rig.irisMat.color.setHex(eyeHex);
      rig.irisMat.emissive.setHex(eyeHex);
      rig.visionMat.color.setHex(eyeHex);
      rig.visionCone.visible = sameDim && !obs.frozen;
      rig.visionMat.opacity = isAlert ? 0.22 : 0.12;

      const angle = Math.atan2(-obs.facingY, obs.facingX);
      rig.eyePivot.rotation.z = angle;

      if (!obs.frozen) {
        rig.ringOuter.rotation.z = obs.pulsePhase * 0.45;
        rig.ringOuter.rotation.x = Math.sin(obs.pulsePhase * 0.35) * 0.45;
        rig.ringInner.rotation.y = obs.pulsePhase * 0.8;
      }

      if (obs.state === 'ATTACK' && obs.beamTarget && sameDim) {
        const tx = this.toX(obs.beamTarget.x);
        const ty = this.toY(obs.beamTarget.y);
        const dx = tx - ox;
        const dy = ty - oy;
        const dist = Math.max(0.1, Math.hypot(dx, dy));
        rig.beamMesh.visible = true;
        rig.beamMesh.position.set(ox + dx * 0.5, oy + dy * 0.5, 0);
        rig.beamMesh.rotation.z = Math.atan2(dy, dx);
        const firing = obs.stateTimer >= 0.48 && obs.stateTimer < 0.68;
        rig.beamMesh.scale.set(dist, firing ? 1.8 : 0.35, firing ? 1.8 : 0.35);
        rig.beamMat.color.setHex(firing ? 0xfff1f2 : 0xfbbf24);
        rig.beamMat.opacity = firing ? 0.95 : 0.55;
      } else {
        rig.beamMesh.visible = false;
      }
    }

    // Update THE OBSERVER Multi-Phase Boss & Pooled Projectiles
    if (this.bossRig && state.boss) {
      const b = state.boss;
      if (b.defeated && b.defeatTimer > 2.0) {
        this.bossRig.root.visible = false;
        this.bossRig.beamMesh.visible = false;
        this.bossRig.beamMeshB.visible = false;
      } else {
        const bx = this.toX(b.x);
        const by = this.toY(b.y);
        this.bossRig.root.visible = true;
        this.bossRig.root.position.set(bx, by, 0);
        const scalePop = b.defeated ? Math.max(0.01, 1 - b.defeatTimer * 0.5) : 1 + b.hurtFlash * 0.14;
        this.bossRig.root.scale.setScalar(scalePop);

        const spinMul = b.frozen ? 0 : 1;
        this.bossRig.core.rotation.y = state.worldTime * (b.phase * 0.45 + 0.35) * spinMul;
        this.bossRig.outerGimbal.rotation.z = -state.worldTime * (0.36 + b.phase * 0.28) * spinMul;
        this.bossRig.outerGimbal.rotation.x = Math.sin(state.worldTime * 0.4) * 0.25;
        this.bossRig.midGimbal.rotation.z = state.worldTime * (0.5 + b.phase * 0.32) * spinMul;
        this.bossRig.midGimbal.rotation.y = 0.55 + Math.cos(state.worldTime * 0.55) * 0.38;
        this.bossRig.shutterRing.rotation.x += dt * (1.2 + b.phase * 0.5) * spinMul;

        // Articulated aperture armor petals flare open on attack telegraph/beam/damage!
        const flareTarget = b.hurtFlash > 0.1 ? 0.92 : b.beamActive ? 0.72 : b.beamTelegraph > 0.05 ? 0.48 : 0.14 + Math.sin(state.worldTime * 2.2) * 0.06;
        for (let pi = 0; pi < this.bossRig.petals.length; pi++) {
          const pv = this.bossRig.petals[pi];
          pv.rotation.z += (flareTarget - pv.rotation.z) * Math.min(1, dt * 10);
        }

        // 4 orbiting satellite relay pylons accelerate & rise dynamically with boss phase
        for (let si = 0; si < this.bossRig.satellites.length; si++) {
          const sat = this.bossRig.satellites[si];
          const ang = state.worldTime * (0.7 + b.phase * 0.26) * spinMul + (si * Math.PI * 0.5);
          const orbitR = 4.35 + (b.phase >= 4 ? 0.45 : 0);
          sat.position.set(
            Math.cos(ang) * orbitR,
            Math.sin(ang * 1.15) * (orbitR * 0.55),
            Math.sin(ang) * 1.65
          );
          sat.rotation.y = -ang;
          sat.visible = !b.defeated;
        }

        this.bossRig.shieldRings.forEach((ring, idx) => {
          ring.visible = idx < b.hp;
          ring.rotation.x += dt * (0.5 + idx * 0.3) * spinMul;
          ring.rotation.y += dt * (0.8 - idx * 0.15) * spinMul;
        });

        // Awakening, phase transition & damage shockwave drama
        if (
          (b.active && !this.prevBossActive) ||
          (b.phase !== this.prevBossPhase && b.active) ||
          (b.hp < this.prevBossHp && b.active)
        ) {
          this.bossShockTimer = 1.0;
        }
        this.prevBossActive = b.active;
        this.prevBossPhase = b.phase;
        this.prevBossHp = b.hp;
        if (this.bossShockTimer > 0) {
          this.bossShockTimer = Math.max(0, this.bossShockTimer - dt * 1.15);
          const prog = 1 - this.bossShockTimer;
          const eased = 1 - Math.pow(1 - prog, 3);
          this.bossRig.phaseRing.visible = true;
          const rs = 1 + eased * 4.4;
          this.bossRig.phaseRing.scale.set(rs, rs, 1);
          const prMat = this.bossRig.phaseRing.material as THREE.MeshBasicMaterial;
          prMat.color.setHex(b.phase >= 4 ? 0xff2a5f : b.phase === 3 ? 0xf43f5e : b.phase === 2 ? 0xf59e0b : 0x38bdf8);
          prMat.opacity = this.bossShockTimer * this.bossShockTimer * 0.92;
        } else {
          this.bossRig.phaseRing.visible = false;
        }

        const bossHex =
          b.hurtFlash > 0.2
            ? 0xffffff
            : b.frozen
              ? 0x67e8f9
              : b.phase === 4
                ? 0xff2a5f
                : b.phase === 3
                  ? 0xf43f5e
                  : b.phase === 2
                    ? 0xf59e0b
                    : 0x38bdf8;
        this.bossRig.irisMat.color.setHex(bossHex);
        this.bossRig.irisMat.emissive.setHex(bossHex);
        this.bossRig.haloMat.color.setHex(bossHex);
        this.bossRig.haloMat.opacity = b.hurtFlash > 0.2 ? 0.68 : b.beamActive ? 0.52 : 0.28 + Math.sin(state.worldTime * 3.0) * 0.06;
        this.bossRig.coreHaloMat.color.setHex(b.hurtFlash > 0.2 ? 0xffffff : bossHex);
        this.bossRig.coreHaloMat.opacity = b.hurtFlash > 0.2 ? 0.85 : b.beamActive ? 0.75 : b.beamTelegraph > 0.05 ? 0.58 : 0.36;
        this.bossRig.coreMat.emissive.setHex(b.hurtFlash > 0.2 ? 0xf43f5e : b.phase === 4 ? 0x3f0a19 : 0x0b1220);
        this.bossRig.coreMat.emissiveIntensity = b.hurtFlash > 0.2 ? 2.4 : b.phase === 4 ? 1.25 : 0.65;

        const targetX = this.toX(state.player.x + state.player.w * 0.5);
        const targetY = this.toY(state.player.y + state.player.h * 0.5);
        this.bossRig.eyePivot.rotation.z = Math.atan2(targetY - by, targetX - bx);

        if (b.beamTarget && (b.beamActive || b.beamTelegraph > 0.05)) {
          const tx = this.toX(b.beamTarget.x);
          const ty = this.toY(b.beamTarget.y);
          const dx = tx - bx;
          const dy = ty - by;
          const dist = Math.max(0.1, Math.hypot(dx, dy));
          this.bossRig.beamMesh.visible = true;
          this.bossRig.beamMesh.position.set(bx + dx * 0.5, by + dy * 0.5, 0);
          this.bossRig.beamMesh.rotation.z = Math.atan2(dy, dx);
          this.bossRig.beamMesh.scale.set(dist, b.beamActive ? 2.4 : 0.35, b.beamActive ? 2.4 : 0.35);
          this.bossRig.beamMat.color.setHex(b.beamActive ? 0xfff1f2 : 0xfbbf24);
          this.bossRig.beamMat.opacity = b.beamActive ? 0.96 : 0.45 + b.beamTelegraph * 0.35;
        } else {
          this.bossRig.beamMesh.visible = false;
        }

        // Phase 4 Dual Sweep second beam!
        if (b.beamTargetB && (b.beamActive || b.beamTelegraph > 0.05)) {
          const tx2 = this.toX(b.beamTargetB.x);
          const ty2 = this.toY(b.beamTargetB.y);
          const dx2 = tx2 - bx;
          const dy2 = ty2 - by;
          const dist2 = Math.max(0.1, Math.hypot(dx2, dy2));
          this.bossRig.beamMeshB.visible = true;
          this.bossRig.beamMeshB.position.set(bx + dx2 * 0.5, by + dy2 * 0.5, 0);
          this.bossRig.beamMeshB.rotation.z = Math.atan2(dy2, dx2);
          this.bossRig.beamMeshB.scale.set(dist2, b.beamActive ? 2.2 : 0.35, b.beamActive ? 2.2 : 0.35);
          this.bossRig.beamMatB.color.setHex(b.beamActive ? 0xfecdd3 : 0xf59e0b);
          this.bossRig.beamMatB.opacity = b.beamActive ? 0.94 : 0.42 + b.beamTelegraph * 0.35;
        } else {
          this.bossRig.beamMeshB.visible = false;
        }
      }

      // Pooled boss projectiles
      let pCount = 0;
      for (let i = 0; i < b.projectiles.length && pCount < this.maxProjectiles; i++) {
        const bp = b.projectiles[i];
        _pos.set(this.toX(bp.x), this.toY(bp.y), 0.2);
        _quat.identity();
        const sc = (bp.radius / 10) * (1 + Math.sin(state.worldTime * 14 + i) * 0.12);
        _scale.set(sc, sc, sc);
        _mat4.compose(_pos, _quat, _scale);
        this.projMesh.setMatrixAt(pCount, _mat4);
        this.projMesh.setColorAt(pCount, _color.setHex(b.phase >= 4 ? 0xf43f5e : b.phase === 3 ? 0xfb7185 : 0xfbbf24));
        pCount++;
      }
      this.projMesh.count = pCount;
      if (pCount > 0 || this.prevProjCount > 0) {
        this.projMesh.instanceMatrix.needsUpdate = true;
        if (this.projMesh.instanceColor) this.projMesh.instanceColor.needsUpdate = true;
        this.prevProjCount = pCount;
      }
    } else if (this.prevProjCount > 0) {
      this.projMesh.count = 0;
      this.prevProjCount = 0;
    }

    // Animate background orbital ring & relay machinery + night dust
    for (let i = 0; i < this.bgMachinery.length; i++) {
      const m = this.bgMachinery[i];
      if (i === 0) {
        m.rotation.z = -0.18 + Math.sin(state.worldTime * 0.05) * 0.025;
      } else {
        m.rotation.z = state.worldTime * (i % 2 === 0 ? 0.08 : -0.06);
        m.rotation.y = Math.sin(state.worldTime * 0.18 + i) * 0.22;
      }
    }
    if (this.dustPoints) {
      this.dustPoints.position.y = Math.sin(state.worldTime * 0.32) * 0.65;
      (this.dustPoints.material as THREE.PointsMaterial).color.setHex(isB ? 0xfb7185 : theme.dustHex);
    }

    // Slanted 3D Rain streaks (skip vertex upload when frozen & camera stationary!)
    if (this.rainLines && this.rainPos && this.rainSpeeds && this.rainMat) {
      const camMoved =
        Math.abs(this.camPosX - this.lastRainCamX) > 0.02 ||
        Math.abs(this.camLookY - this.lastRainCamY) > 0.02;
      if (!state.timeFrozen || camMoved) {
        this.lastRainCamX = this.camPosX;
        this.lastRainCamY = this.camLookY;
        const rainMul = state.timeFrozen ? 0 : state.rewinding ? -1.45 : 1;
        const anchorX = this.camPosX;
        const anchorY = this.camLookY - 12;
        const count = state.qualityPerf
          ? Math.floor(this.rainSpeeds.length * 0.55)
          : this.rainSpeeds.length;
        for (let i = 0; i < count; i++) {
          const idx = i * 6;
          let x = this.rainPos[idx];
          let y = this.rainPos[idx + 1];
          const z = this.rainPos[idx + 2];
          const spd = this.rainSpeeds[i];
          x -= spd * 0.22 * dt * rainMul;
          y -= spd * dt * rainMul;
          if (y < anchorY - 4 || x < anchorX - 34) {
            x = anchorX - 18 + Math.random() * 58;
            y = anchorY + 26 + Math.random() * 10;
          } else if (y > anchorY + 38) {
            x = anchorX - 18 + Math.random() * 58;
            y = anchorY - 2;
          }
          const len = 1.2 + (i % 3) * 0.42;
          this.rainPos[idx] = x;
          this.rainPos[idx + 1] = y;
          this.rainPos[idx + 2] = z;
          this.rainPos[idx + 3] = x - len * 0.22;
          this.rainPos[idx + 4] = y - len;
          this.rainPos[idx + 5] = z;
        }
        this.rainLines.geometry.attributes.position.needsUpdate = true;
      }
      this.rainMat.color.setHex(state.timeFrozen ? 0xa5f3fc : state.rewinding ? 0xfbbf24 : isB ? 0xfb7185 : theme.rainHex);
      this.rainMat.opacity = state.timeFrozen ? 0.62 : isB ? 0.48 : theme.rainOpacity;
    }

    // Rain Splash Rings dancing across visible wet platform decks!
    if (this.splashMesh && this.splashTargets.length > 0 && !state.rewinding) {
      let sCount = 0;
      const dtMul = state.timeFrozen ? 0 : 1;
      for (let i = 0; i < this.splashMeta.length; i++) {
        const sm = this.splashMeta[i];
        sm.age += dt * dtMul;
        if (!sm.active || sm.age >= sm.life) {
          // Pick a nearby visible platform surface
          const tIdx = (i + Math.floor(state.worldTime * 7)) % this.splashTargets.length;
          const surf = this.splashTargets[tIdx];
          if (surf.maxX >= this.camPosX - 24 && surf.minX <= this.camPosX + 24) {
            sm.x = Math.max(surf.minX, Math.min(surf.maxX, this.camPosX - 18 + Math.random() * 36));
            sm.y = surf.y;
            sm.age = 0;
            sm.life = 0.28 + Math.random() * 0.24;
            sm.active = true;
          } else {
            sm.active = false;
            continue;
          }
        }
        const t = sm.age / sm.life;
        const sc = 0.35 + t * 1.15;
        _pos.set(sm.x, sm.y, (i % 3 - 1) * 0.72);
        _quat.identity();
        _scale.set(sc, 1, sc);
        _mat4.compose(_pos, _quat, _scale);
        this.splashMesh.setMatrixAt(sCount, _mat4);
        sCount++;
      }
      this.splashMesh.count = sCount;
      if (sCount > 0) this.splashMesh.instanceMatrix.needsUpdate = true;
      (this.splashMesh.material as THREE.MeshBasicMaterial).color.setHex(isB ? 0xfb7185 : 0xbae6fd);
    } else if (this.splashMesh) {
      this.splashMesh.count = 0;
    }

    // Animated Electrical Arcs crackling periodically in NULL or near high-energy events
    if (this.arcLines && this.arcPos && this.arcMat) {
      const triggerChance = isB ? 0.94 : 0.985;
      const showArc = !state.timeFrozen && (state.dimShiftPulse > 0.25 || Math.sin(state.worldTime * 19.3) > triggerChance);
      if (showArc) {
        const ax = this.camPosX + Math.sin(state.worldTime * 7.1) * 14;
        const ayTop = this.camLookY + 14;
        const ayBot = this.camLookY - 2;
        const segs = 12;
        let cx = ax;
        let cy = ayTop;
        for (let i = 0; i < segs; i++) {
          const t = (i + 1) / segs;
          const nx = ax + (Math.random() - 0.5) * 3.8 * (1 - t * 0.25);
          const ny = ayTop + (ayBot - ayTop) * t;
          this.arcPos[i * 6] = cx;
          this.arcPos[i * 6 + 1] = cy;
          this.arcPos[i * 6 + 2] = -6;
          this.arcPos[i * 6 + 3] = nx;
          this.arcPos[i * 6 + 4] = ny;
          this.arcPos[i * 6 + 5] = -6;
          cx = nx;
          cy = ny;
        }
        this.arcLines.geometry.attributes.position.needsUpdate = true;
        this.arcMat.color.setHex(isB ? 0xf43f5e : 0x7dd3fc);
        this.arcMat.opacity = 0.85;
        this.lightningFlash = Math.max(this.lightningFlash, state.dimShiftPulse > 0.25 ? 0.42 : 0.72);
      } else {
        this.arcMat.opacity = Math.max(0, this.arcMat.opacity - dt * 10);
      }
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
    }

    // Update Protagonist Rig (ECHO-09) with smooth damped turning, sprint lean & 4-way gravity
    const p = state.player;
    const px = this.toX(p.x + p.w * 0.5);
    const pCenterY = this.toY(p.y + p.h * 0.5);
    const pyBottom = p.gravity === 1 ? this.toY(p.y + p.h) : this.toY(p.y);
    this.playerRig.root.visible = p.anim !== 'dead';

    const smoothRotDamp = 1 - Math.exp(-14 * dt);
    const targetRootRotZ =
      p.gravityAxis === 'right' ? Math.PI * 0.5 : p.gravityAxis === 'left' ? -Math.PI * 0.5 : 0;
    this.smoothRootRotZ += (targetRootRotZ - this.smoothRootRotZ) * smoothRotDamp;

    if (p.gravityAxis === 'left' || p.gravityAxis === 'right') {
      this.playerRig.root.position.set(
        p.gravityAxis === 'right' ? this.toX(p.x + p.w) : this.toX(p.x),
        pCenterY,
        0
      );
      this.playerRig.root.rotation.z = this.smoothRootRotZ;
      this.playerRig.body.scale.set(p.scaleX, p.scaleY, 1);
    } else {
      this.playerRig.root.position.set(px, pyBottom, 0);
      this.playerRig.root.rotation.z = this.smoothRootRotZ;
      this.playerRig.body.scale.set(p.scaleX, p.gravity * p.scaleY, 1);
    }

    // Smoothly turn character body instead of snapping instantaneously
    const targetFacingY = p.facing === 1 ? 0 : Math.PI;
    this.smoothFacingY += (targetFacingY - this.smoothFacingY) * (1 - Math.exp(-18 * dt));
    this.playerRig.body.rotation.y = this.smoothFacingY;

    // Subtle athletic forward lean proportional to horizontal run velocity
    const speedRatio = Math.max(-1, Math.min(1, p.vx / 280));
    const targetLean = p.anim === 'run' ? -Math.abs(speedRatio) * 0.14 : p.anim === 'jump' ? -0.06 : 0;
    this.smoothLeanZ += (targetLean - this.smoothLeanZ) * (1 - Math.exp(-12 * dt));
    this.playerRig.body.rotation.z = this.smoothLeanZ;

    // Dimension Shift shockwave rift ring with easeOutCubic expansion
    const riftMat = this.dimRiftRing.material as THREE.MeshBasicMaterial;
    if (state.dimShiftPulse > 0.02) {
      const progress = 1 - state.dimShiftPulse;
      const eased = 1 - Math.pow(1 - progress, 3);
      this.dimRiftRing.visible = true;
      this.dimRiftRing.position.set(px, pCenterY, 0.25);
      const s = 1 + eased * 10.5;
      this.dimRiftRing.scale.set(s, s, 1);
      riftMat.color.setHex(isB ? 0xfb7185 : 0x38bdf8);
      riftMat.opacity = state.dimShiftPulse * state.dimShiftPulse * 0.78;
    } else {
      this.dimRiftRing.visible = false;
    }

    this.playerRig.trimMat.color.copy(accentColor);
    this.playerRig.trimMat.emissive.copy(accentColor);
    this.playerRig.visorMat.emissive.copy(accentColor);
    this.playerLight.position.set(px, this.toY(p.y + p.h * 0.5), 2.4);

    // Distance-synced smooth gait animation with gentle limb damping & subtle vertical look pitch
    const runSwing = p.anim === 'run' ? Math.sin(p.walkDistance * 0.14) : 0;
    const idleBob = p.anim === 'idle' ? Math.sin(p.animTime * 3.0) * 0.032 : 0;
    this.playerRig.head.position.y = 1.3 + idleBob;
    const targetHeadPitch = p.anim === 'jump' ? 0.14 : p.anim === 'fall' ? -0.18 : 0;
    this.playerRig.head.rotation.z += (targetHeadPitch - this.playerRig.head.rotation.z) * (1 - Math.exp(-10 * dt));
    const legDamp = 1 - Math.exp(-16 * dt);
    const tLL = p.anim === 'run' ? runSwing * 0.76 : p.anim === 'jump' ? 0.36 : p.anim === 'fall' ? 0.16 : -0.04;
    const tRL = p.anim === 'run' ? -runSwing * 0.76 : p.anim === 'fall' ? -0.34 : p.anim === 'jump' ? -0.18 : 0.04;
    const tLA = p.anim === 'run' ? -runSwing * 0.68 : p.anim === 'jump' ? -0.45 : p.anim === 'fall' ? 0.5 : -0.06;
    const tRA = p.anim === 'run' ? runSwing * 0.68 : p.anim === 'jump' ? 0.45 : p.anim === 'fall' ? -0.5 : 0.06;
    this.playerRig.leftLeg.rotation.z += (tLL - this.playerRig.leftLeg.rotation.z) * legDamp;
    this.playerRig.rightLeg.rotation.z += (tRL - this.playerRig.rightLeg.rotation.z) * legDamp;
    this.playerRig.leftArm.rotation.z += (tLA - this.playerRig.leftArm.rotation.z) * legDamp;
    this.playerRig.rightArm.rotation.z += (tRA - this.playerRig.rightArm.rotation.z) * legDamp;

    // Dynamic trench coat-tail billowing + spinning chronos dorsal ring
    const windBillow =
      p.anim === 'run'
        ? 0.46 + Math.abs(runSwing) * 0.24
        : p.anim === 'jump'
          ? 0.65
          : p.anim === 'fall'
            ? 0.92
            : 0.2 + Math.sin(state.worldTime * 3.1) * 0.08;
    this.playerRig.coatLeft.rotation.z += (windBillow - this.playerRig.coatLeft.rotation.z) * legDamp;
    this.playerRig.coatRight.rotation.z += ((windBillow * 0.88 + 0.04) - this.playerRig.coatRight.rotation.z) * legDamp;
    this.playerRig.packRing.rotation.x += dt * (state.rewinding ? -9 : state.timeFrozen ? 0.25 : p.anim === 'run' ? 4.2 : 1.8);

    // Keep ability VFX centered on The Runner in normal, inverted, and sideways gravity
    const localCenterY =
      p.gravityAxis === 'left' || p.gravityAxis === 'right' ? 0 : p.gravity * 0.9;
    this.playerRig.auraRing.position.y = localCenterY;
    this.playerRig.stasisDome.position.y = localCenterY;
    this.playerRig.stasisNodes.position.y = localCenterY;
    this.playerRig.grvStreaks.position.y = localCenterY;

    // Reality manipulation aura ring (amber reverse temporal pulse during REW!)
    const auraMat = this.playerRig.auraRing.material as THREE.MeshBasicMaterial;
    if (state.rewinding) {
      const rewWave = (state.worldTime * 3.6) % 1;
      auraMat.color.setHex(0xf59e0b);
      auraMat.opacity = (1 - rewWave) * 0.72;
      const rs = 2.6 - rewWave * 1.55;
      this.playerRig.auraRing.scale.set(rs, rs, rs);
    } else if (p.glitchAnimTimer > 0) {
      auraMat.color.copy(accentColor);
      auraMat.opacity = Math.min(0.88, p.glitchAnimTimer * 3.8);
      const s = 1 + (0.26 - p.glitchAnimTimer) * 4.5;
      this.playerRig.auraRing.scale.set(s, s, s);
    } else {
      auraMat.opacity = 0;
    }

    // Time Freeze glacial stasis dome + rotating hexagonal crystal shards around THE RUNNER
    const domeMat = this.playerRig.stasisDome.material as THREE.MeshBasicMaterial;
    const targetDome = state.timeFrozen ? 0.2 : 0;
    domeMat.opacity += (targetDome - domeMat.opacity) * Math.min(1, dt * 10);
    this.playerRig.stasisDome.visible = domeMat.opacity > 0.01;
    this.playerRig.stasisDome.rotation.y = state.worldTime * 0.45;
    this.playerRig.stasisNodes.visible = domeMat.opacity > 0.02;
    if (this.playerRig.stasisNodes.visible) {
      this.playerRig.stasisNodes.rotation.y = -state.worldTime * 1.35;
      this.playerRig.stasisNodes.rotation.z = Math.sin(state.worldTime * 1.1) * 0.14;
      const sMat = (this.playerRig.stasisNodes.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
      sMat.opacity = Math.min(0.92, domeMat.opacity * 3.8);
    }

    // Gravity Shift directional energy flux streaks
    if (p.gravityAxis !== this.prevGravityAxis) {
      this.prevGravityAxis = p.gravityAxis;
      this.grvPulseTimer = 0.62;
    }
    const inNonDefaultGrav = p.gravityAxis !== 'down';
    if (this.grvPulseTimer > 0) {
      this.grvPulseTimer = Math.max(0, this.grvPulseTimer - dt);
    }
    const targetGrvAlpha = this.grvPulseTimer > 0 ? this.grvPulseTimer * 1.25 : inNonDefaultGrav ? 0.26 : 0;
    this.playerRig.grvStreaks.visible = targetGrvAlpha > 0.02 && p.anim !== 'dead';
    if (this.playerRig.grvStreaks.visible) {
      const gMat = (this.playerRig.grvStreaks.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
      gMat.opacity = Math.min(0.85, targetGrvAlpha);
      gMat.color.setHex(inNonDefaultGrav ? 0x2dd4bf : 0x38bdf8);
      const streakDir = p.gravity === -1 ? 1 : -1;
      for (let i = 0; i < this.playerRig.grvStreaks.children.length; i++) {
        const st = this.playerRig.grvStreaks.children[i];
        st.position.y += streakDir * (5.2 + (i % 3) * 1.8) * dt;
        if (st.position.y > 1.35) st.position.y = -1.1;
        if (st.position.y < -1.1) st.position.y = 1.35;
      }
    }

    // Temporal Afterimage Ghost Silhouettes (REW, FRZ, DIM, fast sprints!)
    const showGhosts = state.rewinding || state.dimShiftPulse > 0.1 || Math.abs(p.vx) > 210;
    this.afterimageAccum += dt;
    if (this.afterimageAccum >= 0.045) {
      this.afterimageAccum = 0;
      for (let i = this.afterimageHistory.length - 1; i > 0; i--) {
        const src = this.afterimageHistory[i - 1];
        const dst = this.afterimageHistory[i];
        dst.x = src.x;
        dst.y = src.y;
        dst.rotY = src.rotY;
        dst.rotZ = src.rotZ;
        dst.active = src.active;
      }
      this.afterimageHistory[0] = {
        x: px,
        y: pCenterY,
        rotY: this.smoothFacingY,
        rotZ: this.smoothLeanZ,
        active: showGhosts && p.anim !== 'dead',
      };
    }
    const ghostHex = state.rewinding ? 0xf59e0b : isB ? 0xf43f5e : 0x38bdf8;
    for (let i = 0; i < this.afterimageMeshes.length; i++) {
      const m = this.afterimageMeshes[i];
      const h = this.afterimageHistory[i];
      const mat = m.material as THREE.MeshBasicMaterial;
      if (h && h.active) {
        m.visible = true;
        m.position.set(h.x, h.y, -0.25 - i * 0.06);
        m.rotation.set(0, h.rotY, h.rotZ);
        const gs = state.rewinding ? 1.08 - i * 0.07 : 1 - i * 0.05;
        m.scale.set(gs, gs, gs);
        mat.color.setHex(ghostHex);
        mat.opacity = Math.max(0, (0.34 - i * 0.065) * (state.rewinding ? 1.35 : 1));
      } else {
        m.visible = false;
      }
    }

    // Trailing 3D scarf ribbon
    for (let i = 0; i < this.playerRig.scarfMeshes.length; i++) {
      const m = this.playerRig.scarfMeshes[i];
      const pt = p.scarf[i];
      if (!pt || p.anim === 'dead') {
        m.visible = false;
        continue;
      }
      m.visible = true;
      m.position.set(this.toX(pt.x), this.toY(pt.y), -0.2);
    }

    // Ray-projected grounded contact shadow beneath THE RUNNER (stays anchored below player in mid-air!)
    const shadowMat = this.playerRig.contactShadow.material as THREE.MeshBasicMaterial;
    if (p.anim === 'dead' || p.gravityAxis === 'left' || p.gravityAxis === 'right') {
      this.playerRig.contactShadow.visible = false;
    } else if (p.grounded) {
      this.playerRig.contactShadow.visible = true;
      this.playerRig.contactShadow.position.set(px, pyBottom + (p.gravity === 1 ? 0.04 : -0.04), 0);
      this.playerRig.contactShadow.scale.set(p.scaleX * 1.05, 1, 1);
      shadowMat.opacity = 0.9;
    } else if (p.gravity === 1) {
      const groundY = this.findGroundYBelow(px, pyBottom, 0.52, 12.5, state);
      if (groundY !== null) {
        const drop = Math.max(0, pyBottom - groundY);
        const fade = Math.max(0.12, 1 - drop / 12.5);
        this.playerRig.contactShadow.visible = true;
        this.playerRig.contactShadow.position.set(px, groundY + 0.04, 0);
        this.playerRig.contactShadow.scale.setScalar(1 + drop * 0.075);
        shadowMat.opacity = 0.85 * fade * fade;
      } else {
        this.playerRig.contactShadow.visible = false;
      }
    } else {
      this.playerRig.contactShadow.visible = false;
    }

    // Update Instanced 3D particles with offscreen culling & dirty-upload guard
    const items = state.particles.items;
    let activeIdx = 0;
    const minVisX = this.camPosX - 30;
    const maxVisX = this.camPosX + 30;
    const minVisY = this.camLookY - 22;
    const maxVisY = this.camLookY + 26;
    for (let i = 0; i < items.length && activeIdx < this.particleCount; i++) {
      const pt = items[i];
      if (!pt.active) continue;
      const wx = this.toX(pt.x);
      if (wx < minVisX || wx > maxVisX) continue;
      const wy = this.toY(pt.y);
      if (wy < minVisY || wy > maxVisY) continue;
      const lifeRatio = Math.max(0.01, pt.life / pt.maxLife);
      _pos.set(wx, wy, Math.sin(i * 1.7) * 0.9);
      _euler.set(pt.life * 4, pt.life * 3, 0);
      _quat.setFromEuler(_euler);
      const sc = (pt.size / 4) * lifeRatio * 1.4;
      _scale.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scale);
      this.particleMesh.setMatrixAt(activeIdx, _mat4);
      this.particleMesh.setColorAt(activeIdx, _color.set(pt.color));
      activeIdx++;
    }
    this.particleMesh.count = activeIdx;
    if (activeIdx > 0 || this.prevParticleCount > 0) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
      this.prevParticleCount = activeIdx;
    }

    // Smooth exponential camera follow + cinematic perspective offset
    let targetX: number;
    let targetY: number;
    let targetZ: number;
    let lookX: number;
    let lookY: number;

    if (state.isTitleScreen) {
      const sway = Math.sin(state.worldTime * 0.25) * 1.15;
      targetX = 14 + sway;
      targetY = this.toY(state.level.spawn.y) + 6.4;
      targetZ = 22.8;
      lookX = 14.5 + sway * 0.45;
      lookY = this.toY(state.level.spawn.y) + 2.65;
    } else {
      const pCenterY = this.toY(p.y + p.h * 0.5);
      const velLookX = Math.max(-2.6, Math.min(2.6, p.vx * 0.0085));
      const velLookY = Math.max(-1.05, Math.min(1.05, -p.vy * 0.0022));
      const bossFocus = Boolean(state.boss && state.boss.active && !state.boss.defeated);
      if (bossFocus && state.boss) {
        const bx = this.toX(state.boss.x);
        const by = this.toY(state.boss.y);
        targetX = px * 0.68 + bx * 0.32;
        targetY = pCenterY * 0.65 + by * 0.35 + 3.4;
        targetZ = 24.6;
        lookX = px * 0.58 + bx * 0.42;
        lookY = pCenterY * 0.58 + by * 0.42 + 0.65;
      } else {
        targetX = px + p.facing * 2.5 + velLookX;
        // Elevated 2.5D perspective shows BOTH wet landing decks AND armored front/side faces!
        targetY = pCenterY + 4.35 + velLookY;
        targetZ = 21.4;
        lookX = px + p.facing * 2.15 + velLookX * 0.85;
        lookY = pCenterY + 1.05 + velLookY * 0.55;
      }
    }

    if (!this.camInitialized) {
      this.camInitialized = true;
      this.camPosX = targetX;
      this.camPosY = targetY;
      this.camPosZ = targetZ;
      this.camLookX = lookX;
      this.camLookY = lookY;
    } else {
      const damp = 1 - Math.exp(-5.8 * dt);
      this.camPosX += (targetX - this.camPosX) * damp;
      this.camPosY += (targetY - this.camPosY) * damp;
      this.camPosZ += (targetZ - this.camPosZ) * damp;
      this.camLookX += (lookX - this.camLookX) * damp;
      this.camLookY += (lookY - this.camLookY) * damp;
    }

    // Dynamic Cinematic FOV zoom punches (DIM rift warp, FRZ focus, Boss vault vista)
    const bossActive = Boolean(state.boss && state.boss.active && !state.boss.defeated);
    _camTargetFov.value = state.isTitleScreen
      ? 46
      : bossActive
        ? 50
        : state.dimShiftPulse > 0.12
          ? 45 + state.dimShiftPulse * 5.2
          : state.timeFrozen
            ? 41.5
            : 45;
    if (Math.abs(_camTargetFov.value - this.camFov) > 0.04) {
      this.camFov += (_camTargetFov.value - this.camFov) * (1 - Math.exp(-7 * dt));
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }

    // Subtle cinematic roll when gravity is inverted, wall-walking, or rewinding
    const targetRoll = state.rewinding
      ? 0.016
      : p.gravityAxis === 'right'
        ? -0.025
        : p.gravityAxis === 'left'
          ? 0.025
          : p.gravity === -1
            ? 0.032
            : 0;
    this.camRoll += (targetRoll - this.camRoll) * (1 - Math.exp(-4.5 * dt));

    // Trauma shake
    const shake = state.trauma * state.trauma * 0.5;
    const sx = shake > 0.01 ? (Math.random() * 2 - 1) * shake : 0;
    const sy = shake > 0.01 ? (Math.random() * 2 - 1) * shake : 0;

    this.camera.position.set(this.camPosX + sx, this.camPosY + sy, this.camPosZ);
    this.camera.lookAt(this.camLookX, this.camLookY, 0);
    this.camera.rotation.z += this.camRoll;

    // Directional off-axis key light anchored to biome angle so top, front & side faces carve crisp 3D volume
    this.keyLight.position.set(
      px + theme.keyOffsetX,
      this.camLookY + theme.keyOffsetY,
      theme.keyOffsetZ
    );
    this.keyLight.target.position.set(px, this.camLookY, 0);

    // Real 3D camera-relative depth anchoring (true perspective parallax across all 3D layers!)
    const camYRel = this.camLookY - 7.5;
    if (this.skyDome) {
      this.skyDome.mesh.position.copy(this.camera.position);
    }
    this.skyGroup.position.x = this.camPosX * 0.62;
    this.midCityGroup.position.x = this.camPosX * 0.34;
    if (this.biomeWorlds) {
      this.biomeWorlds.root.position.x = this.camPosX * 0.24;
    }
    this.depthMidGroup.position.set(this.camPosX * 0.42, camYRel * 0.24, 0);
    this.nearBgGroup.position.x = this.camPosX * 0.16;
    this.fgParallaxGroup.position.x = -this.camPosX * 0.18;
    this.depthForeGroup.position.set(-this.camPosX * 0.22, -camYRel * 0.18, 0);

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.clearLevelMeshes();
    this.textures.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.projMesh.geometry.dispose();
    (this.projMesh.material as THREE.Material).dispose();
    this.dimRiftRing.geometry.dispose();
    (this.dimRiftRing.material as THREE.Material).dispose();
    if (this.dustPoints) {
      this.dustPoints.geometry.dispose();
      (this.dustPoints.material as THREE.Material).dispose();
    }
    if (this.transitTrails) {
      this.transitTrails.geometry.dispose();
      (this.transitTrails.material as THREE.Material).dispose();
    }
    if (this.splashMesh) {
      this.splashMesh.geometry.dispose();
      (this.splashMesh.material as THREE.Material).dispose();
    }
    const disposeGroupDeep = (grp: THREE.Group) => {
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      grp.traverse((obj) => {
        const m = obj as THREE.Mesh & THREE.Line & THREE.Sprite;
        if ((m.isMesh || m.isLine) && m.geometry) geos.add(m.geometry);
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mm) => mats.add(mm));
          else mats.add(m.material);
        }
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((mm) => mm.dispose());
    };
    disposeGroupDeep(this.skyGroup);
    disposeGroupDeep(this.midCityGroup);
    disposeGroupDeep(this.depthMidGroup);
    disposeGroupDeep(this.nearBgGroup);
    disposeGroupDeep(this.fgParallaxGroup);
    disposeGroupDeep(this.depthForeGroup);
    disposeGroupDeep(this.playerRig.root);
    this.playerRig.contactShadow.geometry.dispose();
    (this.playerRig.contactShadow.material as THREE.Material).dispose();
    for (const sm of this.playerRig.scarfMeshes) {
      sm.geometry.dispose();
    }
    this.cityMat?.dispose();
    this.cityCurtainMat?.dispose();
    this.farCityMat?.dispose();
    this.lampHaloMat?.dispose();
    this.cloudMat?.dispose();
    this.skyDome?.dispose();
    this.skyDome = null;
    this.biomeWorlds?.dispose();
    this.biomeWorlds = null;
    if (this.starPoints) {
      this.starPoints.geometry.dispose();
      (this.starPoints.material as THREE.Material).dispose();
    }
    if (this.horizonMist) {
      this.horizonMist.geometry.dispose();
      (this.horizonMist.material as THREE.Material).dispose();
    }
    if (this.rainLines) {
      this.rainLines.geometry.dispose();
      (this.rainLines.material as THREE.Material).dispose();
    }
    if (this.arcLines) {
      this.arcLines.geometry.dispose();
      (this.arcLines.material as THREE.Material).dispose();
    }
    if (this.transitPods) {
      this.transitPods.geometry.dispose();
      (this.transitPods.material as THREE.Material).dispose();
    }
    if (this.nullShards) {
      this.nullShards.geometry.dispose();
      (this.nullShards.material as THREE.Material).dispose();
    }
    if (this.nullRifts) {
      this.nullRifts.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
      this.nullRiftMat?.dispose();
    }
    for (const m of this.afterimageMeshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    for (const grp of this.bgMachinery) {
      grp.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
    }
    this.bgMachinery = [];
    if (this.envTexture) {
      this.envTexture.dispose();
      this.envTexture = null;
    }
    this.scene.environment = null;
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
