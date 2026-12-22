import l1MegacityUrl from '../assets/images/biome_l1_megacity_1797932951589.jpg';
import l2ChronoUrl from '../assets/images/biome_l2_chrono_1797932954572.jpg';
import l3GravityUrl from '../assets/images/biome_l3_gravity_1797932955352.jpg';
import l4ArchiveUrl from '../assets/images/biome_l4_archive_1797932956301.jpg';
import l5NexusUrl from '../assets/images/biome_l5_nexus_1797932957807.jpg';
import nullRuptureUrl from '../assets/images/biome_null_rupture_1797932957798.jpg';

export interface LevelVisualTheme {
  levelId: number;
  biomeLabel: string;
  backdropUrl: string;
  /** Vertical UV repeat crop (<= 1) to trim any thin edge borders from generated matte art */
  backdropCropY: number;
  /** CSS scale factor for HTML thumbnail cards matching backdropCropY */
  cardScale: number;
  bgColor: number;
  fogDensity: number;
  keyLightHex: number;
  keyLightIntensity: number;
  /** Off-axis key light offset relative to camera focus so top/front/side faces carve real 3D planes */
  keyOffsetX: number;
  keyOffsetY: number;
  keyOffsetZ: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  rimLightHex: number;
  rimIntensity: number;
  /** Colored lower-chasm bounce fill connecting abyss glow to platform undersides & character boots */
  bounceLightHex: number;
  bounceIntensity: number;
  /** Color of low-horizon 3D midground viaducts & piers bridging matte backdrop and gameplay plane */
  midArchHex: number;
  midArchTrimHex: number;
  /** Subtle atmospheric harmony tint applied to distant matte painting so foreground & background lock together */
  matteTintHex: number;
  shaftHex: number;
  mistHex: number;
  orbitalHex: number;
  dustHex: number;
  rainHex: number;
  rainOpacity: number;
  platformBodyHex: number;
  platformDeckHex: number;
  platformTrimHex: number;
  /** Primary architectural slab material character for this biome */
  primaryMaterial: 'concrete' | 'metal';
  accentCss: string;
  cardGradient: string;
  lampHaloHex: number;
}

export const NULL_RUPTURE_BACKDROP_URL = nullRuptureUrl;

export const LEVEL_VISUAL_THEMES: Record<number, LevelVisualTheme> = {
  1: {
    levelId: 1,
    biomeLabel: 'Outer Megacity',
    backdropUrl: l1MegacityUrl,
    backdropCropY: 1,
    cardScale: 1,
    bgColor: 0x060f1d,
    fogDensity: 0.0092,
    keyLightHex: 0xd9ecff,
    keyLightIntensity: 2.55,
    keyOffsetX: 19,
    keyOffsetY: 22,
    keyOffsetZ: 12,
    hemiSkyHex: 0x5d94d4,
    hemiGroundHex: 0x0a1524,
    rimLightHex: 0x38bdf8,
    rimIntensity: 1.9,
    bounceLightHex: 0x255b8f,
    bounceIntensity: 0.92,
    midArchHex: 0x0c192b,
    midArchTrimHex: 0x38bdf8,
    matteTintHex: 0xd9e8f8,
    shaftHex: 0x50b8f0,
    mistHex: 0x1a4269,
    orbitalHex: 0x38bdf8,
    dustHex: 0x93c5fd,
    rainHex: 0x9ad8ff,
    rainOpacity: 0.38,
    platformBodyHex: 0x2d3a4b,
    platformDeckHex: 0x121e2e,
    platformTrimHex: 0x38bdf8,
    primaryMaterial: 'concrete',
    accentCss: '#38bdf8',
    cardGradient: 'linear-gradient(135deg, #071324 0%, #0e243d 55%, #06101c 100%)',
    lampHaloHex: 0x7dd3fc,
  },
  2: {
    levelId: 2,
    biomeLabel: 'Chrono Vault',
    backdropUrl: l2ChronoUrl,
    backdropCropY: 0.78,
    cardScale: 1.24,
    bgColor: 0x070d14,
    fogDensity: 0.0096,
    keyLightHex: 0xe8eff8,
    keyLightIntensity: 2.45,
    keyOffsetX: 17,
    keyOffsetY: 24,
    keyOffsetZ: 11,
    hemiSkyHex: 0x5a8ca6,
    hemiGroundHex: 0x1f140a,
    rimLightHex: 0xf59e0b,
    rimIntensity: 1.85,
    bounceLightHex: 0x9c5a1a,
    bounceIntensity: 0.88,
    midArchHex: 0x11171f,
    midArchTrimHex: 0xf59e0b,
    matteTintHex: 0xe2e6eb,
    shaftHex: 0x67c8e0,
    mistHex: 0x223b45,
    orbitalHex: 0xf59e0b,
    dustHex: 0xfcd34d,
    rainHex: 0xa5e4f2,
    rainOpacity: 0.28,
    platformBodyHex: 0x29333e,
    platformDeckHex: 0x141b22,
    platformTrimHex: 0xf59e0b,
    primaryMaterial: 'metal',
    accentCss: '#f59e0b',
    cardGradient: 'linear-gradient(135deg, #071018 0%, #1d2022 55%, #0c0e11 100%)',
    lampHaloHex: 0xfbbf24,
  },
  3: {
    levelId: 3,
    biomeLabel: 'Gravity Spire',
    backdropUrl: l3GravityUrl,
    backdropCropY: 1,
    cardScale: 1,
    bgColor: 0x040f16,
    fogDensity: 0.0095,
    keyLightHex: 0xcff7f2,
    keyLightIntensity: 2.45,
    keyOffsetX: -16,
    keyOffsetY: 25,
    keyOffsetZ: 12,
    hemiSkyHex: 0x45a1a3,
    hemiGroundHex: 0x06191c,
    rimLightHex: 0x2dd4bf,
    rimIntensity: 1.95,
    bounceLightHex: 0x137075,
    bounceIntensity: 0.95,
    midArchHex: 0x091a1f,
    midArchTrimHex: 0x2dd4bf,
    matteTintHex: 0xd4eceb,
    shaftHex: 0x2dd4bf,
    mistHex: 0x0f474a,
    orbitalHex: 0x2dd4bf,
    dustHex: 0x99f6e4,
    rainHex: 0x7ee8dc,
    rainOpacity: 0.3,
    platformBodyHex: 0x2b3e45,
    platformDeckHex: 0x0e1d22,
    platformTrimHex: 0x2dd4bf,
    primaryMaterial: 'concrete',
    accentCss: '#2dd4bf',
    cardGradient: 'linear-gradient(135deg, #041217 0%, #0d2e33 55%, #040d11 100%)',
    lampHaloHex: 0x5eead4,
  },
  4: {
    levelId: 4,
    biomeLabel: 'Fractured Archive',
    backdropUrl: l4ArchiveUrl,
    backdropCropY: 1,
    cardScale: 1,
    bgColor: 0x070a18,
    fogDensity: 0.0096,
    keyLightHex: 0xdde5ff,
    keyLightIntensity: 2.5,
    keyOffsetX: 20,
    keyOffsetY: 21,
    keyOffsetZ: 11,
    hemiSkyHex: 0x5a76c9,
    hemiGroundHex: 0x1b0918,
    rimLightHex: 0x818cf8,
    rimIntensity: 2.0,
    bounceLightHex: 0x573a8a,
    bounceIntensity: 0.92,
    midArchHex: 0x0d1022,
    midArchTrimHex: 0x60a5fa,
    matteTintHex: 0xdde0f5,
    shaftHex: 0x67d8f7,
    mistHex: 0x1c2552,
    orbitalHex: 0x818cf8,
    dustHex: 0xc4b5fd,
    rainHex: 0xa5c8ff,
    rainOpacity: 0.34,
    platformBodyHex: 0x252b44,
    platformDeckHex: 0x101528,
    platformTrimHex: 0x60a5fa,
    primaryMaterial: 'metal',
    accentCss: '#818cf8',
    cardGradient: 'linear-gradient(135deg, #080a1a 0%, #1c1e3d 55%, #120816 100%)',
    lampHaloHex: 0xa5b4fc,
  },
  5: {
    levelId: 5,
    biomeLabel: 'Core Citadel',
    backdropUrl: l5NexusUrl,
    backdropCropY: 1,
    cardScale: 1,
    bgColor: 0x040915,
    fogDensity: 0.0094,
    keyLightHex: 0xdbedff,
    keyLightIntensity: 2.55,
    keyOffsetX: -18,
    keyOffsetY: 24,
    keyOffsetZ: 11,
    hemiSkyHex: 0x4f80ba,
    hemiGroundHex: 0x210811,
    rimLightHex: 0xf43f5e,
    rimIntensity: 1.85,
    bounceLightHex: 0x8f1d38,
    bounceIntensity: 0.96,
    midArchHex: 0x0b1220,
    midArchTrimHex: 0x38bdf8,
    matteTintHex: 0xdce6f2,
    shaftHex: 0x38bdf8,
    mistHex: 0x132c48,
    orbitalHex: 0xf43f5e,
    dustHex: 0xbae6fd,
    rainHex: 0x8cd5fa,
    rainOpacity: 0.4,
    platformBodyHex: 0x222c3c,
    platformDeckHex: 0x0d1522,
    platformTrimHex: 0x38bdf8,
    primaryMaterial: 'metal',
    accentCss: '#f43f5e',
    cardGradient: 'linear-gradient(135deg, #050a14 0%, #132238 55%, #1b0a12 100%)',
    lampHaloHex: 0x7dd3fc,
  },
};

export function getLevelVisualTheme(levelId: number): LevelVisualTheme {
  return LEVEL_VISUAL_THEMES[levelId] ?? LEVEL_VISUAL_THEMES[1];
}
