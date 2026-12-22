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
import { createProceduralTextures, type ProceduralTextureSet } from './textures3d';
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
const SLAB_DEPTH = 2.9;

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
  bodyMat: THREE.MeshStandardMaterial;
  cap: THREE.Mesh;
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
  private playerLight: THREE.PointLight;
  private portalLight: THREE.PointLight;

  private levelGroup = new THREE.Group();
  private skyGroup = new THREE.Group();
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
  private crateMeshes: Array<{ group: THREE.Group; edgeMat: THREE.MeshStandardMaterial; phase: 'both' | 'A' | 'B' }> = [];
  private portalObj: ReturnType<typeof buildExitPortalMesh> | null = null;
  private bossRig: BossRig | null = null;
  private hintSprites: THREE.Sprite[] = [];
  private gravityZoneMeshes: THREE.Mesh[] = [];
  private bgMachinery: THREE.Group[] = [];
  private dustPoints: THREE.Points | null = null;
  private cityInstanced: THREE.InstancedMesh | null = null;
  private cityMat: THREE.MeshStandardMaterial | null = null;
  private orbitalRingMat: THREE.MeshBasicMaterial | null = null;
  private shaftMats: THREE.MeshBasicMaterial[] = [];
  private beacons: THREE.Mesh[] = [];
  private beaconMat: THREE.MeshBasicMaterial | null = null;
  private transitPods: THREE.InstancedMesh | null = null;
  private transitMeta: Array<{ x: number; y: number; z: number; speed: number; scale: number }> = [];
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

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
    });

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = _curBgColor.clone();
    this.fog = new THREE.FogExp2(0x040a14, 0.0095);
    this.scene.fog = this.fog;

    // Mandatory studio environment reflection map for metallic bevels & visors
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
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

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 1.45);
    this.rimLight.position.set(-14, 12, -16);
    this.scene.add(this.rimLight);

    // Active dynamic point lights (budget <= 4)
    this.playerLight = new THREE.PointLight(0x38bdf8, 6.2, 13.5, 1.35);
    this.scene.add(this.playerLight);
    this.portalLight = new THREE.PointLight(0x34d399, 9.0, 18, 1.3);
    this.scene.add(this.portalLight);

    // Build distant night sky dome + stars + monolithic city skyline
    this.scene.add(this.skyGroup);
    this.buildNightBackdrop();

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
    // Crisp optical-bokeh starfield with subtle astronomical color temperatures
    const starCount = 520;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const tmpCol = new THREE.Color();
    for (let i = 0; i < starCount; i++) {
      positions[i * 3] = -52 + Math.random() * 170;
      positions[i * 3 + 1] = 8 + Math.random() * 48;
      positions[i * 3 + 2] = -46 - Math.random() * 68;
      const t = Math.random();
      if (t > 0.85) tmpCol.setHex(0xbae6fd);
      else if (t < 0.1) tmpCol.setHex(0xfde68a);
      else tmpCol.setHex(0xf1f5ff);
      const bright = 0.52 + Math.random() * 0.48;
      colors[i * 3] = tmpCol.r * bright;
      colors[i * 3 + 1] = tmpCol.g * bright;
      colors[i * 3 + 2] = tmpCol.b * bright;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 1.0,
      map: this.textures.softGlowDot,
      vertexColors: true,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.starPoints = new THREE.Points(starGeo, starMat);
    this.skyGroup.add(this.starPoints);

    // Monumental Orbital Megastructure Halo arcing dramatically across the upper heavens
    const orbitalGrp = new THREE.Group();
    const orbCore = new THREE.Mesh(
      new THREE.TorusGeometry(48, 0.72, 10, 96),
      new THREE.MeshBasicMaterial({ color: 0x091628, transparent: true, opacity: 0.82, fog: false })
    );
    this.orbitalRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const orbTrim = new THREE.Mesh(new THREE.TorusGeometry(47.2, 0.14, 6, 96), this.orbitalRingMat);
    orbitalGrp.add(orbCore, orbTrim);
    orbitalGrp.position.set(28, -8, -84);
    orbitalGrp.rotation.set(0.32, 0.14, -0.18);
    this.skyGroup.add(orbitalGrp);
    this.bgMachinery.push(orbitalGrp);

    // Luminous full moon with cratered lunar surface & soft atmospheric radial halo
    const moonGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 28),
      new THREE.MeshBasicMaterial({
        map: this.textures.moonGlowMap,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    );
    moonGlow.position.set(30, 26, -78);
    this.skyGroup.add(moonGlow);

    const moon = new THREE.Mesh(
      new THREE.PlaneGeometry(7.1, 7.1),
      new THREE.MeshBasicMaterial({
        map: this.textures.moonSurfaceMap,
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
        fog: false,
      })
    );
    moon.position.set(30, 26, -77);
    this.skyGroup.add(moon);

    // Brutalist Megastructure Skyline + Rooftop Aviation Beacons + Skybridges
    const towerCount = 64;
    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    this.cityMat = new THREE.MeshStandardMaterial({
      color: 0x060d18,
      map: this.textures.cityWindowMapA,
      emissive: 0x3b82f6,
      emissiveMap: this.textures.cityWindowMapA,
      emissiveIntensity: 0.95,
      roughness: 0.62,
      metalness: 0.38,
    });
    const inst = new THREE.InstancedMesh(towerGeo, this.cityMat, towerCount);
    this.beaconMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.9,
      fog: false,
    });
    const beaconGeo = new THREE.SphereGeometry(0.18, 6, 6);
    const bridgeMat = new THREE.MeshStandardMaterial({
      color: 0x091422,
      metalness: 0.72,
      roughness: 0.45,
    });

    let seed = 4207;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    let prevTopX = 0;
    let prevTopY = 0;
    let prevZ = -40;
    for (let i = 0; i < towerCount; i++) {
      const w = 3.0 + rand() * 5.6;
      const h = 13 + rand() * 22;
      const d = 3.2 + rand() * 4.8;
      const x = -42 + i * 2.55 + (rand() - 0.5) * 2.0;
      const z = -28 - rand() * 36;
      const topY = h - 12.5;
      _pos.set(x, h * 0.5 - 12.5, z);
      _scale.set(w, h, d);
      _quat.identity();
      _mat4.compose(_pos, _quat, _scale);
      inst.setMatrixAt(i, _mat4);
      const tint = new THREE.Color().setHSL(0.58 + (rand() - 0.5) * 0.08, 0.35, 0.55 + rand() * 0.35);
      inst.setColorAt(i, tint);

      // Pulsing aviation warning beacons on tall spires
      if (h > 26 && this.beacons.length < 14) {
        const b = new THREE.Mesh(beaconGeo, this.beaconMat);
        b.position.set(x, topY + 0.3, z);
        this.skyGroup.add(b);
        this.beacons.push(b);
      }

      // Elevated brutalist skybridge spans connecting megastructures
      if (i > 0 && i % 6 === 0 && Math.abs(prevZ - z) < 16) {
        const span = Math.hypot(x - prevTopX, 0);
        if (span > 4 && span < 26) {
          const bridge = new THREE.Mesh(new THREE.BoxGeometry(span, 0.55, 1.0), bridgeMat);
          bridge.position.set((x + prevTopX) * 0.5, Math.min(topY, prevTopY) - 3.5, (z + prevZ) * 0.5);
          this.skyGroup.add(bridge);
        }
      }
      prevTopX = x;
      prevTopY = topY;
      prevZ = z;
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    this.cityInstanced = inst;
    this.skyGroup.add(inst);

    // Sweeping Diagonal Volumetric God-Ray Light Shafts slicing across the rain!
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.textures.lightShaftMap,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      });
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(13 + (i % 2) * 5, 62), mat);
      shaft.position.set(-8 + i * 26, 17, -21 - (i % 2) * 8);
      shaft.rotation.z = -0.34 + (i % 2) * 0.08;
      this.skyGroup.add(shaft);
      this.shaftMats.push(mat);
    }

    // Distant Moving Aerial Transit Pods drifting horizontally across sky corridors
    const podCount = 16;
    const podGeo = new THREE.BoxGeometry(1.15, 0.16, 0.26);
    const podMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    this.transitPods = new THREE.InstancedMesh(podGeo, podMat, podCount);
    this.transitPods.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.transitPods.frustumCulled = false;
    for (let i = 0; i < podCount; i++) {
      this.transitMeta.push({
        x: -36 + Math.random() * 140,
        y: 3 + Math.random() * 20,
        z: -24 - Math.random() * 24,
        speed: (Math.random() > 0.5 ? 1 : -1) * (1.8 + Math.random() * 3.8),
        scale: 0.65 + Math.random() * 0.85,
      });
    }
    this.skyGroup.add(this.transitPods);

    // Subtle atmospheric horizon mist plane separating foreground platforms from skyline
    this.horizonMistMat = new THREE.MeshBasicMaterial({
      map: this.textures.horizonMistMap,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      fog: false,
    });
    this.horizonMist = new THREE.Mesh(new THREE.PlaneGeometry(210, 32), this.horizonMistMat);
    this.horizonMist.position.set(36, 5.2, -23);
    this.skyGroup.add(this.horizonMist);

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
        // Sharp side hairline branch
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

    // Distant recessed industrial relay gyro-rings blended softly behind skyline
    const mechMat = new THREE.MeshStandardMaterial({
      color: 0x091322,
      metalness: 0.78,
      roughness: 0.36,
      transparent: true,
      opacity: 0.28,
    });
    const mechGlowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(5.6 + i * 1.0, 0.13, 10, 48), mechMat);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(4.7 + i * 1.0, 0.045, 8, 42), mechGlowMat);
      g.add(ring, inner);
      g.position.set(10 + i * 25, 11 + (i % 2) * 3.5, -26 - (i % 2) * 6);
      this.skyGroup.add(g);
      this.bgMachinery.push(g);
    }

    // Soft floating atmospheric night dust / bokeh particles
    const dustCount = this.isSoftwareGl ? 60 : 120;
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
      size: 0.42,
      map: this.textures.softGlowDot,
      transparent: true,
      opacity: 0.42,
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
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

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

  private clearLevelMeshes(): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    this.levelGroup.traverse((obj) => {
      const meshLike = obj as THREE.Mesh & THREE.Line;
      if (meshLike.isMesh || meshLike.isLine) {
        if (meshLike.geometry) geos.add(meshLike.geometry);
        if (Array.isArray(meshLike.material)) {
          meshLike.material.forEach((m) => mats.add(m));
        } else if (meshLike.material) {
          mats.add(meshLike.material);
        }
      }
    });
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
  }

  private buildLevel(level: LevelDef): void {
    this.clearLevelMeshes();
    this.builtLevelId = level.id;
    this.worldH = level.worldHeight;
    this.camInitialized = false;

    // 1. Static & crumble platforms
    for (const p of level.platforms) {
      const phase = p.phase ?? 'both';
      const w = p.w * WORLD_SCALE;
      const h = p.h * WORLD_SCALE;
      const cx = this.toX(p.x + p.w * 0.5);
      const cy = this.toY(p.y + p.h * 0.5);

      const group = new THREE.Group();
      group.position.set(cx, cy, 0);

      const isPhase = phase === 'A' || phase === 'B' || p.kind === 'glass';
      const isCrumble = p.kind === 'crumble';
      const baseColor = isCrumble
        ? 0x3b2c20
        : phase === 'B'
          ? 0x3c1828
          : phase === 'A'
            ? 0x13334c
            : 0x1a2838;
      const trimColor = isCrumble
        ? 0xf59e0b
        : phase === 'B'
          ? 0xfb7185
          : phase === 'A'
            ? 0x38bdf8
            : 0x38bdf8;

      const bodyGeo = new THREE.BoxGeometry(w, h, SLAB_DEPTH);
      scaleBoxUVs(bodyGeo, w, h, SLAB_DEPTH, 4.4);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        map: phase === 'B' ? this.textures.panelColorB : this.textures.panelColorA,
        normalMap: this.textures.panelNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: this.textures.panelRoughness,
        roughness: isPhase ? 0.36 : 0.62,
        metalness: isPhase ? 0.62 : 0.34,
        envMapIntensity: isPhase ? 1.35 : 0.95,
        transparent: isPhase || isCrumble,
        opacity: 1,
      });
      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      bodyMesh.castShadow = !isPhase;
      bodyMesh.receiveShadow = true;
      group.add(bodyMesh);

      // Realistic wet-slate top walkway deck (replaces blown-out flat glowing slab!)
      const capGeo = new THREE.BoxGeometry(w + 0.02, 0.12, SLAB_DEPTH + 0.03);
      scaleBoxUVs(capGeo, w, 0.12, SLAB_DEPTH, 3.6);
      const capMat = new THREE.MeshStandardMaterial({
        color: isCrumble ? 0x453222 : phase === 'B' ? 0x3b1f32 : 0x20344c,
        map: phase === 'B' ? this.textures.panelTopDeckB : this.textures.panelTopDeckA,
        roughnessMap: this.textures.panelRoughness,
        roughness: 0.38,
        metalness: 0.52,
        envMapIntensity: 1.25,
      });
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = h * 0.5 - 0.04;
      cap.receiveShadow = true;
      group.add(cap);

      // Thin crisp glowing neon edge strip along front lip only for clear depth & silhouette readability
      const lipH = Math.min(0.065, h * 0.25);
      const trimGeo = new THREE.BoxGeometry(w + 0.035, lipH, 0.08);
      const trimMat = new THREE.MeshStandardMaterial({
        color: trimColor,
        emissive: trimColor,
        emissiveIntensity: isPhase || isCrumble ? 1.4 : 0.95,
        roughness: 0.18,
      });
      const frontLip = new THREE.Mesh(trimGeo, trimMat);
      frontLip.position.set(0, h * 0.5 + 0.005, SLAB_DEPTH * 0.5 + 0.015);
      group.add(frontLip);

      // Industrial warning chevron stripe on crumbling / unstable platforms
      if (isCrumble) {
        const chevGeo = new THREE.PlaneGeometry(w, 0.24);
        const chevMat = new THREE.MeshBasicMaterial({
          map: this.textures.hazardChevronMap,
          transparent: true,
          opacity: 0.9,
        });
        const chev = new THREE.Mesh(chevGeo, chevMat);
        chev.position.set(0, h * 0.5 - 0.16, SLAB_DEPTH * 0.5 + 0.022);
        group.add(chev);
      }

      // Under-deck industrial steel girder truss on floating horizontal slabs
      if (!isPhase && w >= 4.0 && h <= 3.2) {
        const trussH = 0.62;
        const trussMat = new THREE.MeshStandardMaterial({
          color: 0x0b131f,
          metalness: 0.78,
          roughness: 0.42,
        });
        const beam = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.14, 0.35), trussMat);
        beam.position.set(0, -h * 0.5 - trussH * 0.72, 0.3);
        group.add(beam);
        const struts = Math.max(2, Math.floor(w / 3.2));
        for (let s = 0; s <= struts; s++) {
          const sx = -w * 0.44 + (w * 0.88 * s) / struts;
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, trussH, 0.28), trussMat);
          post.position.set(sx, -h * 0.5 - trussH * 0.36, 0.3);
          group.add(post);
        }
      }

      // Blueprint wireframe shown when inactive dimension or broken crumble
      const edgesGeo = new THREE.EdgesGeometry(bodyGeo);
      const wire = new THREE.LineSegments(
        edgesGeo,
        new THREE.LineBasicMaterial({
          color: isCrumble ? 0xf59e0b : phase === 'B' ? 0xfb7185 : 0x38bdf8,
          transparent: true,
          opacity: 0.58,
        })
      );
      wire.visible = false;
      group.add(wire);

      this.levelGroup.add(group);
      this.platforms.push({ id: p.id, phase, kind: p.kind ?? 'solid', group, bodyMat, cap, trimMat, wire });
    }

    // 2. Moving platforms + guide rails
    for (const mp of level.movingPlatforms) {
      const w = mp.w * WORLD_SCALE;
      const h = mp.h * WORLD_SCALE;
      const group = new THREE.Group();
      const bodyGeo = new THREE.BoxGeometry(w, h, SLAB_DEPTH * 0.92);
      scaleBoxUVs(bodyGeo, w, h, SLAB_DEPTH * 0.92, 4.0);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x1e334a,
        map: this.textures.panelColorA,
        normalMap: this.textures.panelNormal,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughnessMap: this.textures.panelRoughness,
        metalness: 0.65,
        roughness: 0.36,
        envMapIntensity: 1.2,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.25,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(bodyGeo, bodyMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.065, 0.09), trimMat);
      edge.position.set(0, h * 0.5 + 0.005, SLAB_DEPTH * 0.46 + 0.015);
      group.add(edge);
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
        new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.45 })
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
          color: 0xfb7185,
          emissive: 0xbe123c,
          emissiveIntensity: 0.9,
          metalness: 0.65,
          roughness: 0.28,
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
          color: 0xfb7185,
          emissive: 0xe11d48,
          emissiveIntensity: 1.25,
          metalness: 0.75,
          roughness: 0.22,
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

    // 5. Doors
    for (const d of level.doors) {
      const w = d.w * WORLD_SCALE;
      const hh = d.h * WORLD_SCALE;
      const group = new THREE.Group();
      group.position.set(this.toX(d.x + d.w * 0.5), this.toY(d.y + d.h * 0.5), 0);
      const fieldMat = new THREE.MeshBasicMaterial({
        color: d.openInDimensionB ? 0x38bdf8 : 0xfb7185,
        transparent: true,
        opacity: 0.55,
      });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, hh, SLAB_DEPTH * 0.85), fieldMat);
      group.add(panel);
      this.levelGroup.add(group);
      this.doorMeshes.push({
        id: d.id,
        group,
        fieldMat,
        openInDimensionB: Boolean(d.openInDimensionB),
      });
    }

    // 6. Switches
    for (const s of level.switches) {
      const g = new THREE.Group();
      g.position.set(this.toX(s.x + s.w * 0.5), this.toY(s.y + s.h * 0.5), 0);
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(s.w * WORLD_SCALE + 0.3, 0.16, 1.4),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 })
      );
      g.add(base);
      const padMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.2,
        roughness: 0.25,
      });
      const pad = new THREE.Mesh(new THREE.BoxGeometry(s.w * WORLD_SCALE, 0.2, 1.1), padMat);
      pad.position.y = 0.18;
      g.add(pad);
      this.levelGroup.add(g);
      this.switchMeshes.push({ id: s.id, pad, padMat, phase: s.phase ?? 'both' });
    }

    // 7. Terminals
    for (const t of level.terminals) {
      const tm = buildTerminalMesh();
      tm.position.set(this.toX(t.x), this.toY(t.y), -0.65);
      this.levelGroup.add(tm);
    }

    // 8. Checkpoints
    for (const cp of level.checkpoints) {
      const built = buildCheckpointMesh();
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
      ex.requiredSwitches?.length ?? 0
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
      this.bossRig = buildBossRig();
      this.levelGroup.add(this.bossRig.root);
      this.levelGroup.add(this.bossRig.beamMesh);
      this.levelGroup.add(this.bossRig.beamMeshB);
    }

    // 12. Dynamic Physics Crates
    for (const c of level.crates ?? []) {
      const built = buildCrateMesh(c.size * WORLD_SCALE, c.phase);
      this.levelGroup.add(built.group);
      this.crateMeshes.push({ group: built.group, edgeMat: built.edgeMat, phase: c.phase ?? 'both' });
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
    if (this.builtLevelId !== state.level.id) {
      this.buildLevel(state.level);
    }

    const isB = state.dimension === 'B';
    const accentHex = state.timeFrozen ? 0x67e8f9 : isB ? 0xf43f5e : 0x38bdf8;
    const accentColor = _color.setHex(accentHex);

    // DRAMATIC dual-reality world split: ECHO (cold glacial cyan) vs NULL (crimson rupture!)
    const targetBg = isB ? _targetColorB : _targetColorA;
    _curBgColor.lerp(targetBg, Math.min(1, dt * 6.5));
    (this.scene.background as THREE.Color).copy(_curBgColor);
    this.fog.color.copy(_curBgColor);
    this.fog.density = state.timeFrozen ? 0.0145 : isB ? 0.012 : 0.0092;

    this.rimLight.color.setHex(isB ? 0xf43f5e : 0x38bdf8);
    this.rimLight.intensity = isB ? 2.15 : 1.45;
    this.hemiLight.color.setHex(isB ? 0x8b1e3a : 0x4b80bf);
    this.keyLight.color.setHex(isB ? 0xffc6d4 : 0xd8ecff);
    this.playerLight.color.setHex(accentHex);

    // Swap city megastructure illuminated windows & horizon atmosphere instantly per dimension!
    if (this.cityMat) {
      const targetWinMap = isB ? this.textures.cityWindowMapB : this.textures.cityWindowMapA;
      if (this.cityMat.map !== targetWinMap) {
        this.cityMat.map = targetWinMap;
        this.cityMat.emissiveMap = targetWinMap;
        this.cityMat.needsUpdate = true;
      }
      this.cityMat.emissive.setHex(isB ? 0xf43f5e : 0x3b82f6);
      this.cityMat.emissiveIntensity = isB ? 1.25 : 0.92;
    }
    if (this.orbitalRingMat) {
      this.orbitalRingMat.color.setHex(isB ? 0xf43f5e : 0x38bdf8);
      this.orbitalRingMat.opacity = isB ? 0.42 : 0.28;
    }
    if (this.horizonMistMat) {
      this.horizonMistMat.color.setHex(isB ? 0xf43f5e : 0x38bdf8);
    }
    for (let i = 0; i < this.shaftMats.length; i++) {
      this.shaftMats[i].color.setHex(state.timeFrozen ? 0x67e8f9 : isB ? 0xf43f5e : 0x38bdf8);
      this.shaftMats[i].opacity = (isB ? 0.26 : 0.2) + Math.sin(state.worldTime * 0.7 + i * 1.4) * 0.05;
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
    // Moving aerial transit pods drifting smoothly across sky corridors
    if (this.transitPods) {
      const podMul = state.timeFrozen ? 0 : state.rewinding ? -2.2 : 1;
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
      }
      this.transitPods.instanceMatrix.needsUpdate = true;
      (this.transitPods.material as THREE.MeshBasicMaterial).color.setHex(isB ? 0xfb7185 : 0x7dd3fc);
    }

    // Update hint visibility (clean sky on title screen!)
    for (const sp of this.hintSprites) {
      sp.visible = !state.isTitleScreen;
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

      if (crumble?.state === 'broken') {
        bp.group.visible = true;
        bp.bodyMat.opacity = 0;
        bp.bodyMat.visible = false;
        bp.cap.visible = false;
        bp.trimMat.visible = false;
        bp.wire.visible = true;
        continue;
      }

      if (!active) {
        bp.group.visible = true;
        bp.bodyMat.visible = false;
        bp.cap.visible = false;
        bp.trimMat.visible = false;
        bp.wire.visible = true;
      } else {
        bp.bodyMat.visible = true;
        bp.cap.visible = true;
        bp.trimMat.visible = true;
        bp.bodyMat.opacity = bp.phase === 'both' ? 1 : 0.92;
        bp.wire.visible = false;
        const baseCX = this.toX(pDef.x + pDef.w * 0.5);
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

    // Animate Recharge Stations
    for (let i = 0; i < this.rechargeMeshes.length; i++) {
      const rm = this.rechargeMeshes[i];
      rm.group.visible = isPhaseActive(rm.phase, state.dimension);
      if (!rm.group.visible) continue;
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

    // Update fragments (using pre-cached baseY — zero .find() per frame!)
    for (let i = 0; i < this.fragmentMeshes.length; i++) {
      const fm = this.fragmentMeshes[i];
      if (state.collectedFragments.has(fm.id)) {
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
      this.portalLight.color.setHex(state.exitUnlocked ? 0x34d399 : 0xf43f5e);
      const req = state.level.exit.requiredSwitches ?? [];
      req.forEach((swId, idx) => {
        const m = this.portalObj!.lockMats[idx];
        if (!m) return;
        const on = state.activeSwitches.has(swId);
        m.emissive.setHex(on ? 0x34d399 : 0xf43f5e);
      });
    }

    // Update dynamic 3D Physics Crates
    for (let i = 0; i < state.crates.length; i++) {
      const c = state.crates[i];
      const cm = this.crateMeshes[i];
      if (!cm) continue;
      const active = isPhaseActive(cm.phase, state.dimension);
      cm.group.visible = active;
      cm.group.position.set(
        this.toX(c.x + c.w * 0.5),
        this.toY(c.y + c.h * 0.5),
        0
      );
      cm.group.rotation.z = -c.rotZ;
      cm.edgeMat.emissiveIntensity = 1.0 + c.impactFlash * 2.2;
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

        this.bossRig.core.rotation.y = state.worldTime * (b.phase * 0.6 + 0.5);
        this.bossRig.outerGimbal.rotation.z = -state.worldTime * (0.4 + b.phase * 0.35);
        this.bossRig.shieldRings.forEach((ring, idx) => {
          ring.visible = idx < b.hp;
          ring.rotation.x += dt * (0.5 + idx * 0.3) * (b.frozen ? 0 : 1);
          ring.rotation.y += dt * (0.8 - idx * 0.15) * (b.frozen ? 0 : 1);
        });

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
      this.projMesh.instanceMatrix.needsUpdate = true;
      if (this.projMesh.instanceColor) this.projMesh.instanceColor.needsUpdate = true;
    } else {
      this.projMesh.count = 0;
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
      (this.dustPoints.material as THREE.PointsMaterial).color.setHex(isB ? 0xfb7185 : 0x93c5fd);
    }

    // Slanted 3D Rain streaks (FREEZES dead in mid-air during FRZ, reverses UPWARD during REW!)
    if (this.rainLines && this.rainPos && this.rainSpeeds && this.rainMat) {
      const rainMul = state.timeFrozen ? 0 : state.rewinding ? -1.45 : 1;
      const anchorX = this.camPosX;
      const anchorY = this.camLookY - 12;
      const count = this.rainSpeeds.length;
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
      this.rainMat.color.setHex(state.timeFrozen ? 0xa5f3fc : state.rewinding ? 0xfbbf24 : isB ? 0xfb7185 : 0x7dd3fc);
      this.rainMat.opacity = state.timeFrozen ? 0.62 : isB ? 0.48 : 0.38;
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
      } else {
        this.arcMat.opacity = Math.max(0, this.arcMat.opacity - dt * 10);
      }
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

    // Distance-synced smooth gait animation with gentle limb damping
    const runSwing = p.anim === 'run' ? Math.sin(p.walkDistance * 0.14) : 0;
    const idleBob = p.anim === 'idle' ? Math.sin(p.animTime * 3.0) * 0.032 : 0;
    this.playerRig.head.position.y = 1.3 + idleBob;
    const legDamp = 1 - Math.exp(-16 * dt);
    const tLL = p.anim === 'run' ? runSwing * 0.76 : p.anim === 'jump' ? 0.36 : p.anim === 'fall' ? 0.16 : -0.04;
    const tRL = p.anim === 'run' ? -runSwing * 0.76 : p.anim === 'fall' ? -0.34 : p.anim === 'jump' ? -0.18 : 0.04;
    const tLA = p.anim === 'run' ? -runSwing * 0.68 : p.anim === 'jump' ? -0.45 : p.anim === 'fall' ? 0.5 : -0.06;
    const tRA = p.anim === 'run' ? runSwing * 0.68 : p.anim === 'jump' ? 0.45 : p.anim === 'fall' ? -0.5 : 0.06;
    this.playerRig.leftLeg.rotation.z += (tLL - this.playerRig.leftLeg.rotation.z) * legDamp;
    this.playerRig.rightLeg.rotation.z += (tRL - this.playerRig.rightLeg.rotation.z) * legDamp;
    this.playerRig.leftArm.rotation.z += (tLA - this.playerRig.leftArm.rotation.z) * legDamp;
    this.playerRig.rightArm.rotation.z += (tRA - this.playerRig.rightArm.rotation.z) * legDamp;

    // Reality manipulation aura ring
    const auraMat = this.playerRig.auraRing.material as THREE.MeshBasicMaterial;
    if (p.glitchAnimTimer > 0) {
      auraMat.color.copy(accentColor);
      auraMat.opacity = Math.min(0.88, p.glitchAnimTimer * 3.8);
      const s = 1 + (0.26 - p.glitchAnimTimer) * 4.5;
      this.playerRig.auraRing.scale.set(s, s, s);
    } else {
      auraMat.opacity = 0;
    }

    // Time Freeze glacial stasis dome around ECHO-09
    const domeMat = this.playerRig.stasisDome.material as THREE.MeshBasicMaterial;
    const targetDome = state.timeFrozen ? 0.28 : 0;
    domeMat.opacity += (targetDome - domeMat.opacity) * Math.min(1, dt * 10);
    this.playerRig.stasisDome.visible = domeMat.opacity > 0.01;
    this.playerRig.stasisDome.rotation.y = state.worldTime * 0.45;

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
        mat.color.setHex(ghostHex);
        mat.opacity = Math.max(0, (0.34 - i * 0.065) * (state.rewinding ? 1.3 : 1));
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

    // Ground contact shadow beneath player
    this.playerRig.contactShadow.visible = p.grounded && p.anim !== 'dead';
    this.playerRig.contactShadow.position.set(
      px,
      pyBottom + (p.gravity === 1 ? 0.03 : -0.03),
      0
    );

    // Update Instanced 3D particles
    const items = state.particles.items;
    let activeIdx = 0;
    for (let i = 0; i < items.length && activeIdx < this.particleCount; i++) {
      const pt = items[i];
      if (!pt.active) continue;
      const lifeRatio = Math.max(0.01, pt.life / pt.maxLife);
      _pos.set(this.toX(pt.x), this.toY(pt.y), Math.sin(i * 1.7) * 0.9);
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
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    // Smooth exponential camera follow + cinematic perspective offset
    let targetX: number;
    let targetY: number;
    let targetZ: number;
    let lookX: number;
    let lookY: number;

    if (state.isTitleScreen) {
      const sway = Math.sin(state.worldTime * 0.25) * 1.15;
      targetX = 14 + sway;
      targetY = this.toY(state.level.spawn.y) + 5.4;
      targetZ = 22.6;
      lookX = 14.5 + sway * 0.45;
      lookY = this.toY(state.level.spawn.y) + 3.0;
    } else {
      const pCenterY = this.toY(p.y + p.h * 0.5);
      const velLookX = Math.max(-2.4, Math.min(2.4, p.vx * 0.008));
      const velLookY = Math.max(-1.0, Math.min(1.0, -p.vy * 0.002));
      targetX = px + p.facing * 2.4 + velLookX;
      targetY = pCenterY + 3.35 + velLookY;
      targetZ = 21.2;
      lookX = px + p.facing * 2.1 + velLookX * 0.85;
      lookY = pCenterY + 1.35 + velLookY * 0.6;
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

    // Keep shadow frustum anchored tightly around player
    this.keyLight.position.set(px + 12, this.camLookY + 22, 18);
    this.keyLight.target.position.set(px, this.camLookY, 0);

    // Gently keep starfield & skyline anchored horizontally with subtle parallax
    this.skyGroup.position.x = this.camPosX * 0.55;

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
    if (this.cityInstanced) {
      this.cityInstanced.geometry.dispose();
      (this.cityInstanced.material as THREE.Material).dispose();
    }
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
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
