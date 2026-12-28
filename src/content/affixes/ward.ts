import type { AffixState, BuffDef } from '../../sim/api.ts';
import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';
import { PRESENCE } from '../gameWords.ts';

// Ward: answers through the barrier, by giving it away and by hitting back. They do nothing without a
// barrier from somewhere else, which bases give. Only supporting items have them.

const ward = {
    kind: 'prefix',
    family: 'ward',
    rollsOn: {
        weapon: ['supporting'],
        torso: ['supporting'],
        back: ['supporting'],
        waist: ['supporting'],
        legs: ['supporting'],
    },
} as const satisfies AffixFamily;

/** Seconds before it can happen again. By then most of what was given has faded, and one's own is back. */
const SHARING_EVERY = 5;
/** Less than this is as good as none, both for whoever gets some and for whoever gives it. */
const HARDLY_ANY = 1;

/** Only to show who has just got some. What they got is their barrier. */
export const sharedBarrier: BuffDef = {
    name: 'Shared Barrier',
    description: 'Another player has shared their [[Barrier]] with you',
    icon: 'M12 2 L20 5 V11 C20 16 16.5 20 12 22 C7.5 20 4 16 4 11 V5 Z M8 11 H16 V13 H8 Z M11 8 H13 V16 H11 Z',
    theme: { hot: 0xeafcff, main: 0x7fd8ff, deep: 0x1a4a7a },
    seconds: 1.5,
    vfx: { mark: 'bubble' },
};

/** Co-op: protects, and never multiplies damage. Goes to whoever needs it most. */
export const sharing = defineAffix<AffixState & { at: number | null }>({
    ...ward,
    name: 'Sharing',
    tiers: [{ level: 1, min: 6, max: 10 }],
    grows: true,
    describe: (value) =>
        `Share up to ${value} of your barrier with another player in your [[presence]] while they have none`,
    details: `Once every ${SHARING_EVERY} s`,
    state: { at: null },
    react: {
        update(ctx) {
            const { self, state } = ctx;
            const { at } = state;
            if (at !== null && ctx.now - at < SHARING_EVERY && ctx.now >= at) return;
            if (ctx.barrierOf(self) < HARDLY_ANY) return;
            const [friend] = ctx
                .friendsNear(self.position, PRESENCE)
                .filter((one) => one !== self && ctx.barrierOf(one) < HARDLY_ANY)
                .sort((one, other) => one.health - other.health || one.id - other.id);
            if (!friend) return;
            state.at = ctx.now;
            ctx.shareBarrier(friend, ctx.value);
            ctx.give(friend, 'sharedBarrier');
        },
    },
});

/** Values are in percent. It is no hit, so nobody retorts what was retorted. */
export const retorting = defineAffix({
    ...ward,
    name: 'Retorting',
    tiers: [
        { level: 1, min: 20, max: 25 },
        { level: 6, min: 26, max: 30 },
    ],
    describe: (value) =>
        `Deal ${value}% of the damage that your barrier takes as force to whoever hit you`,
    react: {
        shielded(ctx, { by, amount }) {
            if (by) ctx.damage(by, (amount * ctx.value) / 100, { force: 1 });
        },
    },
});
