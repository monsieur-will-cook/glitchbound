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
  hemiSkyHex: number;
  hemiGroundHex: number;
  rimLightHex: number;
  rimIntensity: number;
  shaftHex: number;
  mistHex: number;
  orbitalHex: number;
  dustHex: number;
  rainHex: number;
  rainOpacity: number;
  platformBodyHex: number;
  platformDeckHex: number;
  platformTrimHex: number;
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
    bgColor: 0x050c17,
    fogDensity: 0.0085,
    keyLightHex: 0xd9edff,
    keyLightIntensity: 2.35,
    hemiSkyHex: 0x5288c7,
    hemiGroundHex: 0x050a12,
    rimLightHex: 0x38bdf8,
    rimIntensity: 1.55,
    shaftHex: 0x38bdf8,
    mistHex: 0x1e4a73,
    orbitalHex: 0x38bdf8,
    dustHex: 0x93c5fd,
    rainHex: 0x93d8ff,
    rainOpacity: 0.36,
    platformBodyHex: 0x182534,
    platformDeckHex: 0x0d1724,
    platformTrimHex: 0x38bdf8,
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
    bgColor: 0x050b12,
    fogDensity: 0.009,
    keyLightHex: 0xe6f0fa,
    keyLightIntensity: 2.2,
    hemiSkyHex: 0x4c7e96,
    hemiGroundHex: 0x0c0a08,
    rimLightHex: 0xf59e0b,
    rimIntensity: 1.45,
    shaftHex: 0x67c8e0,
    mistHex: 0x26444e,
    orbitalHex: 0xf59e0b,
    dustHex: 0xfcd34d,
    rainHex: 0xa5e4f2,
    rainOpacity: 0.28,
    platformBodyHex: 0x1a222b,
    platformDeckHex: 0x0f151b,
    platformTrimHex: 0xf59e0b,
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
    bgColor: 0x030c12,
    fogDensity: 0.0088,
    keyLightHex: 0xd0f5f0,
    keyLightIntensity: 2.25,
    hemiSkyHex: 0x3b8c8e,
    hemiGroundHex: 0x040b0d,
    rimLightHex: 0x2dd4bf,
    rimIntensity: 1.65,
    shaftHex: 0x2dd4bf,
    mistHex: 0x124b4f,
    orbitalHex: 0x2dd4bf,
    dustHex: 0x99f6e4,
    rainHex: 0x7ee8dc,
    rainOpacity: 0.3,
    platformBodyHex: 0x14242b,
    platformDeckHex: 0x09161b,
    platformTrimHex: 0x2dd4bf,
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
    bgColor: 0x060814,
    fogDensity: 0.009,
    keyLightHex: 0xdce4ff,
    keyLightIntensity: 2.25,
    hemiSkyHex: 0x4f6ab8,
    hemiGroundHex: 0x10050d,
    rimLightHex: 0x818cf8,
    rimIntensity: 1.75,
    shaftHex: 0x67d8f7,
    mistHex: 0x1f2854,
    orbitalHex: 0x818cf8,
    dustHex: 0xc4b5fd,
    rainHex: 0xa5c8ff,
    rainOpacity: 0.34,
    platformBodyHex: 0x181c30,
    platformDeckHex: 0x0c1020,
    platformTrimHex: 0x60a5fa,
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
    bgColor: 0x030712,
    fogDensity: 0.0086,
    keyLightHex: 0xd8ecff,
    keyLightIntensity: 2.35,
    hemiSkyHex: 0x4573a8,
    hemiGroundHex: 0x110409,
    rimLightHex: 0xf43f5e,
    rimIntensity: 1.4,
    shaftHex: 0x38bdf8,
    mistHex: 0x152f4d,
    orbitalHex: 0xf43f5e,
    dustHex: 0xbae6fd,
    rainHex: 0x8cd5fa,
    rainOpacity: 0.4,
    platformBodyHex: 0x141d2b,
    platformDeckHex: 0x09101a,
    platformTrimHex: 0x38bdf8,
    accentCss: '#f43f5e',
    cardGradient: 'linear-gradient(135deg, #050a14 0%, #132238 55%, #1b0a12 100%)',
    lampHaloHex: 0x7dd3fc,
  },
};

export function getLevelVisualTheme(levelId: number): LevelVisualTheme {
  return LEVEL_VISUAL_THEMES[levelId] ?? LEVEL_VISUAL_THEMES[1];
}
