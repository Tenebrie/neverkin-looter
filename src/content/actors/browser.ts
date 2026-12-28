import { chase } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/** Below this share of its health it lets go of everything. */
const FED_UP = 0.5;

/**
 * A display figure that went shopping, and never left. It comes in small groups, and leans on whoever is in
 * its way. What is left of a hurt one is faster, but has nothing to hit with any more.
 */
export const browser = defineActor({
    name: 'Browser',
    model: { name: 'browser', color: 0xe0d4c2, height: 1.95 },
    team: 'monsters',
    unitSize: [1, 3],
    radius: 0.45,
    moveSpeed: 4.3,
    // It has to get its whole stand going first.
    acceleration: 22,
    braking: 30,
    maxHealth: 90,
    skills: ['everythingMustGo', 'bagSwing'],
    spreads: true,
    // It takes people for customers like itself until they are close, so those who look can tell it from the others.
    wakeDistance: 7,
    think: chase,
    react: {
        update(ctx) {
            const { healthLeft, self } = ctx;
            const { buffs } = self;
            if (healthLeft <= FED_UP && !('emptyHanded' in buffs) && !('fedUp' in buffs))
                ctx.give(self, 'fedUp');
        },
    },
});
