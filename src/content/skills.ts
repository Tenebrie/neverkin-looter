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
      let distance = Math.min(maxThrow, Math.hypot(aim.x - start.x, aim.y - start.y));
      for (let landing = 1; landing <= 3; landing++) {
        const spot = {
          x: start.x + Math.cos(facing) * distance,
          y: start.y + Math.sin(facing) * distance,
        };
        const radius = 0.75 + landing * 0.75;
        await context.telegraph(spot, radius, 0.5);
        context.explode(spot, radius, landing * 8);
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
} satisfies Record<string, SkillDef>;
