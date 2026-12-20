import type { Look, SkillLook } from '../client/render/renderer.ts';
import type { actors } from './actors.ts';
import type { skills } from './skills.ts';

/** How things look. Separate from the gameplay content, so a server never needs to load it. */
export const looks: Record<keyof typeof actors, Look> = {
  player: {
    color: 0x4fd8ff,
    height: 1.8,
    light: { color: 0x9fdcff, intensity: 30, range: 12 },
  },
  grunt: { color: 0xff5a4f, height: 1.3 },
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
};
