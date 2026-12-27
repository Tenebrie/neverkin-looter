import type { LootRankName } from '../dropTable.ts';
import { defineActor } from '../defineActor.ts';
import { CHORUS_BELOW, ENCORE_BELOW } from '../diva/parts.ts';
import { performShow } from '../diva/dance.ts';
import type { DivaMemory } from '../diva/stage.ts';

/**
 * The voice of the mall, which the Bloom gave a body. She sings to whoever comes, and all that she does lands on the beat,
 * see `docs/lastSale.md`.
 */
export const fountainDiva = defineActor<DivaMemory>({
    title: 'The Fountain Diva',
    loot: 'boss' satisfies LootRankName,
    model: {
        name: 'fountainDiva',
        color: 0xff5cae,
        height: 4.3,
        light: { color: 0xff7dc0, intensity: 16, range: 14 },
    },
    team: 'monsters',
    unitSize: 1,
    radius: 1.3,
    moveSpeed: 2.6,
    turnSpeed: 3,
    acceleration: 12,
    maxHealth: 2200,
    skills: ['fountainShow', 'callAndAnswer', 'lastDance'],
    wakeDistance: 13,
    spreads: true,
    heavy: true,
    stats: { fortitude: 1.5 },
    // Anywhere else, the fields would be in the wrong places.
    pushedBy: 0,
    stamina: { amount: 45, regainedPerSecond: 0.5, broken: 'broken' },
    memory: {},
    think: performShow,
    update({ self, memory, healthLeft, give }) {
        memory.home ??= { ...self.position };
        const { buffs } = self;
        if (healthLeft < CHORUS_BELOW && !('divaChorus' in buffs)) give('divaChorus');
        if (healthLeft < ENCORE_BELOW && !('divaEncore' in buffs)) give('divaEncore');
    },
});
