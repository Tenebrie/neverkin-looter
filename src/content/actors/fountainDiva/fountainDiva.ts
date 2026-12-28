import type { LootRankName } from '../../dropTable.ts';
import { defineActor } from '../../defineActor.ts';
import { CHORUS_BELOW, ENCORE_BELOW, getPart } from './divaParts.ts';
import { performShow } from './divaDance.ts';
import type { DivaMemory } from './divaStage.ts';
import { listBroken, VOICES } from './divaStage.ts';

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
    // She has to fit in front of the fountain, or she would stand beside her grates.
    radius: 0.95,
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
    react: {
        update(ctx) {
            const { self, everyone, memory, healthLeft } = ctx;
            memory.home ??= { ...self.position };
            if (self.asleep) return;
            const has = (buff: string) => buff in self.buffs;
            if (!has('divaAwake')) {
                ctx.give(self, 'divaAwake');
                ctx.give(self, 'divaOverture');
            }
            // A phrase is played to its end.
            if (self.action) return;
            if (healthLeft < CHORUS_BELOW && !has('divaChorus')) ctx.give(self, 'divaChorus');
            if (
                has('divaSpeakersUp') &&
                !has('divaAlone') &&
                listBroken(self, everyone).length === VOICES.length
            )
                ctx.give(self, 'divaAlone');
            if (healthLeft < ENCORE_BELOW && !has('divaEncore')) ctx.give(self, 'divaEncore');
        },
    },
    sings(self, everyone) {
        if (!('divaAwake' in self.buffs)) return undefined;
        const part = getPart({ stacksOf: (buff) => self.buffs[buff]?.stacks ?? 0 });
        const areUp = part === 'chorus' && 'divaSpeakersUp' in self.buffs;
        return { song: 'lastSale', part, without: areUp ? listBroken(self, everyone) : [] };
    },
});
