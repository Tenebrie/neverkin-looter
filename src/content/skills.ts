import type { SkillDef } from '../sim/api.ts';

const degrees = (value: number) => (value * Math.PI) / 180;

export const skills = {
  strike: {
    windup: 0.08,
    recovery: 0.24,
    moveFactor: 0.7,
    area: { range: 2.2, arc: degrees(100) },
    release(context) {
      for (const target of context.targets()) context.damage(target, 12);
    },
  },
  claw: {
    windup: 0.5,
    recovery: 0.7,
    moveFactor: 0,
    area: { range: 1.7, arc: degrees(70) },
    release(context) {
      for (const target of context.targets()) context.damage(target, 8);
    },
  },
} satisfies Record<string, SkillDef>;
