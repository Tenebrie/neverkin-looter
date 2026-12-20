import type { Actor, SkillContext, SkillDef } from '../sim/api.ts';

const degrees = (value: number) => (value * Math.PI) / 180;

async function leech(context: SkillContext, target: Actor) {
  const hit = await context.damage(target, 8);
  if (!hit.landed) return;
  context.heal(context.user, hit.amount / 2);
  await context.telegraph(target, 2, 1);
  context.explode(target.position, 2, 14);
}

export const skills = {
  strike: {
    windup: 0.08,
    recovery: 0.24,
    moveFactor: 0.7,
    area: { range: 2.2, arc: degrees(100) },
    execute(context) {
      for (const target of context.targets()) context.damage(target, 12);
    },
  },
  /** Lands where you aim, then bounces onward, with a larger explosion at every landing. */
  jumpingGrenade: {
    windup: 0.15,
    recovery: 0.45,
    moveFactor: 0.5,
    area: { range: 1, arc: degrees(60) },
    async execute(context) {
      const maxThrow = 10;
      const bounce = 3;
      const { aim } = context;
      const { facing } = context.user;
      const start = { ...context.user.position };
      let from = start;
      let distance = Math.min(maxThrow, Math.hypot(aim.x - start.x, aim.y - start.y));
      for (let landing = 1; landing <= 3; landing++) {
        const spot = {
          x: start.x + Math.cos(facing) * distance,
          y: start.y + Math.sin(facing) * distance,
        };
        const radius = 0.75 + landing * 0.75;
        await context.telegraph(spot, radius, 0.5, { from });
        context.explode(spot, radius, landing * 8);
        from = spot;
        distance += bounce;
      }
    },
  },
  /** Drains everything around, then blows up whatever it drained. */
  leechBomb: {
    windup: 0.4,
    recovery: 0.4,
    moveFactor: 0.5,
    area: { range: 3, arc: degrees(360) },
    async execute(context) {
      await Promise.all(context.targets().map((target) => leech(context, target)));
    },
  },
  claw: {
    windup: 0.5,
    recovery: 0.7,
    moveFactor: 0,
    area: { range: 1.7, arc: degrees(70) },
    execute(context) {
      for (const target of context.targets()) context.damage(target, 8);
    },
  },
  /** Hits everything around, after a long warning. */
  slam: {
    windup: 0.9,
    recovery: 0.8,
    moveFactor: 0,
    area: { range: 3.6, arc: degrees(360) },
    execute(context) {
      for (const target of context.targets()) context.damage(target, 22);
    },
  },
  /** Blasts the ground under everyone, three times in a row. Keep moving. */
  eruption: {
    windup: 0.6,
    recovery: 2.4,
    moveFactor: 0.6,
    area: { range: 14, arc: degrees(360) },
    async execute(context) {
      for (let wave = 0; wave < 3; wave++) {
        const spots = context.targets().map(({ position }) => ({ ...position }));
        if (spots.length === 0) return;
        await Promise.all(spots.map((spot) => context.telegraph(spot, 2, 0.8)));
        for (const spot of spots) context.explode(spot, 2, 12);
      }
    },
  },
  /** Takes a player back to town. */
  recall: {
    windup: 1.8,
    recovery: 0.3,
    moveFactor: 1,
    area: { range: 1.4, arc: degrees(360) },
    interruptible: true,
    execute: (context) => context.goHome(),
  },
} satisfies Record<string, SkillDef>;
