import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures3d';

export interface BiomeWorldState {
  levelId: number;
  time: number;
  dt: number;
  nullBlend: number;
  timeFrozen: boolean;
  rewinding: boolean;
  isB: boolean;
  qualityPerf?: boolean;
  skyTopHex: number;
  skyHorizonHex: number;
  accentHex: number;
  mistHex: number;
}

export interface SkyDomeRig {
  mesh: THREE.Mesh;
  uniforms: {
    uTopColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGlowColor: { value: THREE.Color };
    uGlowDir: { value: THREE.Vector3 };
    uTime: { value: number };
  };
  dispose: () => void;
}

/**
 * Real-time 3D spherical Sky Dome using a lightweight atmospheric scattering ShaderMaterial.
 * Zero flat image planes — camera looks through true 3D zenith-to-horizon depth.
 */
export function buildSkyDome(): SkyDomeRig {
  const uniforms = {
    uTopColor: { value: new THREE.Color(0x040b18) },
    uMidColor: { value: new THREE.Color(0x0a1d35) },
    uHorizonColor: { value: new THREE.Color(0x16395c) },
    uGlowColor: { value: new THREE.Color(0x38bdf8) },
    uGlowDir: { value: new THREE.Vector3(0.18, 0.34, -0.92).normalize() },
    uTime: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGlowColor;
      uniform vec3 uGlowDir;
      uniform float uTime;
      varying vec3 vWorldDir;

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        float horizBand = smoothstep(0.34, 0.50, h) * (1.0 - smoothstep(0.50, 0.80, h));
        vec3 col = mix(uHorizonColor * 0.22, uHorizonColor * 0.58, smoothstep(0.28, 0.52, h));
        col = mix(col, uMidColor * 0.62, smoothstep(0.46, 0.72, h));
        col = mix(col, uTopColor * 0.78, smoothstep(0.68, 0.96, h));

        float sunDot = max(dot(d, normalize(uGlowDir)), 0.0);
        float glow = pow(sunDot, 5.0) * 0.20 + pow(sunDot, 24.0) * 0.16;
        col += uGlowColor * (glow + horizBand * 0.085);

        float cloudWave = sin(d.x * 9.0 + uTime * 0.04) * cos(d.z * 7.0 - uTime * 0.025);
        float cloudMask = smoothstep(0.48, 0.72, h) * (1.0 - smoothstep(0.72, 0.94, h));
        col += uGlowColor * max(0.0, cloudWave) * cloudMask * 0.042;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const geo = new THREE.SphereGeometry(220, 28, 18);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -20;

  return {
    mesh,
    uniforms,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Generates an extruded real 3D mechanical gear with beveled outer teeth and inner rim cutout.
 */
function createGearGeometry(
  outerR: number,
  innerR: number,
  teeth: number,
  depth: number,
  toothDepth: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const baseR = outerR - toothDepth;
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.32;
    const a3 = a0 + step * 0.62;
    const a4 = a0 + step * 0.76;

    if (i === 0) shape.moveTo(Math.cos(a0) * baseR, Math.sin(a0) * baseR);
    else shape.lineTo(Math.cos(a0) * baseR, Math.sin(a0) * baseR);
    shape.lineTo(Math.cos(a1) * baseR, Math.sin(a1) * baseR);
    shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    shape.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    shape.lineTo(Math.cos(a4) * baseR, Math.sin(a4) * baseR);
  }
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: Math.min(0.12, depth * 0.18),
    bevelSize: Math.min(0.1, toothDepth * 0.18),
    bevelSegments: 2,
    curveSegments: 1,
  });
}

function addSpokes(
  parent: THREE.Object3D,
  count: number,
  innerR: number,
  outerR: number,
  thick: number,
  depth: number,
  mat: THREE.Material
): void {
  const len = outerR - innerR;
  const spokeGeo = new THREE.BoxGeometry(len, thick, depth);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const s = new THREE.Mesh(spokeGeo, mat);
    s.position.set(Math.cos(a) * (innerR + len * 0.5), Math.sin(a) * (innerR + len * 0.5), depth * 0.5);
    s.rotation.z = a;
    parent.add(s);
  }
}

export class BiomeWorlds3D {
  public readonly root = new THREE.Group();
  private readonly chronoGroup = new THREE.Group();
  private readonly gravityGroup = new THREE.Group();
  private readonly archiveGroup = new THREE.Group();
  private readonly citadelGroup = new THREE.Group();

  private chronoGears: Array<{ obj: THREE.Object3D; speed: number }> = [];
  private chronoPendulums: Array<{ obj: THREE.Object3D; phase: number; amp: number; speed: number }> = [];
  private chronoPistons: Array<{ obj: THREE.Object3D; baseY: number; phase: number; amp: number; speed: number }> = [];
  private chronoAccentMats: THREE.MeshStandardMaterial[] = [];

  private gravityRings: Array<{ obj: THREE.Object3D; speedX: number; speedY: number; speedZ: number }> = [];
  private gravityDebris: Array<{ obj: THREE.Object3D; baseY: number; amp: number; speed: number; phase: number; rotSpeed: number }> = [];
  private gravityAccentMats: THREE.MeshStandardMaterial[] = [];

  private archivePrisms: Array<{ obj: THREE.Object3D; baseY: number; phase: number; speed: number }> = [];
  private archiveRings: THREE.Object3D[] = [];
  private archiveFracturePanels: Array<{ obj: THREE.Object3D; baseX: number; dir: number; baseRotZ: number }> = [];
  private archiveBayMatsA: THREE.MeshStandardMaterial[] = [];
  private archiveBayMatsB: THREE.MeshStandardMaterial[] = [];

  private citadelRings: Array<{ obj: THREE.Object3D; sx: number; sy: number; sz: number }> = [];
  private citadelDebris: Array<{ obj: THREE.Object3D; radius: number; angle: number; speed: number; yBase: number }> = [];
  private citadelBeams: THREE.MeshBasicMaterial[] = [];
  private citadelCoreMat: THREE.MeshStandardMaterial | null = null;
  private citadelAccentMat: THREE.MeshStandardMaterial | null = null;

  private tmpColorA = new THREE.Color();
  private tmpColorB = new THREE.Color();

  constructor(private readonly textures: ProceduralTextureSet) {
    this.buildChronoVault();
    this.buildGravitySpire();
    this.buildFracturedArchive();
    this.buildCoreCitadel();

    this.root.add(this.chronoGroup, this.gravityGroup, this.archiveGroup, this.citadelGroup);
    this.setActiveBiome(1);
  }

  public setActiveBiome(levelId: number): void {
    this.chronoGroup.visible = levelId === 2;
    this.gravityGroup.visible = levelId === 3;
    this.archiveGroup.visible = levelId === 4;
    this.citadelGroup.visible = levelId === 5;
  }

  // ───────────────────────────────────────────────────────────────
  // LEVEL 2: CHRONO VAULT — Real 3D Clockwork & Hydraulic Laboratory
  // ───────────────────────────────────────────────────────────────
  private buildChronoVault(): void {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x24313f,
      map: this.textures.panelColorA,
      roughnessMap: this.textures.panelRoughness,
      metalness: 0.78,
      roughness: 0.34,
      envMapIntensity: 1.05,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0x9c7436,
      roughnessMap: this.textures.panelRoughness,
      metalness: 0.88,
      roughness: 0.26,
      envMapIntensity: 1.35,
    });
    const darkIronMat = new THREE.MeshStandardMaterial({
      color: 0x131b24,
      map: this.textures.concreteColor,
      roughnessMap: this.textures.concreteRoughness,
      metalness: 0.38,
      roughness: 0.76,
    });
    const amberGlow = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.45,
      metalness: 0.5,
      roughness: 0.22,
    });
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.25,
      metalness: 0.5,
      roughness: 0.22,
    });
    this.chronoAccentMats.push(amberGlow, cyanGlow);

    // Massive vault arch ribs + structural columns + diagonal gantry trusses
    const archGeo = new THREE.TorusGeometry(28, 1.5, 8, 28, Math.PI);
    const trussGeo = new THREE.BoxGeometry(0.42, 7.2, 0.42);
    for (let i = 0; i < 6; i++) {
      const x = -8 + i * 24;
      const arch = new THREE.Mesh(archGeo, darkIronMat);
      arch.position.set(x, -3.5, -34 - (i % 2) * 8);
      arch.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.14;
      this.chronoGroup.add(arch);

      for (const s of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(2.6, 46, 2.8), steelMat);
        col.position.set(x + s * 22, 2, -32 - (i % 2) * 6);
        // Cross-brace strut connecting vault rib to vertical pier
        const brace = new THREE.Mesh(trussGeo, brassMat);
        brace.position.set(x + s * 19.6, 17.5, -31.8 - (i % 2) * 6);
        brace.rotation.z = s * 0.65;
        this.chronoGroup.add(col, brace);
      }
    }

    // Colossal primary interlocking clockwork gear assembly
    const gearSpecs = [
      { x: 34, y: 12.5, z: -38, outerR: 17.5, innerR: 13.8, teeth: 24, depth: 1.4, td: 1.7, speed: 0.12, mat: brassMat },
      { x: 52, y: 20.0, z: -42, outerR: 11.2, innerR: 8.6, teeth: 18, depth: 1.2, td: 1.3, speed: -0.19, mat: steelMat },
      { x: 14, y: 19.5, z: -44, outerR: 12.5, innerR: 9.8, teeth: 20, depth: 1.3, td: 1.4, speed: -0.15, mat: steelMat },
      { x: 82, y: 11.0, z: -37, outerR: 16.0, innerR: 12.4, teeth: 22, depth: 1.4, td: 1.6, speed: 0.14, mat: brassMat },
      { x: 102, y: 19.5, z: -43, outerR: 10.5, innerR: 8.0, teeth: 16, depth: 1.2, td: 1.2, speed: -0.22, mat: steelMat },
      { x: -2, y: 8.5, z: -35, outerR: 9.2, innerR: 6.8, teeth: 16, depth: 1.1, td: 1.1, speed: 0.2, mat: brassMat },
    ];
    for (const spec of gearSpecs) {
      const geo = createGearGeometry(spec.outerR, spec.innerR, spec.teeth, spec.depth, spec.td);
      geo.center();
      const grp = new THREE.Group();
      grp.position.set(spec.x, spec.y, spec.z);
      const gearMesh = new THREE.Mesh(geo, spec.mat);
      grp.add(gearMesh);
      addSpokes(grp, 6, 1.8, spec.innerR + 0.4, 1.0, spec.depth * 0.72, darkIronMat);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, spec.depth * 1.45, 12).rotateX(Math.PI * 0.5), steelMat);
      const hubCap = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.22, 6, 12), brassMat);
      hubCap.position.z = spec.depth * 0.76;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(spec.innerR - 0.5, 0.24, 6, 32), spec.speed > 0 ? amberGlow : cyanGlow);
      rim.position.z = spec.depth * 0.58;
      grp.add(hub, hubCap, rim);
      this.chronoGroup.add(grp);
      this.chronoGears.push({ obj: grp, speed: spec.speed });
    }

    // Operating vertical hydraulic piston rams flanking the clock core (stop on FRZ, reverse on REW!)
    const pistonHousingGeo = new THREE.CylinderGeometry(1.35, 1.45, 14, 10);
    const pistonRodGeo = new THREE.CylinderGeometry(0.62, 0.62, 16, 10);
    const pistonHeadGeo = new THREE.CylinderGeometry(1.65, 1.65, 1.1, 10);
    for (let i = 0; i < 4; i++) {
      const px = 8 + i * 26;
      const pz = -29 - (i % 2) * 3;
      const housing = new THREE.Mesh(pistonHousingGeo, darkIronMat);
      housing.position.set(px, -3.2, pz);
      const collar = new THREE.Mesh(pistonHeadGeo, brassMat);
      collar.position.set(px, 3.8, pz);
      const ram = new THREE.Group();
      const rod = new THREE.Mesh(pistonRodGeo, steelMat);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.14, 6, 12).rotateX(Math.PI * 0.5), amberGlow);
      band.position.y = 5.5;
      ram.add(rod, band);
      ram.position.set(px, 8.5, pz);
      this.chronoGroup.add(housing, collar, ram);
      this.chronoPistons.push({ obj: ram, baseY: 8.5, phase: i * 1.65, amp: 3.1, speed: 1.45 + (i % 2) * 0.25 });
    }

    // Concentric giant tilted astrolabe rings spinning behind the gears
    const astroPivot = new THREE.Group();
    astroPivot.position.set(38, 12.5, -34);
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(10.5, 0.36, 8, 48), brassMat);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.26, 8, 42), cyanGlow);
    ringB.rotation.x = 0.85;
    const corePillar = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 48, 12), cyanGlow);
    corePillar.position.set(38, 12, -52);
    astroPivot.add(ringA, ringB);
    this.chronoGroup.add(astroPivot, corePillar);
    this.chronoGears.push({ obj: ringA, speed: 0.26 }, { obj: ringB, speed: -0.35 });

    // Oscillating mechanical pendulum arms
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(18 + i * 36, 34, -27 - (i % 2) * 5);
      const rod = new THREE.Mesh(new THREE.BoxGeometry(0.65, 24, 0.65), steelMat);
      rod.position.y = -12;
      const bob = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.9, 12).rotateX(Math.PI * 0.5), brassMat);
      bob.position.y = -24;
      const bobLight = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.16, 6, 20), amberGlow);
      bobLight.position.set(0, -24, 0.52);
      pivot.add(rod, bob, bobLight);
      this.chronoGroup.add(pivot);
      this.chronoPendulums.push({ obj: pivot, phase: i * 2.1, amp: 0.22, speed: 0.95 + i * 0.12 });
    }

    // Horizontal coolant pipes & glass containment reactor cylinders
    const pipeGeo = new THREE.CylinderGeometry(0.65, 0.65, 160, 10).rotateZ(Math.PI * 0.5);
    for (const py of [3.5, 14.5, 24.5]) {
      const pipe = new THREE.Mesh(pipeGeo, steelMat);
      pipe.position.set(48, py, -24 - (py > 10 ? 4 : 0));
      this.chronoGroup.add(pipe);
    }

    const tankGlassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      map: this.textures.glassGridMap,
      transparent: true,
      opacity: 0.42,
      roughness: 0.14,
      metalness: 0.55,
    });
    for (let i = 0; i < 4; i++) {
      const tx = 6 + i * 32;
      const tank = new THREE.Group();
      tank.position.set(tx, 6, -26 - (i % 2) * 4);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 22, 16), tankGlassMat);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 20, 8), i % 2 === 0 ? cyanGlow : amberGlow);
      const capT = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.55, 1.4, 12), darkIronMat);
      capT.position.y = 11.4;
      const capB = capT.clone();
      capB.position.y = -11.4;
      tank.add(cyl, core, capT, capB);
      this.chronoGroup.add(tank);
    }
  }

  // ───────────────────────────────────────────────────────────────
  // LEVEL 3: GRAVITY SPIRE — Inverted Megastructure & Composite Ruins
  // ───────────────────────────────────────────────────────────────
  private buildGravitySpire(): void {
    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0x243740,
      map: this.textures.concreteColor,
      roughnessMap: this.textures.concreteRoughness,
      metalness: 0.16,
      roughness: 0.86,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0x162830,
      map: this.textures.panelColorA,
      roughnessMap: this.textures.panelRoughness,
      metalness: 0.78,
      roughness: 0.3,
      envMapIntensity: 1.15,
    });
    const tealCoreMat = new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x2dd4bf,
      emissiveIntensity: 1.65,
      roughness: 0.16,
      metalness: 0.55,
    });
    this.gravityAccentMats.push(tealCoreMat);

    // Monumental Central Inverted Gravity Spire hovering over the chasm
    const spire = new THREE.Group();
    spire.position.set(40, 12.5, -52);

    const centralShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 64, 14), tealCoreMat);
    spire.add(centralShaft);

    const tiers = [
      { y: 12.5, rTop: 15.5, rBot: 8.5, h: 4.5 },
      { y: 6.2, rTop: 12.2, rBot: 5.8, h: 5.2 },
      { y: 0.0, rTop: 9.2, rBot: 4.2, h: 4.8 },
      { y: -6.0, rTop: 6.4, rBot: 2.2, h: 4.6 },
    ];
    for (const t of tiers) {
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(t.rTop, t.rBot, t.h, 8), concreteMat);
      deck.position.y = t.y;
      const flange = new THREE.Mesh(new THREE.TorusGeometry(t.rTop + 0.3, 0.36, 6, 8), alloyMat);
      flange.rotation.x = Math.PI * 0.5;
      flange.position.y = t.y + t.h * 0.42;
      const litRim = new THREE.Mesh(new THREE.TorusGeometry(t.rBot + 0.15, 0.18, 6, 24), tealCoreMat);
      litRim.rotation.x = Math.PI * 0.5;
      litRim.position.y = t.y - t.h * 0.48;
      spire.add(deck, flange, litRim);
    }

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(16, 2.8, 2.4), alloyMat);
      wing.position.set(Math.cos(a) * 11, 5.5, Math.sin(a) * 11);
      wing.rotation.y = -a;
      wing.rotation.z = -0.34;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(10, 0.7, 0.7), tealCoreMat);
      strut.position.set(Math.cos(a) * 8.2, 4.1, Math.sin(a) * 8.2);
      strut.rotation.y = -a;
      strut.rotation.z = -0.34;
      spire.add(wing, strut);
    }

    const gRingGeo = [
      new THREE.TorusGeometry(14.5, 0.48, 8, 42),
      new THREE.TorusGeometry(19.0, 0.38, 8, 48),
      new THREE.TorusGeometry(11.0, 0.32, 8, 36),
    ];
    for (let i = 0; i < 3; i++) {
      const rMesh = new THREE.Mesh(gRingGeo[i], i === 1 ? tealCoreMat : alloyMat);
      rMesh.position.y = 2.0 + (i - 1) * 6.5;
      rMesh.rotation.x = Math.PI * 0.44 + i * 0.14;
      spire.add(rMesh);
      this.gravityRings.push({
        obj: rMesh,
        speedX: 0.08 * (i % 2 === 0 ? 1 : -1),
        speedY: 0.16 * (i % 2 === 0 ? -1 : 1),
        speedZ: 0.24 * (i === 2 ? -1 : 1),
      });
    }
    this.gravityGroup.add(spire);

    // Secondary floating spire monoliths framing left & right horizons
    for (const sx of [-10, 88, 114]) {
      const mini = new THREE.Group();
      mini.position.set(sx, 11 + (sx > 50 ? 4 : 0), -46 - (sx === 88 ? 8 : 0));
      const mBody = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 1.8, 22, 6), concreteMat);
      const mCollar = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.35, 6, 6), alloyMat);
      mCollar.rotation.x = Math.PI * 0.5;
      mCollar.position.y = 7.5;
      const mBand = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.24, 6, 16), tealCoreMat);
      mBand.rotation.x = Math.PI * 0.5;
      mBand.position.y = 4;
      mini.add(mBody, mCollar, mBand);
      this.gravityGroup.add(mini);
      this.gravityDebris.push({ obj: mini, baseY: mini.position.y, amp: 0.85, speed: 0.42, phase: sx * 0.1, rotSpeed: 0.03 });
    }

    // Composite multi-part fractured architectural ruin chunks (ZERO plain lone cubes!)
    const slabGeo = new THREE.BoxGeometry(1, 1, 1);
    const girderGeo = new THREE.BoxGeometry(0.18, 0.22, 1);
    let seed = 8813;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 20; i++) {
      const dGrp = new THREE.Group();
      const w = 1.8 + rand() * 3.8;
      const h = 1.0 + rand() * 2.8;
      const d = 1.5 + rand() * 2.8;

      const coreSlab = new THREE.Mesh(slabGeo, concreteMat);
      coreSlab.scale.set(w, h * 0.68, d);
      dGrp.add(coreSlab);

      // Offset broken deck ledge cap for stepped brutalist ruin silhouette
      const ledge = new THREE.Mesh(slabGeo, alloyMat);
      ledge.scale.set(w * 0.72, h * 0.34, d * 0.86);
      ledge.position.set((rand() > 0.5 ? 1 : -1) * w * 0.18, h * 0.44, 0.12);
      dGrp.add(ledge);

      // Protruding exposed steel rebar girders hanging off broken edges
      for (let gi = 0; gi < 2; gi++) {
        const rebar = new THREE.Mesh(girderGeo, alloyMat);
        rebar.scale.set(1, 1, d * 0.75 + 0.8);
        rebar.position.set((gi === 0 ? -0.3 : 0.28) * w, -h * 0.25, d * 0.45);
        rebar.rotation.x = 0.15 * (gi === 0 ? 1 : -1);
        dGrp.add(rebar);
      }

      if (i % 2 === 0) {
        const glowEdge = new THREE.Mesh(slabGeo, tealCoreMat);
        glowEdge.scale.set(w * 0.86, 0.12, d * 0.18);
        glowEdge.position.set(0, -h * 0.36, d * 0.42);
        dGrp.add(glowEdge);
      }

      const dx = -14 + i * 6.4 + (rand() - 0.5) * 3.0;
      const dy = 0 + rand() * 22;
      const dz = -20 - rand() * 32;
      dGrp.position.set(dx, dy, dz);
      dGrp.rotation.set((rand() - 0.5) * 0.35, rand() * 1.4, (rand() - 0.5) * 0.3);
      this.gravityGroup.add(dGrp);
      this.gravityDebris.push({
        obj: dGrp,
        baseY: dy,
        amp: 0.55 + rand() * 1.1,
        speed: 0.45 + rand() * 0.5,
        phase: rand() * Math.PI * 2,
        rotSpeed: (rand() > 0.5 ? 1 : -1) * (0.04 + rand() * 0.08),
      });
    }

    // Stepped canyon cliff strata framing valley edges (tapered to match pillar width)
    const cliffBaseGeo = new THREE.CylinderGeometry(7, 14, 58, 7);
    const strataSpecs = [
      { y: -12, rTop: 11.4, rBot: 12.6, h: 3.4 },
      { y: 1, rTop: 9.8, rBot: 11.0, h: 3.0 },
      { y: 14, rTop: 8.2, rBot: 9.4, h: 2.6 },
    ];
    const strataGeos = strataSpecs.map((s) => new THREE.CylinderGeometry(s.rTop, s.rBot, s.h, 7));
    for (const cx of [-26, -12, 102, 122]) {
      const cliffGrp = new THREE.Group();
      cliffGrp.position.set(cx, 6, -30 - (Math.abs(cx) > 20 ? 10 : 0));
      cliffGrp.rotation.z = cx < 20 ? -0.1 : 0.1;
      cliffGrp.add(new THREE.Mesh(cliffBaseGeo, concreteMat));
      for (let si = 0; si < strataSpecs.length; si++) {
        const ledge = new THREE.Mesh(strataGeos[si], concreteMat);
        ledge.position.y = strataSpecs[si].y;
        ledge.rotation.y = si * 0.45 + 0.2;
        cliffGrp.add(ledge);
      }
      this.gravityGroup.add(cliffGrp);
    }

    const cableMat = new THREE.LineBasicMaterial({ color: 0x0d2b30, transparent: true, opacity: 0.78 });
    const anchors: Array<[THREE.Vector3, THREE.Vector3]> = [
      [new THREE.Vector3(-12, 24, -30), new THREE.Vector3(24, 22, -46)],
      [new THREE.Vector3(-12, 12, -32), new THREE.Vector3(27, 12, -47)],
      [new THREE.Vector3(48, 22, -46), new THREE.Vector3(102, 26, -32)],
      [new THREE.Vector3(45, 11, -47), new THREE.Vector3(102, 14, -34)],
    ];
    for (const [p0, p1] of anchors) {
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 12; s++) {
        const t = s / 12;
        const p = new THREE.Vector3().lerpVectors(p0, p1, t);
        p.y -= Math.sin(t * Math.PI) * 3.8;
        pts.push(p);
      }
      this.gravityGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
    }
  }

  // ───────────────────────────────────────────────────────────────
  // LEVEL 4: FRACTURED ARCHIVE — Twin-Wing Data Cathedral + NULL Fractures
  // ───────────────────────────────────────────────────────────────
  private buildFracturedArchive(): void {
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x161d34,
      map: this.textures.panelColorA,
      roughnessMap: this.textures.panelRoughness,
      metalness: 0.74,
      roughness: 0.32,
      envMapIntensity: 1.25,
    });
    const frameAlloyMat = new THREE.MeshStandardMaterial({
      color: 0x3b4d70,
      metalness: 0.86,
      roughness: 0.24,
      envMapIntensity: 1.4,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      map: this.textures.glassGridMap,
      transparent: true,
      opacity: 0.44,
      roughness: 0.12,
      metalness: 0.65,
    });
    const echoBayMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.82,
      roughness: 0.24,
    });
    const nullBayMat = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.78,
      roughness: 0.24,
    });
    this.archiveBayMatsA.push(echoBayMat);
    this.archiveBayMatsB.push(nullBayMat);

    const rackGeo = new THREE.BoxGeometry(5.6, 42, 6.0);
    const finGeo = new THREE.BoxGeometry(0.48, 44, 6.8);
    const collarGeo = new THREE.BoxGeometry(6.7, 0.72, 7.1);
    const stripGeo = new THREE.BoxGeometry(0.18, 2.8, 0.18);
    const louverGeo = new THREE.BoxGeometry(4.2, 0.22, 0.28);

    for (let i = 0; i < 14; i++) {
      const x = -14 + i * 9.8;
      if (Math.abs(x - 38) < 12) continue;

      const z = -22 - (i % 3) * 10;
      const isRight = x > 38;
      const hScale = 0.8 + ((i * 7) % 5) * 0.12;

      const stack = new THREE.Group();
      stack.position.set(x, 6, z);

      const core = new THREE.Mesh(rackGeo, obsidianMat);
      core.scale.y = hScale;
      stack.add(core);

      // Sliding outer armor fracture panels (mechanically split apart in NULL!)
      const fL = new THREE.Mesh(finGeo, frameAlloyMat);
      fL.scale.y = hScale;
      fL.position.x = -3.1;
      const fR = new THREE.Mesh(finGeo, frameAlloyMat);
      fR.scale.y = hScale;
      fR.position.x = 3.1;
      stack.add(fL, fR);
      this.archiveFracturePanels.push(
        { obj: fL, baseX: -3.1, dir: -1, baseRotZ: 0 },
        { obj: fR, baseX: 3.1, dir: 1, baseRotZ: 0 }
      );

      // Brushed aluminum horizontal structural collars & louver grilles
      for (const cy of [-9, 1.5, 12]) {
        const collar = new THREE.Mesh(collarGeo, frameAlloyMat);
        collar.position.y = cy * hScale;
        const louver = new THREE.Mesh(louverGeo, obsidianMat);
        louver.position.set(0, cy * hScale - 1.1, 3.15);
        stack.add(collar, louver);
      }

      const bMat = isRight ? nullBayMat : echoBayMat;
      for (let row = -2; row <= 3; row++) {
        for (const bx of [-1.45, 0, 1.45]) {
          const strip = new THREE.Mesh(stripGeo, bMat);
          strip.position.set(bx, row * 5.2, 3.12);
          stack.add(strip);
        }
      }
      this.archiveGroup.add(stack);
    }

    // Multi-level suspended glass & steel archive skybridges with diagonal X-truss bracing
    const bridgeLevels = [4, 13.5, 22];
    const braceGeo = new THREE.BoxGeometry(0.18, 2.2, 0.2);
    for (let i = 0; i < bridgeLevels.length; i++) {
      const by = bridgeLevels[i];
      const bz = -24 - i * 8;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(120, 0.72, 2.2), frameAlloyMat);
      deck.position.set(40, by, bz);
      const glassWall = new THREE.Mesh(new THREE.BoxGeometry(120, 2.2, 0.18), glassMat);
      glassWall.position.set(40, by + 1.4, bz + 1.0);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(120, 0.12, 0.18), i % 2 === 0 ? echoBayMat : nullBayMat);
      rail.position.set(40, by - 0.4, bz + 1.12);
      this.archiveGroup.add(deck, glassWall, rail);

      for (let bx = -14; bx <= 94; bx += 12) {
        const strut = new THREE.Mesh(braceGeo, obsidianMat);
        strut.position.set(bx, by - 0.9, bz + 0.95);
        strut.rotation.z = 0.65;
        this.archiveGroup.add(strut);
      }
    }

    const haloA = new THREE.Mesh(new THREE.TorusGeometry(13.5, 0.42, 8, 48), echoBayMat);
    haloA.position.set(38, 13, -44);
    const haloB = new THREE.Mesh(new THREE.TorusGeometry(10.5, 0.3, 8, 42), nullBayMat);
    haloB.position.set(38, 13, -44);
    haloB.rotation.y = 0.7;
    this.archiveGroup.add(haloA, haloB);
    this.archiveRings.push(haloA, haloB);

    const prismGeo = new THREE.OctahedronGeometry(1.5, 0);
    prismGeo.scale(0.65, 2.2, 0.65);
    for (let i = 0; i < 10; i++) {
      const p = new THREE.Mesh(prismGeo, i % 2 === 0 ? echoBayMat : nullBayMat);
      p.position.set(22 + i * 3.8 + (i % 3) * 1.4, 7 + (i % 4) * 4.5, -28 - (i % 3) * 7);
      this.archiveGroup.add(p);
      this.archivePrisms.push({ obj: p, baseY: p.position.y, phase: i * 1.1, speed: 0.7 + (i % 3) * 0.2 });
    }
  }

  // ───────────────────────────────────────────────────────────────
  // LEVEL 5: CORE CITADEL — Ribbed Reactor Cathedral & Turret Beams
  // ───────────────────────────────────────────────────────────────
  private buildCoreCitadel(): void {
    const citadelMat = new THREE.MeshStandardMaterial({
      color: 0x182234,
      map: this.textures.panelColorA,
      roughnessMap: this.textures.panelRoughness,
      metalness: 0.84,
      roughness: 0.26,
      envMapIntensity: 1.45,
    });
    const darkArmorMat = new THREE.MeshStandardMaterial({
      color: 0x0b121e,
      map: this.textures.concreteColor,
      roughnessMap: this.textures.concreteRoughness,
      metalness: 0.42,
      roughness: 0.72,
    });
    this.citadelCoreMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.65,
      roughness: 0.14,
      metalness: 0.6,
    });
    this.citadelAccentMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.55,
      roughness: 0.18,
      metalness: 0.55,
    });

    const cx = 42;
    const cz = -46;
    const hub = new THREE.Group();
    hub.position.set(cx, 12.5, cz);

    // Colossal Armored Containment Arch with perimeter armor clamps
    const mainArch = new THREE.Mesh(new THREE.TorusGeometry(21.5, 2.2, 10, 44), citadelMat);
    const innerArchRim = new THREE.Mesh(new THREE.TorusGeometry(19.0, 0.42, 8, 44), this.citadelAccentMat);
    hub.add(mainArch, innerArchRim);

    const clampGeo = new THREE.BoxGeometry(2.8, 3.2, 5.2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const cl = new THREE.Mesh(clampGeo, darkArmorMat);
      cl.position.set(Math.cos(a) * 21.5, Math.sin(a) * 21.5, 0);
      cl.rotation.z = a;
      hub.add(cl);
    }

    // Sweeping angled cathedral buttress pylons + truss bracing
    for (const side of [-1, 1]) {
      const buttress = new THREE.Mesh(new THREE.BoxGeometry(5.2, 46, 6.2), citadelMat);
      buttress.position.set(side * 22.5, -2, 2);
      buttress.rotation.z = side * 0.24;
      const sideTower = new THREE.Mesh(new THREE.BoxGeometry(7.2, 52, 8.2), darkArmorMat);
      sideTower.position.set(side * 33, -4, 6);
      const spireStrip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 34, 0.42), this.citadelCoreMat);
      spireStrip.position.set(side * 29.2, 0, 10.2);

      // Spotlight emitter housing mounted on tower flank
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 3.2, 8).rotateX(Math.PI * 0.35), citadelMat);
      turret.position.set(side * 25.5, -9, 7.2);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(1.2, 12), this.citadelCoreMat);
      lens.position.set(side * 25.5, -7.8, 8.5);
      hub.add(buttress, sideTower, spireStrip, turret, lens);
    }

    // Tiered reactor core drum upgraded with 12 vertical armor flutes & glowing cooling slits!
    const reactorBase = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 16.5, 14, 12), darkArmorMat);
    reactorBase.position.y = -11.5;
    const reactorCrown = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 10.8, 9, 12), citadelMat);
    reactorCrown.position.y = 0;
    const fluteGeo = new THREE.BoxGeometry(0.85, 8.8, 1.8);
    const ventGeo = new THREE.BoxGeometry(0.32, 6.4, 0.3);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const flute = new THREE.Mesh(fluteGeo, darkArmorMat);
      flute.position.set(Math.cos(a) * 9.5, 0, Math.sin(a) * 9.5);
      flute.rotation.y = -a + Math.PI * 0.5;
      flute.rotation.x = -0.3;
      hub.add(flute);
      if (i % 2 === 0) {
        const vent = new THREE.Mesh(ventGeo, this.citadelCoreMat);
        vent.position.set(Math.cos(a) * 9.8, 0, Math.sin(a) * 9.8);
        vent.rotation.y = -a + Math.PI * 0.5;
        vent.rotation.x = -0.3;
        hub.add(vent);
      }
    }

    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(11.2, 0.52, 8, 36), this.citadelCoreMat);
    coreRing.rotation.x = Math.PI * 0.5;
    coreRing.position.y = -4.5;
    hub.add(reactorBase, reactorCrown, coreRing);

    const rSpecs = [
      { r: 14.5, tube: 0.45, mat: citadelMat, sx: 0.14, sy: 0.28, sz: 0.08 },
      { r: 12.2, tube: 0.34, mat: this.citadelCoreMat, sx: -0.22, sy: 0.15, sz: 0.18 },
      { r: 9.4, tube: 0.26, mat: this.citadelAccentMat, sx: 0.32, sy: -0.24, sz: -0.14 },
    ];
    for (const spec of rSpecs) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(spec.r, spec.tube, 8, 42), spec.mat);
      hub.add(ring);
      this.citadelRings.push({ obj: ring, sx: spec.sx, sy: spec.sy, sz: spec.sz });
    }

    // Orbiting jagged armored containment debris around the reactor perimeter
    const debGeo = new THREE.OctahedronGeometry(1.1, 0);
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const rad = 17.5 + (i % 2) * 3.5;
      const m = new THREE.Mesh(debGeo, i % 3 === 0 ? citadelMat : darkArmorMat);
      m.scale.set(0.8 + (i % 3) * 0.4, 1.4, 0.9);
      hub.add(m);
      this.citadelDebris.push({ obj: m, radius: rad, angle, speed: 0.12 + (i % 2) * 0.06, yBase: -2 + (i % 3) * 5 });
    }

    // Fanning upward volumetric searchlight beams
    const beamConfigs = [
      { x: -16, y: -12, rz: -0.44, w: 6.5, h: 66 },
      { x: -5, y: -14, rz: -0.18, w: 5.5, h: 68 },
      { x: 6, y: -14, rz: 0.22, w: 5.8, h: 68 },
      { x: 18, y: -11, rz: 0.48, w: 6.8, h: 66 },
    ];
    for (const bc of beamConfigs) {
      const bMat = new THREE.MeshBasicMaterial({
        map: this.textures.lightShaftMap,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      });
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(bc.w, bc.h), bMat);
      beam.position.set(bc.x, bc.y + 18, 4);
      beam.rotation.z = bc.rz;
      hub.add(beam);
      this.citadelBeams.push(bMat);
    }

    this.citadelGroup.add(hub);

    // Outer perimeter monumental dark monolith spires (deep behind z=-42)
    const monoGeo = new THREE.BoxGeometry(6.5, 44, 6.5);
    const monoCapGeo = new THREE.BoxGeometry(7.8, 1.6, 7.8);
    for (const mx of [-24, -4, 92, 114]) {
      const mGrp = new THREE.Group();
      mGrp.position.set(mx, 4, -42 - (Math.abs(mx - 42) > 50 ? 10 : 0));
      mGrp.rotation.z = mx < 42 ? -0.08 : 0.08;
      mGrp.add(new THREE.Mesh(monoGeo, darkArmorMat));
      const cap = new THREE.Mesh(monoCapGeo, citadelMat);
      cap.position.y = 22.4;
      mGrp.add(cap);
      this.citadelGroup.add(mGrp);
    }
  }

  public update(st: BiomeWorldState): void {
    this.setActiveBiome(st.levelId);
    const speedMul = st.timeFrozen ? 0 : st.rewinding ? -1.85 : 1;

    if (st.levelId === 2) {
      for (const g of this.chronoGears) {
        g.obj.rotation.z += g.speed * st.dt * speedMul;
      }
      for (const p of this.chronoPendulums) {
        p.obj.rotation.z = Math.sin(st.time * p.speed + p.phase) * p.amp * (st.timeFrozen ? 0 : 1);
      }
      if (!st.qualityPerf) {
        for (const r of this.chronoPistons) {
          r.obj.position.y = r.baseY + Math.sin(st.time * r.speed * (st.rewinding ? -1.4 : 1) + r.phase) * r.amp * (st.timeFrozen ? 0 : 1);
        }
      }
      const targetHex = st.isB ? 0xf43f5e : 0xf59e0b;
      this.tmpColorA.setHex(targetHex);
      if (this.chronoAccentMats[0]) {
        this.chronoAccentMats[0].color.copy(this.tmpColorA);
        this.chronoAccentMats[0].emissive.copy(this.tmpColorA);
      }
      if (this.chronoAccentMats[1]) {
        this.tmpColorB.setHex(st.isB ? 0xfb7185 : st.timeFrozen ? 0x67e8f9 : 0x38bdf8);
        this.chronoAccentMats[1].color.copy(this.tmpColorB);
        this.chronoAccentMats[1].emissive.copy(this.tmpColorB);
      }
    } else if (st.levelId === 3) {
      for (const r of this.gravityRings) {
        r.obj.rotation.x += r.speedX * st.dt * speedMul;
        r.obj.rotation.y += r.speedY * st.dt * speedMul;
        r.obj.rotation.z += r.speedZ * st.dt * speedMul;
      }
      for (const d of this.gravityDebris) {
        d.obj.position.y = d.baseY + Math.sin(st.time * d.speed + d.phase) * d.amp;
        d.obj.rotation.y += d.rotSpeed * st.dt * speedMul;
      }
      const hex = st.isB ? 0xf43f5e : st.timeFrozen ? 0x67e8f9 : 0x2dd4bf;
      this.tmpColorA.setHex(hex);
      for (const m of this.gravityAccentMats) {
        m.color.copy(this.tmpColorA);
        m.emissive.copy(this.tmpColorA);
      }
    } else if (st.levelId === 4) {
      for (let i = 0; i < this.archiveRings.length; i++) {
        this.archiveRings[i].rotation.z += (i === 0 ? 0.14 : -0.22) * st.dt * speedMul;
        this.archiveRings[i].rotation.x += (i === 0 ? 0.06 : -0.09) * st.dt * speedMul;
      }
      for (const p of this.archivePrisms) {
        p.obj.position.y = p.baseY + Math.sin(st.time * p.speed + p.phase) * 0.9;
        p.obj.rotation.y += 0.35 * st.dt * speedMul;
      }
      // Physical 3D architecture split when shifted into NULL dimension!
      for (const fp of this.archiveFracturePanels) {
        fp.obj.position.x = fp.baseX + fp.dir * st.nullBlend * 0.95;
        fp.obj.rotation.z = fp.baseRotZ + fp.dir * st.nullBlend * 0.04;
      }
      const hexA = st.isB ? 0xf43f5e : 0x3b82f6;
      const hexB = st.isB ? 0xfb7185 : 0x8b5cf6;
      for (const m of this.archiveBayMatsA) {
        m.color.setHex(hexA);
        m.emissive.setHex(hexA);
        m.emissiveIntensity = st.isB ? 1.35 : 0.85;
      }
      for (const m of this.archiveBayMatsB) {
        m.color.setHex(hexB);
        m.emissive.setHex(hexB);
        m.emissiveIntensity = st.isB ? 1.3 : 0.78;
      }
    } else if (st.levelId === 5) {
      for (const r of this.citadelRings) {
        r.obj.rotation.x += r.sx * st.dt * speedMul;
        r.obj.rotation.y += r.sy * st.dt * speedMul;
        r.obj.rotation.z += r.sz * st.dt * speedMul;
      }
      for (const d of this.citadelDebris) {
        d.angle += d.speed * st.dt * speedMul;
        d.obj.position.set(Math.cos(d.angle) * d.radius, d.yBase + Math.sin(d.angle * 2) * 1.4, Math.sin(d.angle) * 6);
        d.obj.rotation.y += 0.45 * st.dt * speedMul;
      }
      const coreHex = st.isB ? 0xf43f5e : 0x38bdf8;
      if (this.citadelCoreMat) {
        this.citadelCoreMat.color.setHex(coreHex);
        this.citadelCoreMat.emissive.setHex(coreHex);
      }
      for (let i = 0; i < this.citadelBeams.length; i++) {
        this.citadelBeams[i].color.setHex(st.timeFrozen ? 0x67e8f9 : coreHex);
        this.citadelBeams[i].opacity = 0.28 + Math.sin(st.time * 1.1 + i * 1.7) * 0.08;
      }
      if (this.citadelAccentMat) {
        this.citadelAccentMat.emissiveIntensity = st.isB ? 2.2 : 1.5;
      }
    }
  }

  public dispose(): void {
    this.root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) mat.dispose();
      }
    });
  }
}
