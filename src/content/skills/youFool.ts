import type { BuffDef } from '../../sim/api.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { CARD_THEME } from '../tarotCards.ts';

const SECONDS = 3;
const CHARGES = 3;

/** Someone hurt her not long ago. It counts as given by whoever did, so that she knows who to blame. */
export const provoked: BuffDef = { seconds: SECONDS };

/** For those who stand their ground. Nothing stops her from calling the same one a fool three times. */
export const youFool = definePlayerSkill({
    name: 'You Fool!',
    description: ({ damage }) =>
        `Within ${SECONDS} s of being hurt, flick a card at whoever did it for ${damage} damage. If they are gone, the closest enemy has to do.\nHolds ${CHARGES} charges.\n[[Interrupting]].`,
    icon:
        'M6.5 18 C6.5 14 5.5 11.5 3 12.5 C2.5 6 7 4 9.5 9 C10 6.5 11 5 12 4.5 C13 5 14 6.5 14.5 9 C17 4 21.5 6 21 12.5 C18.5 11.5 17.5 14 17.5 18 Z ' +
        'M2.8 13.6 A1.9 1.9 0 1 0 2.81 13.6 Z M21.2 13.6 A1.9 1.9 0 1 0 21.21 13.6 Z M12 0.4 A1.7 1.7 0 1 0 12.01 0.4 Z M6.5 19.5 L17.5 19.5 L17.5 22.5 L6.5 22.5 Z',
    theme: CARD_THEME,
    vfx: { pose: 'command', flight: 'card', explosion: 'snip' },
    category: 'utility',

    // Whoever stands there to be hit wears what grows with this.
    scales: { damage: 'attack' },
    adds: { damage: { spell: 0.3 } },
    windup: 0,
    recovery: 0.16,
    cooldown: { seconds: 5, charges: CHARGES },
    moveFactor: 1,
    interrupts: true,
    area: { range: 12, arc: toRadians(360) },
    hitsAllAround: true,
    values: { damage: 0.9, flight: 0.1 },
    outlivesUser: true,
    canUse: (self) => self.stacksOf('provoked') > 0,
    shines: (self) => self.stacksOf('provoked') > 0,
    async execute(ctx) {
        const { damage, flight } = ctx.values;
        const { position, buffs } = ctx.user;
        const around = ctx.opponents(position, ctx.range, {
            hits: { by: 'projectile', damage, pierces: false },
        });
        const target = around.find(({ id }) => id === buffs['provoked']?.source) ?? around[0];
        if (!target) return;
        await ctx.telegraph(target, 0.5, flight, { from: { ...position } });
        if (target.health <= 0) return;
        void ctx.damage(target, damage, { direct: true });
        ctx.show(target.position, 0.7);
    },
});
