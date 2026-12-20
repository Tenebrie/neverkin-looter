import { defineActor } from '../defineActor.ts';

/** Seconds without a hit until a fight counts as over. */
const FIGHT_TIMEOUT = 3;

/** Takes any beating, and shows the damage per second over the whole fight. */
export const targetDummy = defineActor({
    look: { model: 'dummy', color: 0xd9b36a, height: 2.3 },
    team: 'monsters',
    radius: 0.5,
    fixed: true,
    invulnerable: true,
    moveSpeed: 0,
    acceleration: 0,
    maxHealth: 1,
    skills: [],

    memory: { damage: 0, firstHitAt: 0, lastHitAt: 0 },
    onHurt({ memory, now, setLabel }, { amount }) {
        if (memory.damage === 0) memory.firstHitAt = now;
        memory.damage += amount;
        memory.lastHitAt = now;
        // The first hit alone takes no time, so count at least a second.
        const seconds = Math.max(1, now - memory.firstHitAt);
        setLabel(`${Math.round(memory.damage / seconds)} dps`);
    },
    update({ memory, now, setLabel }) {
        if (memory.damage === 0 || now - memory.lastHitAt < FIGHT_TIMEOUT) return;
        memory.damage = 0;
        setLabel(undefined);
    },
});
