import type { AffixState, BuffDef } from '../../sim/api.ts';
import { defineAffix } from '../defineAffix.ts';
import { PRESENCE } from '../gameWords.ts';

/** Seconds before it can happen again, so that someone hovering around low health isn't given it all the time. */
const EVERY = 2;

/** Only to show who has just been thrown one. What they got is their barrier. */
export const lifeline: BuffDef = {
    name: 'Lifeline',
    description: 'Another player has granted you [[Barrier]]',
    icon: 'M12 2 C7 2 4 6 4 10 C4 15 8 19 12 22 C16 19 20 15 20 10 C20 6 17 2 12 2 Z M7 11 H10 L11.5 7.5 L13 14 L14.5 11 H17 V12.5 H15.4 L13.2 16.6 L11.4 10.6 L10.8 12.5 H7 Z',
    theme: { hot: 0xeafcff, main: 0x7fd8ff, deep: 0x1a4a7a },
    seconds: 3,
    vfx: { mark: 'bubble' },
};

/**
 * When it last threw a barrier, the friends who were low when it last looked, if it has, and those of them
 * who fell low in its presence while it wasn't ready.
 */
type Thrown = AffixState & { at: number | null; low: number[] | null; waiting?: number[] };

/**
 * Co-op: protects, and never multiplies damage. It throws once for each time that a friend falls low, as
 * soon as it is ready, if they are still low then.
 */
export const ofTheLifeline = defineAffix<Thrown>({
    name: 'of the Lifeline',
    kind: 'suffix',
    family: 'lifeline',
    rollsOn: {
        waist: ['supporting'],
        torso: ['supporting'],
        back: ['supporting'],
        head: ['supporting'],
    },
    tiers: [{ level: 1, min: 12, max: 20 }],
    grows: true,
    describe: (value) =>
        `Grant ${value} barrier to another player in your [[presence]] after they fall to [[low health]]`,
    details: `Once every ${EVERY} s`,
    state: { at: null, low: null },
    react: {
        update(ctx) {
            const { self, state } = ctx;
            const low = ctx
                .friendsNear(self.position, Infinity)
                .filter((other) => other !== self && ctx.isOnLowHealth(other))
                .map(({ id }) => id);
            // Those who were low when it first looked didn't fall while it watched.
            const before = state.low ?? low;
            const near = ctx.friendsNear(self.position, PRESENCE);
            const isNear = (id: number) => near.some((friend) => friend.id === id);
            const waited = state.waiting ?? [];
            const waiting = low.filter(
                (id) => waited.includes(id) || (!before.includes(id) && isNear(id)),
            );
            const wait = (ids: number[]) => {
                if (ids.length > 0) state.waiting = ids;
                else delete state.waiting;
            };
            state.low = low;
            wait(waiting);
            const { at } = state;
            if (at !== null && ctx.now - at < EVERY && ctx.now >= at) return;
            // One blow can bring several low at once.
            const friends = near.filter(({ id }) => waiting.includes(id));
            if (friends.length === 0) return;
            state.at = ctx.now;
            wait(waiting.filter((id) => !isNear(id)));
            for (const friend of friends) {
                ctx.grantBarrier(friend, ctx.value);
                ctx.give(friend, 'lifeline');
            }
        },
    },
});
