import * as THREE from 'three';

export interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  visorMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  auraRing: THREE.Mesh;
  stasisDome: THREE.Mesh;
  scarfMeshes: THREE.Mesh[];
  contactShadow: THREE.Mesh;
}

export function buildPlayerRig(shadowTex: THREE.CanvasTexture): PlayerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x0d1724,
    metalness: 0.7,
    roughness: 0.32,
    envMapIntensity: 1.4,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x20344b,
    metalness: 0.65,
    roughness: 0.28,
    envMapIntensity: 1.35,
  });
  const coatMat = new THREE.MeshStandardMaterial({
    color: 0x0b121c,
    metalness: 0.28,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.1,
    roughness: 0.14,
    metalness: 0.8,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xf4faff,
    emissive: 0x7dd3fc,
    emissiveIntensity: 2.6,
    roughness: 0.04,
    metalness: 0.95,
    envMapIntensity: 1.8,
  });

  // Sleek tapered athletic torso (inverted trapezoid silhouette!)
  const waist = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.26), suitMat);
  waist.position.set(0, 0.68, 0);
  waist.castShadow = true;
  body.add(waist);

  const upperTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.42, 6), plateMat);
  upperTorso.position.set(0.02, 0.94, 0);
  upperTorso.scale.set(1.02, 1, 0.82);
  upperTorso.castShadow = true;
  body.add(upperTorso);

  // Glowing reactor core diamond on chest & spine conduit strip
  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), visorMat);
  chestCore.position.set(0.21, 0.95, 0);
  chestCore.scale.set(0.6, 1.15, 1.0);
  body.add(chestCore);

  const spineLight = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.08), trimMat);
  spineLight.position.set(-0.21, 0.93, 0);
  body.add(spineLight);

  // Swept cybernetic collar / cowl mantle
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.14, 8), coatMat);
  mantle.position.set(-0.02, 1.13, 0);
  body.add(mantle);

  // Sleek flared tactical coat-tails for unmistakable silhouette motion
  const tailGeo = new THREE.BoxGeometry(0.11, 0.42, 0.16);
  const tailL = new THREE.Mesh(tailGeo, coatMat);
  tailL.position.set(-0.14, 0.64, -0.09);
  tailL.rotation.z = 0.2;
  const tailR = new THREE.Mesh(tailGeo, coatMat);
  tailR.position.set(-0.14, 0.64, 0.09);
  tailR.rotation.z = 0.2;
  body.add(tailL, tailR);

  // Minimal angular shoulder fins
  const finGeo = new THREE.BoxGeometry(0.22, 0.09, 0.14);
  const pLeft = new THREE.Mesh(finGeo, plateMat);
  pLeft.position.set(-0.02, 1.08, -0.25);
  pLeft.rotation.set(-0.22, 0, -0.15);
  pLeft.castShadow = true;
  const pRight = new THREE.Mesh(finGeo, plateMat);
  pRight.position.set(-0.02, 1.08, 0.25);
  pRight.rotation.set(0.22, 0, -0.15);
  pRight.castShadow = true;
  body.add(pLeft, pRight);

  // Compact high-tech dorsal chronos module (replaces boxy backpack!)
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.26), suitMat);
  pack.position.set(-0.23, 0.94, 0);
  pack.rotation.z = 0.14;
  body.add(pack);
  const packHalo = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 8, 24), trimMat);
  packHalo.position.set(-0.32, 0.94, 0);
  packHalo.rotation.y = Math.PI * 0.5;
  body.add(packHalo);

  // Sleek sculpted angular cyber-runner Helmet + slanted optical visor slash + antenna fin
  const head = new THREE.Group();
  head.position.set(0.03, 1.33, 0);
  const helmCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.23, 0), suitMat);
  helmCore.scale.set(1.16, 1.02, 0.92);
  helmCore.castShadow = true;
  head.add(helmCore);

  const helmCrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.08), plateMat);
  helmCrest.position.set(-0.06, 0.18, 0);
  helmCrest.rotation.z = 0.22;
  head.add(helmCrest);

  // Sleek rear swept cyber-fin
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.04), trimMat);
  fin.position.set(-0.22, 0.14, 0.12);
  fin.rotation.z = 0.52;
  head.add(fin);

  // Iconic sharp slanted glowing visor slash
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.065, 0.34), visorMat);
  visor.position.set(0.21, 0.02, 0);
  visor.rotation.z = -0.18;
  head.add(visor);
  body.add(head);

  // Long agile tapered legs with glowing ankle/sole thrusters
  const makeLeg = (zOffset: number) => {
    const g = new THREE.Group();
    g.position.set(0, 0.62, zOffset);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.34, 8), suitMat);
    thigh.position.y = -0.17;
    thigh.castShadow = true;
    g.add(thigh);
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.12), plateMat);
    knee.position.set(0.04, -0.32, 0);
    g.add(knee);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.05, 0.28, 8), plateMat);
    shin.position.set(-0.02, -0.45, 0);
    shin.castShadow = true;
    g.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.14), suitMat);
    boot.position.set(0.06, -0.57, 0);
    g.add(boot);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.032, 0.15), trimMat);
    sole.position.set(0.06, -0.61, 0);
    g.add(sole);
    return g;
  };
  const leftLeg = makeLeg(-0.1);
  const rightLeg = makeLeg(0.1);
  body.add(leftLeg, rightLeg);

  // Agile tapered arms with glowing forearm glitch bracers
  const makeArm = (zOffset: number) => {
    const g = new THREE.Group();
    g.position.set(0.02, 1.04, zOffset);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.048, 0.42, 8), suitMat);
    upper.position.y = -0.2;
    upper.castShadow = true;
    g.add(upper);
    const bracer = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.17, 0.1), plateMat);
    bracer.position.set(0.02, -0.33, 0);
    g.add(bracer);
    const emitter = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.11), trimMat);
    emitter.position.set(0.03, -0.41, 0);
    g.add(emitter);
    return g;
  };
  const leftArm = makeArm(-0.22);
  const rightArm = makeArm(0.22);
  body.add(leftArm, rightArm);

  // Reality manipulation aura ring
  const auraRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.04, 12, 48),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  auraRing.position.set(0, 0.85, 0);
  root.add(auraRing);

  // Time Freeze glacial stasis dome around protagonist
  const stasisDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.45, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      wireframe: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  stasisDome.position.set(0, 0.85, 0);
  root.add(stasisDome);

  // Trailing multi-segment glowing holographic energy scarf ribbon
  const scarfMeshes: THREE.Mesh[] = [];
  const scarfGeo = new THREE.BoxGeometry(0.32, 0.055, 0.16);
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(scarfGeo, trimMat);
    const s = 1 - i * 0.14;
    m.scale.set(s * 1.35, s, s * 0.9);
    scarfMeshes.push(m);
  }

  // Soft radial contact shadow disc
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.3),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;

  return {
    root,
    body,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    visorMat,
    trimMat,
    auraRing,
    stasisDome,
    scarfMeshes,
    contactShadow,
  };
}

export interface ObserverRig {
  root: THREE.Group;
  ringOuter: THREE.Mesh;
  ringInner: THREE.Mesh;
  irisMat: THREE.MeshStandardMaterial;
  eyePivot: THREE.Group;
  visionCone: THREE.Mesh;
  visionMat: THREE.MeshBasicMaterial;
  beamMesh: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
}

export function buildObserverRig(archetype: 'sentinel' | 'phantom' | 'chrono' = 'sentinel'): ObserverRig {
  const root = new THREE.Group();

  const isPhantom = archetype === 'phantom';
  const isChrono = archetype === 'chrono';

  const hullMat = new THREE.MeshStandardMaterial({
    color: isPhantom ? 0x20112c : isChrono ? 0x24190d : 0x0d1522,
    metalness: isPhantom ? 0.4 : 0.72,
    roughness: isPhantom ? 0.35 : 0.28,
    transparent: isPhantom,
    opacity: isPhantom ? 0.85 : 1,
  });
  const baseIris = isPhantom ? 0xe879f9 : isChrono ? 0xfbbf24 : 0x38bdf8;
  const irisMat = new THREE.MeshStandardMaterial({
    color: baseIris,
    emissive: baseIris,
    emissiveIntensity: 2.2,
    roughness: 0.15,
    metalness: 0.5,
  });

  // Distinct core silhouette per archetype
  const coreGeo = isPhantom
    ? new THREE.TetrahedronGeometry(0.92, 0)
    : isChrono
      ? new THREE.DodecahedronGeometry(0.76, 0)
      : new THREE.OctahedronGeometry(0.76, 0);
  const core = new THREE.Mesh(coreGeo, hullMat);
  core.castShadow = !isPhantom;
  root.add(core);

  // Outer rotating containment gimbal rings
  const ringMat = new THREE.MeshStandardMaterial({
    color: isChrono ? 0x92400e : isPhantom ? 0x581c87 : 0x334155,
    metalness: 0.85,
    roughness: 0.25,
  });
  const ringOuter = new THREE.Mesh(
    new THREE.TorusGeometry(isChrono ? 1.24 : 1.12, isChrono ? 0.075 : 0.055, 12, isChrono ? 6 : 48),
    ringMat
  );
  root.add(ringOuter);

  const ringInner = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.04, 10, isPhantom ? 4 : 40),
    irisMat
  );
  ringInner.rotation.y = Math.PI * 0.5;
  root.add(ringInner);

  // Expressive Eye & Pupil rotating toward target
  const eyePivot = new THREE.Group();
  const iris = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 16), irisMat);
  iris.position.x = 0.34;
  eyePivot.add(iris);

  const pupil = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x05080f })
  );
  pupil.position.x = 0.62;
  eyePivot.add(pupil);
  root.add(eyePivot);

  // Translucent vision cone along +X of eyePivot
  const visionMat = new THREE.MeshBasicMaterial({
    color: baseIris,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coneGeo = new THREE.ConeGeometry(2.6, 7.5, 20, 1, true);
  coneGeo.rotateZ(Math.PI / 2);
  coneGeo.translate(3.75, 0, 0);
  const visionCone = new THREE.Mesh(coneGeo, visionMat);
  eyePivot.add(visionCone);

  // Lethal attack beam cylinder (scaled & oriented dynamically in world space)
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.85,
  });
  const beamGeo = new THREE.CylinderGeometry(0.11, 0.11, 1, 10);
  beamGeo.rotateZ(Math.PI / 2);
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.visible = false;

  return {
    root,
    ringOuter,
    ringInner,
    irisMat,
    eyePivot,
    visionCone,
    visionMat,
    beamMesh,
    beamMat,
  };
}

export interface BossRig {
  root: THREE.Group;
  core: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  irisMat: THREE.MeshStandardMaterial;
  shieldRings: THREE.Mesh[];
  outerGimbal: THREE.Mesh;
  eyePivot: THREE.Group;
  beamMesh: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  beamMeshB: THREE.Mesh;
  beamMatB: THREE.MeshBasicMaterial;
}

export function buildBossRig(): BossRig {
  const root = new THREE.Group();

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x0e1422,
    metalness: 0.82,
    roughness: 0.22,
    emissive: 0x090d16,
    emissiveIntensity: 0.6,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xf43f5e,
    emissiveIntensity: 2.4,
    roughness: 0.12,
    metalness: 0.6,
  });

  // Monumental crystalline surveillance core
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.75, 0), coreMat);
  root.add(core);

  const outerGimbal = new THREE.Mesh(
    new THREE.TorusGeometry(2.55, 0.12, 10, 42),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.88, roughness: 0.2 })
  );
  root.add(outerGimbal);

  // 4 destructible shield rings representing HP (4 -> 3 -> 2 -> 1 -> 0)
  const shieldColors = [0x38bdf8, 0xc084fc, 0xf59e0b, 0xf43f5e];
  const shieldRings: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const r = 2.95 + i * 0.44;
    const mat = new THREE.MeshStandardMaterial({
      color: shieldColors[i],
      emissive: shieldColors[i],
      emissiveIntensity: 1.4,
      transparent: true,
      opacity: 0.78,
      roughness: 0.2,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.065, 8, 36), mat);
    ring.rotation.x = i * 0.65;
    ring.rotation.y = i * 0.85;
    root.add(ring);
    shieldRings.push(ring);
  }

  // Expressive glowing boss eye
  const eyePivot = new THREE.Group();
  const iris = new THREE.Mesh(new THREE.SphereGeometry(0.88, 18, 14), irisMat);
  iris.position.x = 0.72;
  eyePivot.add(iris);

  const pupil = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0x03050a })
  );
  pupil.position.x = 1.42;
  eyePivot.add(pupil);
  root.add(eyePivot);

  // Lethal beam laser cylinders (primary + secondary for Phase 4 dual_sweep)
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.88,
  });
  const beamGeo = new THREE.CylinderGeometry(0.18, 0.18, 1, 10);
  beamGeo.rotateZ(Math.PI / 2);
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.visible = false;

  const beamMatB = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.88,
  });
  const beamGeoB = new THREE.CylinderGeometry(0.18, 0.18, 1, 10);
  beamGeoB.rotateZ(Math.PI / 2);
  const beamMeshB = new THREE.Mesh(beamGeoB, beamMatB);
  beamMeshB.visible = false;

  return {
    root,
    core,
    coreMat,
    irisMat,
    shieldRings,
    outerGimbal,
    eyePivot,
    beamMesh,
    beamMat,
    beamMeshB,
    beamMatB,
  };
}

export function buildCrateMesh(size: number, phase: string | undefined): {
  group: THREE.Group;
  edgeMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const isB = phase === 'B';
  const isA = phase === 'A';
  const accentHex = isB ? 0xfb7185 : isA ? 0x38bdf8 : 0xf59e0b;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: isB ? 0x2b1725 : 0x1a2838,
    metalness: 0.58,
    roughness: 0.44,
    envMapIntensity: 1.15,
  });
  const bracketMat = new THREE.MeshStandardMaterial({
    color: 0x52657c,
    metalness: 0.88,
    roughness: 0.22,
    envMapIntensity: 1.35,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.25,
    roughness: 0.2,
    metalness: 0.65,
  });

  // Main containment block
  const core = new THREE.Mesh(new THREE.BoxGeometry(size, size, size * 0.96), bodyMat);
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  // Corner bumper frame bars (top/bottom + vertical corner struts)
  const frameThick = size * 0.12;
  const xBarGeo = new THREE.BoxGeometry(size * 1.04, frameThick, size * 1.04);
  const topBar = new THREE.Mesh(xBarGeo, bracketMat);
  topBar.position.y = size * 0.44;
  const botBar = new THREE.Mesh(xBarGeo, bracketMat);
  botBar.position.y = -size * 0.44;
  group.add(topBar, botBar);

  // Glowing side core strips on both Z and X faces
  const coreStripZ = new THREE.Mesh(
    new THREE.BoxGeometry(size * 0.44, size * 0.44, size * 1.01),
    edgeMat
  );
  const coreStripX = new THREE.Mesh(
    new THREE.BoxGeometry(size * 1.02, size * 0.44, size * 0.44),
    edgeMat
  );
  group.add(coreStripZ, coreStripX);

  const innerDarkZ = new THREE.Mesh(
    new THREE.BoxGeometry(size * 0.28, size * 0.28, size * 1.04),
    bodyMat
  );
  const innerDarkX = new THREE.Mesh(
    new THREE.BoxGeometry(size * 1.05, size * 0.28, size * 0.28),
    bodyMat
  );
  group.add(innerDarkZ, innerDarkX);

  return { group, edgeMat };
}

export function buildTerminalMesh(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x101c2b,
    metalness: 0.72,
    roughness: 0.34,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.0,
    roughness: 0.12,
  });
  const holoMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.18, 0.85), bodyMat);
  base.position.y = 0.09;
  g.add(base);

  const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.48, 0.46), bodyMat);
  pillar.position.y = 0.82;
  pillar.castShadow = true;
  g.add(pillar);

  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.5), screenMat);
  screen.position.y = 1.24;
  g.add(screen);

  // Floating holographic data projection pane above the console!
  const holo = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.58), holoMat);
  holo.position.set(0, 2.02, 0.05);
  g.add(holo);
  const holoBorder = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.025, 0.03), screenMat);
  holoBorder.position.set(0, 2.31, 0.05);
  g.add(holoBorder);
  const holoBorderBot = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.025, 0.03), screenMat);
  holoBorderBot.position.set(0, 1.73, 0.05);
  g.add(holoBorderBot);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.65, 8), bodyMat);
  antenna.position.set(0.32, 1.72, -0.1);
  g.add(antenna);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), screenMat);
  tip.position.set(0.32, 2.06, -0.1);
  g.add(tip);

  return g;
}

export function buildCheckpointMesh(): {
  group: THREE.Group;
  beacon: THREE.Mesh;
  beaconMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.65,
    roughness: 0.4,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    emissive: 0x334155,
    emissiveIntensity: 0.6,
    roughness: 0.25,
    metalness: 0.5,
  });

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.66, 0.22, 8), baseMat);
  pedestal.position.y = 0.11;
  group.add(pedestal);

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.9, 0.28), baseMat);
  post.position.y = 1.05;
  post.castShadow = true;
  group.add(post);

  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.32), beaconMat);
  strip.position.y = 1.05;
  group.add(strip);

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), beaconMat);
  beacon.position.y = 2.38;
  group.add(beacon);

  return { group, beacon, beaconMat };
}

export function buildFragmentMesh(phase: string | undefined, secret = false): {
  group: THREE.Group;
  outer: THREE.Mesh;
  core: THREE.Mesh;
} {
  const group = new THREE.Group();
  const col = secret ? 0xfbbf24 : phase === 'B' ? 0xfb7185 : phase === 'A' ? 0x38bdf8 : 0x34d399;

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xeef5fc,
    emissive: col,
    emissiveIntensity: secret ? 2.6 : 2.2,
    roughness: 0.1,
    metalness: 0.85,
  });
  const outerMat = new THREE.MeshStandardMaterial({
    color: col,
    emissive: col,
    emissiveIntensity: secret ? 1.4 : 0.9,
    roughness: 0.2,
    metalness: 0.7,
    wireframe: !secret,
  });

  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(secret ? 0.44 : 0.38, 0),
    coreMat
  );
  group.add(core);

  const outer = new THREE.Mesh(
    new THREE.TorusGeometry(secret ? 0.68 : 0.56, secret ? 0.055 : 0.04, 8, secret ? 6 : 24),
    outerMat
  );
  group.add(outer);

  return { group, outer, core };
}

export function buildExitPortalMesh(w: number, h: number, lockCount: number): {
  group: THREE.Group;
  fieldMat: THREE.MeshBasicMaterial;
  ring: THREE.Mesh;
  lockMats: THREE.MeshStandardMaterial[];
} {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x0f1a28,
    metalness: 0.75,
    roughness: 0.35,
  });
  const fieldMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });

  // Left & Right solid jamb pillars
  const jambGeo = new THREE.BoxGeometry(0.38, h + 0.4, 1.35);
  const jambL = new THREE.Mesh(jambGeo, frameMat);
  jambL.position.set(-w * 0.5 - 0.18, h * 0.5, 0);
  jambL.castShadow = true;
  const jambR = new THREE.Mesh(jambGeo, frameMat);
  jambR.position.set(w * 0.5 + 0.18, h * 0.5, 0);
  jambR.castShadow = true;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.85, 0.42, 1.45), frameMat);
  lintel.position.set(0, h + 0.18, 0);
  group.add(jambL, jambR, lintel);

  // Energy vortex plane
  const field = new THREE.Mesh(new THREE.PlaneGeometry(w, h), fieldMat);
  field.position.set(0, h * 0.5, 0);
  group.add(field);

  // Rotating ring inside portal
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(Math.min(w, h) * 0.36, 0.06, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xeef5fc })
  );
  ring.position.set(0, h * 0.5, 0.08);
  group.add(ring);

  // Optional lock status cubes above portal
  const lockMats: THREE.MeshStandardMaterial[] = [];
  if (lockCount > 0) {
    const gap = 0.65;
    const startX = -((lockCount - 1) * gap) * 0.5;
    for (let i = 0; i < lockCount; i++) {
      const m = new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0xf43f5e,
        emissiveIntensity: 1.2,
        roughness: 0.25,
      });
      lockMats.push(m);
      const pip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), m);
      pip.position.set(startX + i * gap, h + 0.85, 0);
      group.add(pip);
    }
  }

  return { group, fieldMat, ring, lockMats };
}
