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
 * Eliminates flat background images so the camera looks through true 3D horizon depth.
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

        // Subtle atmospheric horizon scattering & broad zenith halo
        float sunDot = max(dot(d, normalize(uGlowDir)), 0.0);
        float glow = pow(sunDot, 5.0) * 0.20 + pow(sunDot, 24.0) * 0.16;
        col += uGlowColor * (glow + horizBand * 0.085);

        // Very faint drifting high-altitude volumetric cloud sheen (pure procedural 3D angle)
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

    if (i === 0) {
      shape.moveTo(Math.cos(a0) * baseR, Math.sin(a0) * baseR);
    } else {
      shape.lineTo(Math.cos(a0) * baseR, Math.sin(a0) * baseR);
    }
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
  private chronoAccentMats: THREE.MeshStandardMaterial[] = [];

  private gravityRings: Array<{ obj: THREE.Object3D; speedX: number; speedY: number; speedZ: number }> = [];
  private gravityDebris: Array<{ obj: THREE.Object3D; baseY: number; amp: number; speed: number; phase: number; rotSpeed: number }> = [];
  private gravityAccentMats: THREE.MeshStandardMaterial[] = [];

  private archivePrisms: Array<{ obj: THREE.Object3D; baseY: number; phase: number; speed: number }> = [];
  private archiveRings: THREE.Object3D[] = [];
  private archiveBayMatsA: THREE.MeshStandardMaterial[] = [];
  private archiveBayMatsB: THREE.MeshStandardMaterial[] = [];

  private citadelRings: Array<{ obj: THREE.Object3D; sx: number; sy: number; sz: number }> = [];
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
  // LEVEL 2: CHRONO VAULT — Real 3D Clockwork Turbine Laboratory
  // ───────────────────────────────────────────────────────────────
  private buildChronoVault(): void {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x1e2833,
      map: this.textures.panelColorA,
      roughnessMap: this.textures.panelRoughness,
      metalness: 0.78,
      roughness: 0.34,
      envMapIntensity: 1.0,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0x8f6b32,
      roughnessMap: this.textures.panelRoughness,
      metalness: 0.86,
      roughness: 0.28,
      envMapIntensity: 1.25,
    });
    const darkIronMat = new THREE.MeshStandardMaterial({
      color: 0x101720,
      map: this.textures.concreteColor,
      roughnessMap: this.textures.concreteRoughness,
      metalness: 0.38,
      roughness: 0.76,
    });
    const amberGlow = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      metalness: 0.5,
      roughness: 0.2,
    });
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.35,
      metalness: 0.5,
      roughness: 0.2,
    });
    this.chronoAccentMats.push(amberGlow, cyanGlow);

    // Massive towering vault arch ribs lining the cavern depth
    const archGeo = new THREE.TorusGeometry(28, 1.5, 8, 28, Math.PI);
    for (let i = 0; i < 6; i++) {
      const x = -8 + i * 24;
      const arch = new THREE.Mesh(archGeo, darkIronMat);
      arch.position.set(x, -3.5, -34 - (i % 2) * 8);
      arch.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.14;
      this.chronoGroup.add(arch);

      // Vertical steel buttress columns anchoring vault ceiling down into chasm
      for (const s of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(2.6, 46, 2.8), steelMat);
        col.position.set(x + s * 22, 2, -32 - (i % 2) * 6);
        this.chronoGroup.add(col);
      }
    }

    // Colossal primary interlocking clockwork gear assembly behind spawn & mid-level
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
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, spec.depth * 1.4, 12).rotateX(Math.PI * 0.5), steelMat);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(spec.innerR - 0.5, 0.24, 6, 32), spec.speed > 0 ? amberGlow : cyanGlow);
      rim.position.z = spec.depth * 0.58;
      grp.add(hub, rim);
      this.chronoGroup.add(grp);
      this.chronoGears.push({ obj: grp, speed: spec.speed });
    }

    // Concentric giant tilted astrolabe rings spinning around the main clock core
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

    // Giant oscillating mechanical pendulum arms dropping across the turbine hall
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

    // Horizontal coolant pipe runs & industrial gantry walkways spanning the hall
    const pipeGeo = new THREE.CylinderGeometry(0.65, 0.65, 160, 10).rotateZ(Math.PI * 0.5);
    for (const py of [3.5, 14.5, 24.5]) {
      const pipe = new THREE.Mesh(pipeGeo, steelMat);
      pipe.position.set(48, py, -24 - (py > 10 ? 4 : 0));
      this.chronoGroup.add(pipe);
    }

    // Tall vertical glass containment reactor tanks flanking the background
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
  // LEVEL 3: GRAVITY SPIRE — Inverted Megastructure & Floating Ruins
  // ───────────────────────────────────────────────────────────────
  private buildGravitySpire(): void {
    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0x22333b,
      map: this.textures.concreteColor,
      roughnessMap: this.textures.concreteRoughness,
      metalness: 0.18,
      roughness: 0.84,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0x16252c,
      map: this.textures.panelColorA,
      roughnessMap: this.textures.panelRoughness,
      metalness: 0.72,
      roughness: 0.34,
      envMapIntensity: 1.1,
    });
    const tealCoreMat = new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x2dd4bf,
      emissiveIntensity: 1.75,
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
      const flange = new THREE.Mesh(new THREE.TorusGeometry(t.rTop + 0.3, 0.32, 6, 8), alloyMat);
      flange.rotation.x = Math.PI * 0.5;
      flange.position.y = t.y + t.h * 0.42;
      const litRim = new THREE.Mesh(new THREE.TorusGeometry(t.rBot + 0.15, 0.18, 6, 24), tealCoreMat);
      litRim.rotation.x = Math.PI * 0.5;
      litRim.position.y = t.y - t.h * 0.48;
      spire.add(deck, flange, litRim);
    }

    // 4 heavy angled diagonal stabilizer wings radiating from spire core
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(16, 2.8, 2.4), alloyMat);
      wing.position.set(Math.cos(a) * 11, 5.5, Math.sin(a) * 11);
      wing.rotation.y = -a;
      wing.rotation.z = -0.34;
      spire.add(wing);
    }

    // 3 counter-rotating anti-gravity containment rings around the spire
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

    // Secondary distant floating spire monoliths framing left & right horizons
    for (const sx of [-10, 88, 114]) {
      const mini = new THREE.Group();
      mini.position.set(sx, 11 + (sx > 50 ? 4 : 0), -46 - (sx === 88 ? 8 : 0));
      const mBody = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 1.8, 22, 6), concreteMat);
      const mBand = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.24, 6, 16), tealCoreMat);
      mBand.rotation.x = Math.PI * 0.5;
      mBand.position.y = 4;
      mini.add(mBody, mBand);
      this.gravityGroup.add(mini);
      this.gravityDebris.push({ obj: mini, baseY: mini.position.y, amp: 0.85, speed: 0.42, phase: sx * 0.1, rotSpeed: 0.03 });
    }

    // Drifting fractured brutalist rock & concrete ruins suspended across the valley
    const slabGeo = new THREE.BoxGeometry(1, 1, 1);
    let seed = 8813;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 24; i++) {
      const dGrp = new THREE.Group();
      const w = 1.6 + rand() * 4.4;
      const h = 1.2 + rand() * 3.8;
      const d = 1.4 + rand() * 3.2;
      const m = new THREE.Mesh(slabGeo, i % 3 === 0 ? alloyMat : concreteMat);
      m.scale.set(w, h, d);
      dGrp.add(m);
      if (i % 4 === 0) {
        const edge = new THREE.Mesh(slabGeo, tealCoreMat);
        edge.scale.set(w * 0.88, 0.14, d * 0.88);
        edge.position.y = -h * 0.52;
        dGrp.add(edge);
      }
      const dx = -14 + i * 5.6 + (rand() - 0.5) * 3.2;
      const dy = -2 + rand() * 24;
      const dz = -18 - rand() * 34;
      dGrp.position.set(dx, dy, dz);
      dGrp.rotation.set(rand() * 0.6, rand() * 1.4, rand() * 0.5);
      this.gravityGroup.add(dGrp);
      this.gravityDebris.push({
        obj: dGrp,
        baseY: dy,
        amp: 0.55 + rand() * 1.15,
        speed: 0.45 + rand() * 0.55,
        phase: rand() * Math.PI * 2,
        rotSpeed: (rand() > 0.5 ? 1 : -1) * (0.04 + rand() * 0.08),
      });
    }

    // Sweeping chasm cliff buttresses anchoring left/right valley perimeter
    const cliffGeo = new THREE.CylinderGeometry(7, 14, 58, 7);
    for (const cx of [-26, -12, 102, 122]) {
      const cliff = new THREE.Mesh(cliffGeo, concreteMat);
      cliff.position.set(cx, 6, -30 - (Math.abs(cx) > 20 ? 10 : 0));
      cliff.rotation.z = cx < 20 ? -0.1 : 0.1;
      this.gravityGroup.add(cliff);
    }

    // Sagging heavy suspension cables tethering the floating spire into the canyon walls
    const cableMat = new THREE.LineBasicMaterial({ color: 0x0d2b30, transparent: true, opacity: 0.78 });
    const anchors: Array<[THREE.Vector3, THREE.Vector3]> = [
      [new THREE.Vector3(-12, 24, -30), new THREE.Vector3(24, 22, -40)],
      [new THREE.Vector3(-12, 12, -32), new THREE.Vector3(27, 12, -41)],
      [new THREE.Vector3(48, 22, -40), new THREE.Vector3(102, 26, -32)],
      [new THREE.Vector3(45, 11, -41), new THREE.Vector3(102, 14, -34)],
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
  // LEVEL 4: FRACTURED ARCHIVE — Twin-Wing Data Cathedral
  // ───────────────────────────────────────────────────────────────
  private buildFracturedArchive(): void {
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x0f1426,
      map: this.textures.panelColorA,
      roughnessMap: this.textures.panelRoughness,
      metalness: 0.72,
      roughness: 0.3,
      envMapIntensity: 1.25,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      map: this.textures.glassGridMap,
      transparent: true,
      opacity: 0.45,
      roughness: 0.14,
      metalness: 0.65,
    });
    const echoBayMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.82,
      roughness: 0.25,
    });
    const nullBayMat = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.78,
      roughness: 0.25,
    });
    this.archiveBayMatsA.push(echoBayMat);
    this.archiveBayMatsB.push(nullBayMat);

    // Towering parallel data-vault monolith stacks lining both wings of the Archive canyon
    const rackGeo = new THREE.BoxGeometry(5.8, 42, 6.2);
    const finGeo = new THREE.BoxGeometry(0.45, 44, 6.8);
    const stripGeo = new THREE.BoxGeometry(0.22, 3.2, 0.22);

    for (let i = 0; i < 14; i++) {
      const x = -14 + i * 9.8;
      // Leave a monumental open central nave framing the horizon prism
      const centerGap = Math.abs(x - 38) < 12;
      if (centerGap) continue;

      const z = -22 - (i % 3) * 10;
      const isRight = x > 38;
      const hScale = 0.8 + ((i * 7) % 5) * 0.12;

      const stack = new THREE.Group();
      stack.position.set(x, 6, z);

      const core = new THREE.Mesh(rackGeo, obsidianMat);
      core.scale.y = hScale;
      stack.add(core);

      // Architectural structural buttress fins on left & right flanks
      const fL = new THREE.Mesh(finGeo, obsidianMat);
      fL.scale.y = hScale;
      fL.position.x = -3.1;
      const fR = fL.clone();
      fR.position.x = 3.1;
      stack.add(fL, fR);

      // Recessed vertical glowing data-bay strips alternating cool blue / violet (shift to crimson in NULL!)
      const bMat = isRight ? nullBayMat : echoBayMat;
      for (let row = -2; row <= 3; row++) {
        for (const bx of [-1.4, 0, 1.4]) {
          const strip = new THREE.Mesh(stripGeo, bMat);
          strip.position.set(bx, row * 5.2, 3.2);
          stack.add(strip);
        }
      }
      this.archiveGroup.add(stack);
    }

    // Multi-level suspended glass & steel archive skybridges spanning across the nave
    const bridgeLevels = [4, 13.5, 22];
    for (let i = 0; i < bridgeLevels.length; i++) {
      const by = bridgeLevels[i];
      const bz = -24 - i * 8;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(120, 0.72, 2.2), obsidianMat);
      deck.position.set(40, by, bz);
      const glassWall = new THREE.Mesh(new THREE.BoxGeometry(120, 2.2, 0.18), glassMat);
      glassWall.position.set(40, by + 1.4, bz + 1.0);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(120, 0.12, 0.18), i % 2 === 0 ? echoBayMat : nullBayMat);
      rail.position.set(40, by - 0.4, bz + 1.12);
      this.archiveGroup.add(deck, glassWall, rail);
    }

    // Central Monumental Archive Halo Core + orbiting data crystal prisms down the central canyon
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
  // LEVEL 5: CORE CITADEL — Monumental Reactor Cathedral & Beams
  // ───────────────────────────────────────────────────────────────
  private buildCoreCitadel(): void {
    const citadelMat = new THREE.MeshStandardMaterial({
      color: 0x111824,
      map: this.textures.panelColorA,
      roughnessMap: this.textures.panelRoughness,
      metalness: 0.84,
      roughness: 0.26,
      envMapIntensity: 1.45,
    });
    const darkArmorMat = new THREE.MeshStandardMaterial({
      color: 0x090f18,
      map: this.textures.concreteColor,
      roughnessMap: this.textures.concreteRoughness,
      metalness: 0.45,
      roughness: 0.72,
    });
    this.citadelCoreMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.8,
      roughness: 0.14,
      metalness: 0.6,
    });
    this.citadelAccentMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.65,
      roughness: 0.18,
      metalness: 0.55,
    });

    // Monumental Central Reactor Citadel positioned behind the main approach & boss arena
    const cx = 42;
    const cz = -46;
    const hub = new THREE.Group();
    hub.position.set(cx, 12.5, cz);

    // Colossal Armored Containment Arch framing the sky abyss
    const mainArch = new THREE.Mesh(new THREE.TorusGeometry(21.5, 2.2, 10, 44), citadelMat);
    const innerArchRim = new THREE.Mesh(new THREE.TorusGeometry(19.0, 0.42, 8, 44), this.citadelAccentMat);
    hub.add(mainArch, innerArchRim);

    // Sweeping angled cathedral buttress pylons anchoring the colossal arch
    for (const side of [-1, 1]) {
      const buttress = new THREE.Mesh(new THREE.BoxGeometry(5.2, 46, 6.2), citadelMat);
      buttress.position.set(side * 22.5, -2, 2);
      buttress.rotation.z = side * 0.24;
      const sideTower = new THREE.Mesh(new THREE.BoxGeometry(7.2, 52, 8.2), darkArmorMat);
      sideTower.position.set(side * 33, -4, 6);
      const spireStrip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 34, 0.42), this.citadelCoreMat);
      spireStrip.position.set(side * 29.2, 0, 10.2);
      hub.add(buttress, sideTower, spireStrip);
    }

    // Tiered central reactor core drum + abyssal backlit ring
    const reactorBase = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 16.5, 14, 12), darkArmorMat);
    reactorBase.position.y = -11.5;
    const reactorCrown = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 10.8, 9, 10), citadelMat);
    reactorCrown.position.y = 0;
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(11.2, 0.52, 8, 36), this.citadelCoreMat);
    coreRing.rotation.x = Math.PI * 0.5;
    coreRing.position.y = -4.5;
    hub.add(reactorBase, reactorCrown, coreRing);

    // 3 colossal counter-rotating concentric containment rings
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

    // Fanning upward volumetric searchlight beams (using soft lightShaftMap on real angled 3D planes)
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
        opacity: 0.32,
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

    // Outer perimeter monumental dark monolith spires & distant curved sky-arch gantry (strictly deep behind z=-42!)
    const monoGeo = new THREE.BoxGeometry(6.5, 44, 6.5);
    for (const mx of [-24, -4, 92, 114]) {
      const m = new THREE.Mesh(monoGeo, darkArmorMat);
      m.position.set(mx, 4, -42 - (Math.abs(mx - 42) > 50 ? 10 : 0));
      m.rotation.z = mx < 42 ? -0.08 : 0.08;
      this.citadelGroup.add(m);
    }
    const farSpanBridge = new THREE.Mesh(new THREE.BoxGeometry(110, 1.4, 2.2), citadelMat);
    farSpanBridge.position.set(16, 15.5, -48);
    farSpanBridge.rotation.z = 0.08;
    const farSpanRail = new THREE.Mesh(new THREE.BoxGeometry(110, 0.22, 0.3), this.citadelCoreMat);
    farSpanRail.position.set(16, 14.6, -46.9);
    farSpanRail.rotation.z = 0.08;
    this.citadelGroup.add(farSpanBridge, farSpanRail);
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
