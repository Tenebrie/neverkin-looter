import type { BuffDef, MomentContext } from '../sim/api.ts';

// Running out of air. It belongs to no type of damage, so nothing resists it and nothing makes it stronger: it is only as strong as
// what takes the air away. Weak against one enemy, but it takes as much from each of a crowd.

const AIR = { hot: 0xf2ffff, main: 0x66cfd0, deep: 0x0c4450 };
const LUNGS =
    'M11 1.5 L13 1.5 L13 9.5 L11 9.5 Z M9.5 7 C5.6 8 2 14 2 19.5 C2 22.3 4 22.4 6.2 21.2 C8.6 19.9 10 19.4 10 16.8 L10 8 C10 7.2 9.9 6.9 9.5 7 Z M14.5 7 C18.4 8 22 14 22 19.5 C22 22.3 20 22.4 17.8 21.2 C15.4 19.9 14 19.4 14 16.8 L14 8 C14 7.2 14.1 6.9 14.5 7 Z';

/** Seconds until someone who can't breathe is out of air, and how much slower that is for those with a title, such as bosses. */
const HOLDS_BREATH = { seconds: 4, titled: 0.5 };
/** Seconds until they begin to get their breath back once they are away, and until they have all of it. */
const BREATHES = { after: 0.6, seconds: 4 };
/** Seconds that they go on suffocating once they are away. */
const GASPS = 1.5;
/** A mark is at its strongest from here on, so that there is still more to come when they are out of air. */
const MARK_FULL = 140;

const suffocation: BuffDef = {
    name: 'Suffocation Buildup',
    icon: LUNGS,
    description: `Fills while they get no air, in ${HOLDS_BREATH.seconds} s, or half as fast for rares and bosses. When full, they are [[Suffocating]]. It drains once they can breathe again.`,
    theme: AIR,
    vfx: { meter: true, mark: 'lostAir', full: MARK_FULL },
    tile: 'meter',
    seconds: BREATHES.after,
    drains: 100 / BREATHES.seconds,
    maxStacks: 100,
};

const suffocating: BuffDef = {
    condition: true,
    name: 'Suffocating',
    icon: LUNGS,
    description: `Out of air. Loses 1 health every second for each stack, until ${GASPS} s after they can breathe again. Only the strongest counts.`,
    theme: AIR,
    vfx: { mark: 'lostAir' },
    seconds: GASPS,
    // Each is a point of health a second.
    wear: 1,
    maxStacks: 1000,
    strongestStays: true,
    breaksOutOf: 'suffocation',
};

export const suffocationBuffs = { suffocation, suffocating };

/** Takes the air from every enemy this close for so many seconds. Those who have none left lose this much health every second. */
export function takeAir(
    ctx: MomentContext,
    radius: number,
    seconds: number,
    healthPerSecond: number,
): void {
    for (const enemy of ctx.opponentsNear(ctx.self.position, radius)) {
        if (ctx.stacksOf(enemy, 'suffocating') === 0) {
            const pace = ctx.isTitled(enemy) ? HOLDS_BREATH.titled : 1;
            const isOut = ctx.fill(
                enemy,
                'suffocation',
                (100 * seconds * pace) / HOLDS_BREATH.seconds,
            );
            if (!isOut) continue;
        }
        ctx.give(enemy, 'suffocating', healthPerSecond);
    }
}
