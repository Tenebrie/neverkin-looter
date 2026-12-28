import type { ActorContext } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/** Seconds without a hit until a fight counts as over. */
const FIGHT_TIMEOUT = 3;
/** How close someone has to be for it to look at them, and how fast it turns, in radians per second. */
const ATTENTION = { distance: 7, speed: 4 };

const noFight = { damage: 0, firstHitAt: 0, lastHitAt: 0 };

function showDps({ memory, now, setLabel }: ActorContext<typeof noFight>): void {
    // The first hit alone takes no time, so count at least a second.
    const seconds = Math.max(1, now - memory.firstHitAt);
    setLabel(`${Math.round(memory.damage / seconds)} dps`);
}

/**
 * Takes any beating, and shows the damage per second over the whole fight. Time also passes between
 * hits, so it falls once they stop.
 */
export const targetDummy = defineActor({
    name: 'Target Dummy',
    model: { name: 'dummy', color: 0xd9b36a, height: 2.3 },
    team: 'monsters',
    radius: 0.5,
    fixed: true,
    invulnerable: true,
    moveSpeed: 0,
    acceleration: 0,
    // It never loses any, but how fast it is dazed, frozen or poisoned goes by it. Twice a brute's.
    maxHealth: 200,
    skills: [],

    memory: noFight,
    react: {
        damaged(ctx, { amount }) {
            const { memory, now } = ctx;
            if (memory.damage === 0) memory.firstHitAt = now;
            memory.damage += amount;
            memory.lastHitAt = now;
            showDps(ctx);
        },
        update(ctx) {
            const { memory, now, setLabel, watchEnemy } = ctx;
            watchEnemy(ATTENTION.distance, ATTENTION.speed);
            if (memory.damage === 0) return;
            if (now - memory.lastHitAt < FIGHT_TIMEOUT) {
                showDps(ctx);
                return;
            }
            memory.damage = 0;
            setLabel(undefined);
        },
    },
});
