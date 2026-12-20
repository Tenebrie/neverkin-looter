import { degrees, monsterSkill } from '../defineSkill.ts';

export const claw = monsterSkill({
  look: {
    palette: { hot: 0xffd8b8, main: 0xff3418, deep: 0x780a04 },
    windup: 'area',
    cast: 'claw',
  },

  windup: 0.5,
  recovery: 0.7,
  moveFactor: 0,
  area: { range: 1.7, arc: degrees(70) },
  values: { damage: 8 },
  execute(ctx) {
    for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage);
  },
});
