import * as THREE from 'three';

export interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  coatLeft: THREE.Mesh;
  coatRight: THREE.Mesh;
  packRing: THREE.Mesh;
  visorMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  auraRing: THREE.Mesh;
  stasisDome: THREE.Mesh;
  stasisNodes: THREE.Group;
  grvStreaks: THREE.Group;
  scarfMeshes: THREE.Mesh[];
  contactShadow: THREE.Mesh;
}

export function buildPlayerRig(shadowTex: THREE.CanvasTexture): PlayerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Strong material value/roughness contrast so THE RUNNER reads crisply in 3D lighting
  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x1a2a3f,
    metalness: 0.42,
    roughness: 0.56,
    envMapIntensity: 1.15,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x4b6e94,
    metalness: 0.84,
    roughness: 0.2,
    envMapIntensity: 2.0,
  });
  const coatMat = new THREE.MeshStandardMaterial({
    color: 0x0b1320,
    metalness: 0.08,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.1,
    roughness: 0.14,
    metalness: 0.78,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xf4faff,
    emissive: 0x7dd3fc,
    emissiveIntensity: 2.75,
    roughness: 0.04,
    metalness: 0.95,
    envMapIntensity: 2.1,
  });

  // Slightly scaled-up heroic athletic proportions for instant readability
  body.scale.setScalar(1.08);

  // Tapered waist & armored utility belt
  const waist = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.26), suitMat);
  waist.position.set(0, 0.68, 0);
  waist.castShadow = true;
  body.add(waist);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.065, 0.31), plateMat);
  belt.position.set(0.01, 0.75, 0);
  body.add(belt);
  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.11), trimMat);
  beltBuckle.position.set(0.19, 0.75, 0);
  body.add(beltBuckle);

  // Sculpted inverted-trapezoid chest armor + pectoral plates
  const upperTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.17, 0.44, 6), plateMat);
  upperTorso.position.set(0.02, 0.96, 0);
  upperTorso.scale.set(1.05, 1, 0.86);
  upperTorso.castShadow = true;
  body.add(upperTorso);

  const chestGuard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.34), suitMat);
  chestGuard.position.set(0.14, 0.98, 0);
  chestGuard.rotation.z = -0.14;
  body.add(chestGuard);

  // Glowing reactor core diamond on sternum & recessed spine conduit strip
  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), visorMat);
  chestCore.position.set(0.24, 0.97, 0);
  chestCore.scale.set(0.55, 1.2, 0.95);
  body.add(chestCore);

  const spineLight = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.36, 0.075), trimMat);
  spineLight.position.set(-0.21, 0.95, 0);
  body.add(spineLight);

  // Layered high-collar cybernetic cowl mantle
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.23, 0.15, 8), coatMat);
  mantle.position.set(-0.02, 1.15, 0);
  body.add(mantle);
  const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.018, 6, 18), trimMat);
  collarTrim.rotation.x = Math.PI * 0.5;
  collarTrim.position.set(-0.01, 1.22, 0);
  body.add(collarTrim);

  // Articulated swept tactical trench coat-tails (pivot from waist so they billow smoothly!)
  const makeCoatTail = (zSign: number) => {
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.19), coatMat);
    g.geometry.translate(-0.04, -0.24, 0);
    g.position.set(-0.13, 0.78, zSign * 0.1);
    g.rotation.z = 0.26;
    g.rotation.x = zSign * 0.08;
    // Glowing hem trim line along rear tip
    const hem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.18), trimMat);
    hem.position.set(-0.09, -0.47, 0);
    g.add(hem);
    return g;
  };
  const coatLeft = makeCoatTail(-1);
  const coatRight = makeCoatTail(1);
  body.add(coatLeft, coatRight);

  // Angular beveled shoulder pauldrons with subtle rim edge
  const finGeo = new THREE.BoxGeometry(0.26, 0.1, 0.17);
  const pLeft = new THREE.Mesh(finGeo, plateMat);
  pLeft.position.set(-0.01, 1.1, -0.27);
  pLeft.rotation.set(-0.26, 0, -0.18);
  pLeft.castShadow = true;
  const pRight = new THREE.Mesh(finGeo, plateMat);
  pRight.position.set(-0.01, 1.1, 0.27);
  pRight.rotation.set(0.26, 0, -0.18);
  pRight.castShadow = true;
  body.add(pLeft, pRight);

  // Sleek dorsal chronos reactor harness with spinning holographic ring
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.28), suitMat);
  pack.position.set(-0.23, 0.96, 0);
  pack.rotation.z = 0.14;
  body.add(pack);
  const packPlate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.32), plateMat);
  packPlate.position.set(-0.3, 0.96, 0);
  packPlate.rotation.z = 0.14;
  body.add(packPlate);

  const packRing = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.024, 8, 24), trimMat);
  packRing.position.set(-0.36, 0.96, 0);
  packRing.rotation.y = Math.PI * 0.5;
  body.add(packRing);

  // Sculpted angular cyber-runner Helmet + crest + twin swept fins + bold slanted optical visor
  const head = new THREE.Group();
  head.position.set(0.03, 1.36, 0);
  const helmCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), plateMat);
  helmCore.scale.set(1.22, 1.0, 0.92);
  helmCore.castShadow = true;
  head.add(helmCore);

  // Darker lower chin/jaw guard for layered mask silhouette
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.32), suitMat);
  jaw.position.set(0.08, -0.09, 0);
  jaw.rotation.z = 0.12;
  head.add(jaw);

  const helmCrest = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.075, 0.09), suitMat);
  helmCrest.position.set(-0.04, 0.2, 0);
  helmCrest.rotation.z = 0.2;
  head.add(helmCrest);

  // Twin swept rear cyber-fins (iconic silhouette at gameplay scale!)
  const finGeoHead = new THREE.BoxGeometry(0.28, 0.045, 0.035);
  const finL = new THREE.Mesh(finGeoHead, trimMat);
  finL.position.set(-0.24, 0.14, -0.14);
  finL.rotation.z = 0.48;
  const finR = new THREE.Mesh(finGeoHead, trimMat);
  finR.position.set(-0.24, 0.14, 0.14);
  finR.rotation.z = 0.48;
  head.add(finL, finR);

  // Bold wrap-around glowing optical visor slash
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.38), visorMat);
  visor.position.set(0.22, 0.02, 0);
  visor.rotation.z = -0.16;
  head.add(visor);
  body.add(head);

  // Long agile tapered legs with armored knee pads, greaves & glowing sole thrusters
  const makeLeg = (zOffset: number) => {
    const g = new THREE.Group();
    g.position.set(0, 0.62, zOffset);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.068, 0.34, 8), suitMat);
    thigh.position.y = -0.17;
    thigh.castShadow = true;
    g.add(thigh);
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.13), plateMat);
    knee.position.set(0.05, -0.32, 0);
    g.add(knee);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.29, 8), plateMat);
    shin.position.set(-0.02, -0.45, 0);
    shin.castShadow = true;
    g.add(shin);
    const ankleRing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.14), trimMat);
    ankleRing.position.set(-0.01, -0.52, 0);
    g.add(ankleRing);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.095, 0.15), suitMat);
    boot.position.set(0.07, -0.575, 0);
    g.add(boot);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.036, 0.16), trimMat);
    sole.position.set(0.07, -0.615, 0);
    g.add(sole);
    return g;
  };
  const leftLeg = makeLeg(-0.105);
  const rightLeg = makeLeg(0.105);
  body.add(leftLeg, rightLeg);

  // Agile tapered arms with armored forearm bracers & wrist emitters
  const makeArm = (zOffset: number) => {
    const g = new THREE.Group();
    g.position.set(0.02, 1.06, zOffset);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.43, 8), suitMat);
    upper.position.y = -0.2;
    upper.castShadow = true;
    g.add(upper);
    const bracer = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.19, 0.11), plateMat);
    bracer.position.set(0.025, -0.33, 0);
    g.add(bracer);
    const emitter = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.05, 0.125), trimMat);
    emitter.position.set(0.035, -0.42, 0);
    g.add(emitter);
    return g;
  };
  const leftArm = makeArm(-0.23);
  const rightArm = makeArm(0.23);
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
  auraRing.position.set(0, 0.9, 0);
  root.add(auraRing);

  // Time Freeze glacial stasis dome around protagonist
  const stasisDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      wireframe: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  stasisDome.position.set(0, 0.9, 0);
  root.add(stasisDome);

  // Rotating hexagonal glacial stasis crystal nodes for FRZ readability
  const stasisNodes = new THREE.Group();
  stasisNodes.position.set(0, 0.9, 0);
  const shardGeo = new THREE.OctahedronGeometry(0.14, 0);
  shardGeo.scale(0.6, 1.45, 0.6);
  const shardMat = new THREE.MeshBasicMaterial({
    color: 0xa5f3fc,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const node = new THREE.Mesh(shardGeo, shardMat);
    node.position.set(Math.cos(a) * 1.52, (i % 2 === 0 ? 1 : -1) * 0.28, Math.sin(a) * 1.52);
    node.rotation.set(0.35, -a, 0.22);
    stasisNodes.add(node);
  }
  stasisNodes.visible = false;
  root.add(stasisNodes);

  // Directional gravity flux streak lines (pulse brightly on GRV inversion / shift)
  const grvStreaks = new THREE.Group();
  grvStreaks.position.set(0, 0.95, 0);
  const streakGeo = new THREE.BoxGeometry(0.055, 1.15, 0.055);
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0x2dd4bf,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const streakOffsets: Array<[number, number, number]> = [
    [-0.95, -0.4, 0.35],
    [0.92, 0.2, -0.25],
    [-0.58, 0.55, -0.48],
    [0.62, -0.5, 0.45],
    [-1.22, 0.1, -0.1],
    [1.18, -0.15, 0.12],
    [-0.25, 0.72, 0.52],
    [0.28, -0.7, -0.5],
  ];
  for (let i = 0; i < streakOffsets.length; i++) {
    const st = new THREE.Mesh(streakGeo, streakMat);
    const [ox, oy, oz] = streakOffsets[i];
    st.position.set(ox, oy, oz);
    st.scale.y = 0.7 + (i % 3) * 0.32;
    grvStreaks.add(st);
  }
  grvStreaks.visible = false;
  root.add(grvStreaks);

  // Trailing tapered glowing holographic energy scarf ribbon
  const scarfMeshes: THREE.Mesh[] = [];
  const scarfGeo = new THREE.BoxGeometry(0.34, 0.06, 0.14);
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(scarfGeo, trimMat);
    const s = 1 - i * 0.15;
    m.scale.set(s * 1.4, s * 0.92, s * 0.85);
    scarfMeshes.push(m);
  }

  // Rich grounded radial contact shadow disc (projected dynamically beneath Runner in mid-air!)
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.35, 1.75),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.035;

  return {
    root,
    body,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    coatLeft,
    coatRight,
    packRing,
    visorMat,
    trimMat,
    auraRing,
    stasisDome,
    stasisNodes,
    grvStreaks,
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
    color: isPhantom ? 0x20112c : isChrono ? 0x261a0e : 0x111c2b,
    metalness: isPhantom ? 0.5 : 0.82,
    roughness: isPhantom ? 0.32 : 0.26,
    transparent: isPhantom,
    opacity: isPhantom ? 0.86 : 1,
    envMapIntensity: 1.5,
  });
  const baseIris = isPhantom ? 0xe879f9 : isChrono ? 0xfbbf24 : 0x38bdf8;
  const irisMat = new THREE.MeshStandardMaterial({
    color: baseIris,
    emissive: baseIris,
    emissiveIntensity: 2.3,
    roughness: 0.12,
    metalness: 0.6,
  });

  // Layered armored surveillance chassis
  const coreGeo = isPhantom
    ? new THREE.OctahedronGeometry(0.84, 0)
    : isChrono
      ? new THREE.DodecahedronGeometry(0.78, 0)
      : new THREE.OctahedronGeometry(0.74, 1);
  const core = new THREE.Mesh(coreGeo, hullMat);
  core.castShadow = !isPhantom;
  root.add(core);

  // Sculpted dorsal/ventral stabilizer fins (breaks bare geometric sphere/poly look!)
  const ringMat = new THREE.MeshStandardMaterial({
    color: isChrono ? 0x92400e : isPhantom ? 0x6b21a8 : 0x3d516b,
    metalness: 0.88,
    roughness: 0.22,
    envMapIntensity: 1.6,
  });
  const topFin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.28, 0.16), ringMat);
  topFin.position.set(-0.18, 0.72, 0);
  topFin.rotation.z = 0.28;
  const botFin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.24, 0.14), ringMat);
  botFin.position.set(-0.14, -0.68, 0);
  botFin.rotation.z = -0.25;
  root.add(topFin, botFin);

  // Outer notched containment gimbal ring
  const ringOuter = new THREE.Mesh(
    new THREE.TorusGeometry(isChrono ? 1.28 : 1.15, isChrono ? 0.08 : 0.06, 10, isChrono ? 6 : 36),
    ringMat
  );
  // 4 mounting clamps on outer gimbal
  const clampGeo = new THREE.BoxGeometry(0.18, 0.22, 0.2);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const cl = new THREE.Mesh(clampGeo, hullMat);
    cl.position.set(Math.cos(a) * 1.14, Math.sin(a) * 1.14, 0);
    cl.rotation.z = a;
    ringOuter.add(cl);
  }
  root.add(ringOuter);

  const ringInner = new THREE.Mesh(
    new THREE.TorusGeometry(0.94, 0.042, 8, isPhantom ? 4 : 32),
    irisMat
  );
  ringInner.rotation.y = Math.PI * 0.5;
  root.add(ringInner);

  // Expressive Eye Assembly with armored bezel collar & dark aperture pupil
  const eyePivot = new THREE.Group();
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.075, 8, 20), ringMat);
  bezel.rotation.y = Math.PI * 0.5;
  bezel.position.x = 0.52;
  eyePivot.add(bezel);

  const iris = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), irisMat);
  iris.position.x = 0.36;
  eyePivot.add(iris);

  const pupil = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0x04070d })
  );
  pupil.position.x = 0.65;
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
    opacity: 0.88,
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
  core: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  irisMat: THREE.MeshStandardMaterial;
  petals: THREE.Group[];
  satellites: THREE.Group[];
  shutterRing: THREE.Mesh;
  shieldRings: THREE.Mesh[];
  outerGimbal: THREE.Group;
  midGimbal: THREE.Group;
  eyePivot: THREE.Group;
  haloMat: THREE.SpriteMaterial;
  coreHaloMat: THREE.SpriteMaterial;
  phaseRing: THREE.Mesh;
  beamMesh: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  beamMeshB: THREE.Mesh;
  beamMatB: THREE.MeshBasicMaterial;
}

/**
 * Monumental AI construct — layered obsidian armor hull, 6 articulated aperture petals,
 * recessed multi-ring optical lens, counter-rotating notched gyroscopic gimbals,
 * 4 orbiting relay satellites, 4 destructible shield rings, and subtle radial energy halo.
 */
export function buildBossRig(glowTex?: THREE.CanvasTexture): BossRig {
  const root = new THREE.Group();

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x101928,
    metalness: 0.86,
    roughness: 0.24,
    emissive: 0x09101c,
    emissiveIntensity: 0.6,
    envMapIntensity: 1.65,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x2c3f57,
    metalness: 0.88,
    roughness: 0.22,
    envMapIntensity: 1.75,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x0b121d,
    metalness: 0.72,
    roughness: 0.42,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xf43f5e,
    emissiveIntensity: 2.5,
    roughness: 0.1,
    metalness: 0.65,
  });

  // Soft controlled atmospheric halo behind The Observer (never blown out!)
  const haloMat = new THREE.SpriteMaterial({
    map: glowTex ?? null,
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.set(11.5, 11.5, 1);
  halo.position.z = -1.6;
  root.add(halo);

  // Expanding concentric shockwave ring for awakening & phase shifts
  const phaseRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.14, 10, 48),
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  phaseRing.visible = false;
  root.add(phaseRing);

  // Layered reactor core assembly
  const core = new THREE.Group();
  const innerSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1.55, 1), coreMat);
  core.add(innerSphere);

  // Heavy equatorial cooling collar & ribbed spine bands
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.82, 1.82, 0.42, 12), armorMat);
  collar.rotation.z = Math.PI * 0.5;
  core.add(collar);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 0.28), darkMetalMat);
    rib.position.set(0, Math.cos(a) * 1.62, Math.sin(a) * 1.62);
    rib.rotation.x = a;
    core.add(rib);
  }
  // Recessed glowing reactor containment bands + 4 angled energy conduits
  const coreGlowBandL = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.055, 8, 28), irisMat);
  coreGlowBandL.rotation.y = Math.PI * 0.5;
  coreGlowBandL.position.x = -0.58;
  const coreGlowBandR = coreGlowBandL.clone();
  coreGlowBandR.position.x = 0.58;
  core.add(coreGlowBandL, coreGlowBandR);

  const conduitGeo = new THREE.CylinderGeometry(0.065, 0.065, 1.95, 8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const cond = new THREE.Mesh(conduitGeo, armorMat);
    cond.position.set(-0.25, Math.cos(a) * 1.85, Math.sin(a) * 1.85);
    cond.rotation.x = a;
    cond.rotation.z = 0.36;
    const capGlow = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), irisMat);
    capGlow.position.y = 0.96;
    cond.add(capGlow);
    core.add(cond);
  }
  root.add(core);

  // Primary notched outer gyroscopic gimbal ring
  const outerGimbal = new THREE.Group();
  const gRing = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.14, 10, 48), armorMat);
  outerGimbal.add(gRing);
  const finGeo = new THREE.BoxGeometry(0.45, 0.68, 0.26);
  const tickGeo = new THREE.BoxGeometry(0.14, 0.22, 0.3);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const isMajor = i % 2 === 0;
    const node = new THREE.Mesh(isMajor ? finGeo : tickGeo, isMajor ? darkMetalMat : irisMat);
    node.position.set(Math.cos(a) * (isMajor ? 2.75 : 2.52), Math.sin(a) * (isMajor ? 2.75 : 2.52), 0);
    node.rotation.z = a + Math.PI * 0.5;
    outerGimbal.add(node);
  }
  root.add(outerGimbal);

  // Secondary tilted counter-rotating mechanical stabilizer ring
  const midGimbal = new THREE.Group();
  const mRing = new THREE.Mesh(new THREE.TorusGeometry(2.22, 0.085, 8, 36), darkMetalMat);
  midGimbal.add(mRing);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 0.28), armorMat);
    pod.position.set(Math.cos(a) * 2.22, Math.sin(a) * 2.22, 0);
    pod.rotation.z = a;
    midGimbal.add(pod);
  }
  midGimbal.rotation.y = 0.55;
  root.add(midGimbal);

  // 4 destructible translucent shield rings representing HP (4 -> 3 -> 2 -> 1 -> 0)
  const shieldColors = [0x38bdf8, 0xc084fc, 0xf59e0b, 0xf43f5e];
  const shieldRings: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const r = 3.15 + i * 0.42;
    const mat = new THREE.MeshStandardMaterial({
      color: shieldColors[i],
      emissive: shieldColors[i],
      emissiveIntensity: 1.45,
      transparent: true,
      opacity: 0.76,
      roughness: 0.18,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 8, 42), mat);
    ring.rotation.x = i * 0.65;
    ring.rotation.y = i * 0.85;
    root.add(ring);
    shieldRings.push(ring);
  }

  // 4 floating satellite relay pylons orbiting in formation around The Observer
  const satellites: THREE.Group[] = [];
  const satBodyGeo = new THREE.OctahedronGeometry(0.32, 0);
  const satRingGeo = new THREE.TorusGeometry(0.46, 0.035, 6, 16);
  for (let i = 0; i < 4; i++) {
    const sg = new THREE.Group();
    const sBody = new THREE.Mesh(satBodyGeo, armorMat);
    const sRing = new THREE.Mesh(satRingGeo, irisMat);
    const sFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.14), darkMetalMat);
    sg.add(sBody, sRing, sFin);
    root.add(sg);
    satellites.push(sg);
  }

  // Expressive Eye Assembly with 6 Articulated Aperture Armor Petals + Shutter Ring
  const eyePivot = new THREE.Group();
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.14, 10, 28), armorMat);
  bezel.rotation.y = Math.PI * 0.5;
  bezel.position.x = 1.15;
  eyePivot.add(bezel);

  const shutterRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.05, 6, 6), irisMat);
  shutterRing.rotation.y = Math.PI * 0.5;
  shutterRing.position.x = 1.24;
  eyePivot.add(shutterRing);

  const iris = new THREE.Mesh(new THREE.SphereGeometry(0.84, 20, 16), irisMat);
  iris.position.x = 0.72;
  eyePivot.add(iris);

  const pupil = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0x03050a })
  );
  pupil.position.x = 1.42;
  eyePivot.add(pupil);

  // Crisp inner optical core flare behind the eye aperture
  const coreHaloMat = new THREE.SpriteMaterial({
    map: glowTex ?? null,
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coreHalo = new THREE.Sprite(coreHaloMat);
  coreHalo.scale.set(4.2, 4.2, 1);
  coreHalo.position.set(1.55, 0, 0);
  eyePivot.add(coreHalo);

  // 6 mechanical aperture armor petals framing the central lens (open wide on attacks!)
  const petals: THREE.Group[] = [];
  const petalBladeGeo = new THREE.BoxGeometry(0.95, 0.42, 0.18);
  petalBladeGeo.translate(0.45, 0.18, 0);
  for (let i = 0; i < 6; i++) {
    const holder = new THREE.Group();
    const angle = (i / 6) * Math.PI * 2;
    holder.rotation.x = angle;
    const pivot = new THREE.Group();
    pivot.position.set(1.05, 1.05, 0);
    const blade = new THREE.Mesh(petalBladeGeo, armorMat);
    const tipTrim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.2), irisMat);
    tipTrim.position.set(0.76, 0.36, 0);
    blade.add(tipTrim);
    pivot.add(blade);
    holder.add(pivot);
    eyePivot.add(holder);
    petals.push(pivot);
  }
  root.add(eyePivot);

  // Dual lethal plasma beam cylinders (primary + secondary for Phase 4 dual_sweep)
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.9,
  });
  const beamGeo = new THREE.CylinderGeometry(0.2, 0.2, 1, 10);
  beamGeo.rotateZ(Math.PI / 2);
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  const beamCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 1, 8).rotateZ(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  beamMesh.add(beamCore);
  beamMesh.visible = false;

  const beamMatB = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.9,
  });
  const beamGeoB = new THREE.CylinderGeometry(0.19, 0.19, 1, 10);
  beamGeoB.rotateZ(Math.PI / 2);
  const beamMeshB = new THREE.Mesh(beamGeoB, beamMatB);
  const beamCoreB = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 1, 8).rotateZ(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xfff7ed })
  );
  beamMeshB.add(beamCoreB);
  beamMeshB.visible = false;

  return {
    root,
    core,
    coreMat,
    irisMat,
    petals,
    satellites,
    shutterRing,
    shieldRings,
    outerGimbal,
    midGimbal,
    eyePivot,
    haloMat,
    coreHaloMat,
    phaseRing,
    beamMesh,
    beamMat,
    beamMeshB,
    beamMatB,
  };
}

export function buildCrateMesh(
  size: number,
  phase: string | undefined,
  shadowTex?: THREE.CanvasTexture
): {
  group: THREE.Group;
  edgeMat: THREE.MeshStandardMaterial;
  shadowMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  const isB = phase === 'B';
  const isA = phase === 'A';
  const accentHex = isB ? 0xfb7185 : isA ? 0x38bdf8 : 0xf59e0b;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: isB ? 0x261220 : 0x162230,
    metalness: 0.56,
    roughness: 0.48,
    envMapIntensity: 1.2,
  });
  const bracketMat = new THREE.MeshStandardMaterial({
    color: 0x4b5f78,
    metalness: 0.88,
    roughness: 0.22,
    envMapIntensity: 1.45,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.35,
    roughness: 0.18,
    metalness: 0.7,
  });

  // Main containment block
  const core = new THREE.Mesh(new THREE.BoxGeometry(size, size, size * 0.96), bodyMat);
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  // Heavy top/bottom bumper collars + 4 vertical corner struts
  const frameThick = size * 0.13;
  const xBarGeo = new THREE.BoxGeometry(size * 1.05, frameThick, size * 1.05);
  const topBar = new THREE.Mesh(xBarGeo, bracketMat);
  topBar.position.y = size * 0.435;
  const botBar = new THREE.Mesh(xBarGeo, bracketMat);
  botBar.position.y = -size * 0.435;
  group.add(topBar, botBar);

  const strutGeo = new THREE.BoxGeometry(size * 0.14, size * 0.96, size * 0.14);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const st = new THREE.Mesh(strutGeo, bracketMat);
      st.position.set(sx * size * 0.45, 0, sz * size * 0.45);
      group.add(st);
    }
  }

  // Glowing containment frame strips recessed into outer steel
  const coreStripZ = new THREE.Mesh(
    new THREE.BoxGeometry(size * 0.44, size * 0.44, size * 1.0),
    edgeMat
  );
  const coreStripX = new THREE.Mesh(
    new THREE.BoxGeometry(size * 1.01, size * 0.44, size * 0.44),
    edgeMat
  );
  group.add(coreStripZ, coreStripX);

  const innerDarkZ = new THREE.Mesh(
    new THREE.BoxGeometry(size * 0.28, size * 0.28, size * 1.03),
    bodyMat
  );
  const innerDarkX = new THREE.Mesh(
    new THREE.BoxGeometry(size * 1.04, size * 0.28, size * 0.28),
    bodyMat
  );
  group.add(innerDarkZ, innerDarkX);

  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size * 1.65, size * 1.35),
    new THREE.MeshBasicMaterial({
      map: shadowTex ?? null,
      color: 0x000000,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;

  return { group, edgeMat, shadowMesh };
}

export function buildTerminalMesh(
  screenTex?: THREE.CanvasTexture,
  shadowTex?: THREE.CanvasTexture,
  glowTex?: THREE.CanvasTexture
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x101c2b,
    metalness: 0.72,
    roughness: 0.36,
    envMapIntensity: 1.3,
  });
  const trimMetal = new THREE.MeshStandardMaterial({
    color: 0x3b4f68,
    metalness: 0.85,
    roughness: 0.24,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: screenTex ? 0xe0f2fe : 0x38bdf8,
    map: screenTex ?? null,
    emissive: 0x38bdf8,
    emissiveMap: screenTex ?? null,
    emissiveIntensity: screenTex ? 1.6 : 1.9,
    roughness: 0.14,
  });
  const holoMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    map: screenTex ?? null,
    transparent: true,
    opacity: screenTex ? 0.56 : 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  // Stepped reinforced base plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.18, 0.92), trimMetal);
  base.position.y = 0.09;
  g.add(base);

  // Angled industrial console housing
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.46, 0.48), bodyMat);
  pillar.position.y = 0.82;
  pillar.castShadow = true;
  g.add(pillar);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.56, 0.58), trimMetal);
  hood.position.set(0, 1.34, 0.04);
  g.add(hood);

  // Crisp glowing data readout screen (procedural UI!)
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.42), screenMat);
  screen.position.set(0, 1.34, 0.34);
  g.add(screen);

  // Twin side armored conduit fins
  const finL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.32), trimMetal);
  finL.position.set(-0.42, 0.72, -0.02);
  const finR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.32), trimMetal);
  finR.position.set(0.42, 0.72, -0.02);
  g.add(finL, finR);

  // Floating holographic data projection pane above the console
  const holo = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.64), holoMat);
  holo.position.set(0, 2.08, 0.05);
  g.add(holo);
  const barMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const holoBorder = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.026, 0.03), barMat);
  holoBorder.position.set(0, 2.41, 0.05);
  const holoBorderBot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.026, 0.03), barMat);
  holoBorderBot.position.set(0, 1.75, 0.05);
  g.add(holoBorder, holoBorderBot);

  // Telemetry antenna mast + beacon tip
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.72, 8), trimMetal);
  antenna.position.set(0.36, 1.88, -0.14);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), screenMat);
  tip.position.set(0.36, 2.26, -0.14);
  g.add(antenna, tip);

  // Grounded contact AO + soft cyan bounce pool onto wet platform deck
  if (shadowTex) {
    const ao = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.8),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.85, depthWrite: false })
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = 0.028;
    g.add(ao);
  }
  if (glowTex) {
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.2),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.036, 0.28);
    g.add(pool);
  }

  return g;
}

export function buildCheckpointMesh(shadowTex?: THREE.CanvasTexture): {
  group: THREE.Group;
  beacon: THREE.Mesh;
  beaconMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1a2636,
    metalness: 0.72,
    roughness: 0.36,
  });
  const finMat = new THREE.MeshStandardMaterial({
    color: 0x3a4d66,
    metalness: 0.85,
    roughness: 0.24,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    emissive: 0x334155,
    emissiveIntensity: 0.6,
    roughness: 0.2,
    metalness: 0.6,
  });

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.74, 0.24, 8), baseMat);
  pedestal.position.y = 0.12;
  group.add(pedestal);

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.95, 0.28), baseMat);
  post.position.y = 1.08;
  post.castShadow = true;
  group.add(post);

  // Twin side stabilizer fins
  const finL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.25, 0.22), finMat);
  finL.position.set(-0.22, 0.85, 0);
  finL.rotation.z = -0.14;
  const finR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.25, 0.22), finMat);
  finR.position.set(0.22, 0.85, 0);
  finR.rotation.z = 0.14;
  group.add(finL, finR);

  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.56, 0.32), beaconMat);
  strip.position.y = 1.08;
  group.add(strip);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.04, 6, 16), finMat);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.y = 2.04;
  group.add(collar);

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), beaconMat);
  beacon.position.y = 2.48;
  group.add(beacon);

  if (shadowTex) {
    const ao = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 1.7),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.82, depthWrite: false })
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = 0.028;
    group.add(ao);
  }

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
    emissiveIntensity: secret ? 2.5 : 2.1,
    roughness: 0.08,
    metalness: 0.88,
  });
  const outerMat = new THREE.MeshStandardMaterial({
    color: col,
    emissive: col,
    emissiveIntensity: secret ? 1.4 : 0.9,
    roughness: 0.2,
    metalness: 0.72,
    wireframe: !secret,
  });

  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(secret ? 0.44 : 0.38, 0),
    coreMat
  );
  group.add(core);

  const outer = new THREE.Mesh(
    new THREE.TorusGeometry(secret ? 0.68 : 0.56, secret ? 0.055 : 0.042, 8, secret ? 6 : 24),
    outerMat
  );
  group.add(outer);

  return { group, outer, core };
}

export function buildExitPortalMesh(
  w: number,
  h: number,
  lockCount: number,
  shadowTex?: THREE.CanvasTexture,
  glowTex?: THREE.CanvasTexture
): {
  group: THREE.Group;
  fieldMat: THREE.MeshBasicMaterial;
  ring: THREE.Mesh;
  lockMats: THREE.MeshStandardMaterial[];
  floorGlowMat: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x101c2c,
    metalness: 0.76,
    roughness: 0.36,
    envMapIntensity: 1.4,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x3f546e,
    metalness: 0.86,
    roughness: 0.24,
  });
  const fieldMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });

  // Monumental beveled gateway jambs + angled buttress fins
  const jambGeo = new THREE.BoxGeometry(0.46, h + 0.52, 1.42);
  const jambL = new THREE.Mesh(jambGeo, frameMat);
  jambL.position.set(-w * 0.5 - 0.22, h * 0.5, 0);
  jambL.castShadow = true;
  const jambR = new THREE.Mesh(jambGeo, frameMat);
  jambR.position.set(w * 0.5 + 0.22, h * 0.5, 0);
  jambR.castShadow = true;
  const buttressGeo = new THREE.BoxGeometry(0.28, h * 0.72, 1.1);
  const butL = new THREE.Mesh(buttressGeo, trimMat);
  butL.position.set(-w * 0.5 - 0.52, h * 0.36, 0);
  butL.rotation.z = -0.09;
  const butR = new THREE.Mesh(buttressGeo, trimMat);
  butR.position.set(w * 0.5 + 0.52, h * 0.36, 0);
  butR.rotation.z = 0.09;

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 1.18, 0.48, 1.56), trimMat);
  lintel.position.set(0, h + 0.24, 0);
  group.add(jambL, jambR, butL, butR, lintel);

  // Subtle glowing vertical jamb light rails
  const railMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  const railGeo = new THREE.BoxGeometry(0.065, h, 0.08);
  const railL = new THREE.Mesh(railGeo, railMat);
  railL.position.set(-w * 0.5 - 0.02, h * 0.5, 0.72);
  const railR = new THREE.Mesh(railGeo, railMat);
  railR.position.set(w * 0.5 + 0.02, h * 0.5, 0.72);
  group.add(railL, railR);

  // Energy vortex plane
  const field = new THREE.Mesh(new THREE.PlaneGeometry(w, h), fieldMat);
  field.position.set(0, h * 0.5, 0);
  group.add(field);

  // Rotating ring inside portal
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(Math.min(w, h) * 0.36, 0.062, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xeef5fc })
  );
  ring.position.set(0, h * 0.5, 0.08);
  group.add(ring);

  // Optional lock status cubes mounted above portal lintel
  const lockMats: THREE.MeshStandardMaterial[] = [];
  if (lockCount > 0) {
    const gap = 0.65;
    const startX = -((lockCount - 1) * gap) * 0.5;
    for (let i = 0; i < lockCount; i++) {
      const m = new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0xf43f5e,
        emissiveIntensity: 1.35,
        roughness: 0.25,
      });
      lockMats.push(m);
      const pip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), m);
      pip.position.set(startX + i * gap, h + 0.88, 0);
      group.add(pip);
    }
  }

  // Grounded portal AO shadow & dynamic floor energy bounce pool
  if (shadowTex) {
    const ao = new THREE.Mesh(
      new THREE.PlaneGeometry(w + 2.8, 2.8),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.84, depthWrite: false })
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = 0.03;
    group.add(ao);
  }
  const floorGlowMat = new THREE.MeshBasicMaterial({
    map: glowTex ?? null,
    color: 0x34d399,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(w + 3.6, 3.8), floorGlowMat);
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.set(0, 0.04, 0.55);
  group.add(floorGlow);

  return { group, fieldMat, ring, lockMats, floorGlowMat };
}
