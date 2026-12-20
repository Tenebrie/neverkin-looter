import type { Look, ObjectLook, SkillLook } from '../client/render/renderer.ts';
import type { actors } from './actors.ts';
import type { objects } from './objects.ts';
import type { skills } from './skills.ts';

/** How things look. Separate from the gameplay content, so a server never needs to load it. */
export const looks: Record<keyof typeof actors, Look> = {
  player: {
    color: 0x4fd8ff,
    height: 1.8,
    light: { color: 0x9fdcff, intensity: 12, range: 9 },
  },
  grunt: { color: 0xff5a4f, height: 1.3 },
  unhugged: {
    color: 0xd8306a,
    height: 3.2,
    arms: true,
    light: { color: 0xff3d78, intensity: 40, range: 12 },
  },
};

export const skillLooks: Record<keyof typeof skills, SkillLook> = {
  strike: {
    palette: { hot: 0xe4fbff, main: 0x2fb4ff, deep: 0x1436b8 },
    cast: 'slash',
  },
  jumpingGrenade: {
    palette: { hot: 0xffe9a0, main: 0xff7a14, deep: 0x8a1604 },
    warning: 0xffdf8a,
    cast: 'throw',
    flight: 'orb',
    explosion: 'fire',
  },
  leechBomb: {
    palette: { hot: 0xff9af0, main: 0xb41cff, deep: 0x4208a0 },
    windup: 'area',
    charge: 'charge',
    cast: 'nova',
    link: 'leech',
    explosion: 'void',
  },
  claw: {
    palette: { hot: 0xffd8b8, main: 0xff3418, deep: 0x780a04 },
    windup: 'area',
    cast: 'claw',
  },
  slam: {
    palette: { hot: 0xffd0dc, main: 0xff3468, deep: 0x7a0a2c },
    windup: 'area',
    cast: 'slam',
  },
  eruption: {
    palette: { hot: 0xffe0c0, main: 0xff4a2a, deep: 0x7a1408 },
    explosion: 'fire',
  },
  recall: {
    palette: { hot: 0xe8fbff, main: 0x58b4ff, deep: 0x2038c0 },
    windup: 'area',
    charge: 'charge',
  },
};

const violet = { hot: 0xf2dcff, main: 0x9a4dff, deep: 0x3a0f9c };
const pink = { hot: 0xffe6f0, main: 0xff5c9a, deep: 0xa01850 };

export const objectLooks: Record<keyof typeof objects, ObjectLook> = {
  riftstone: {
    model: 'riftstone',
    color: violet.main,
    light: { color: violet.main, intensity: 45, range: 11 },
    use: { style: 'nova', palette: violet, radius: 3 },
  },
  portal: {
    model: 'portal',
    color: violet.main,
    light: { color: violet.main, intensity: 50, range: 11 },
  },
  exitPortal: {
    model: 'portal',
    color: 0x3fa8ff,
    light: { color: 0x3fa8ff, intensity: 50, range: 11 },
  },
  hugStatue: {
    model: 'statue',
    color: pink.main,
    light: { color: pink.main, intensity: 16, range: 8 },
    use: { style: 'hearts', palette: pink, radius: 1.4 },
  },
  bonfire: {
    model: 'bonfire',
    color: 0xff8a30,
    light: { color: 0xff8a40, intensity: 80, range: 15 },
  },
  log: { model: 'log', color: 0x6b4a34 },
  tent: { model: 'tent', color: 0x3f7f86 },
  stall: { model: 'stall', color: 0xc4553f },
  crate: { model: 'crate', color: 0x8a6440 },
  lantern: {
    model: 'lantern',
    color: 0xffc36a,
    light: { color: 0xffb860, intensity: 20, range: 8 },
  },
  tree: { model: 'tree', color: 0x2f7d5c },
  mushrooms: {
    model: 'mushrooms',
    color: 0x46e0c0,
    light: { color: 0x46e0c0, intensity: 8, range: 6 },
  },
  pillar: { model: 'pillar', color: 0x6a6088 },
  crystal: {
    model: 'crystal',
    color: 0x8f5cff,
    light: { color: 0x8f5cff, intensity: 26, range: 9 },
  },
  wayTorch: {
    model: 'torch',
    color: 0xffc930,
    light: { color: 0xffc930, intensity: 55, range: 13 },
  },
  sideTorch: {
    model: 'torch',
    color: 0x2f86ff,
    light: { color: 0x2f86ff, intensity: 70, range: 13 },
  },
  rubble: { model: 'rubble', color: 0x585070 },
};
