import type { EntityDef, Rift } from '../../sim/api.ts';
import { getSpecialDifficulty } from '../../sim/api.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';
import { collectionTable } from '../collectionTable.ts';
import { difficulties } from '../difficulties.ts';
import { TOWN_SCALE } from '../townScale.ts';
import { describeRiftPower } from '../riftPower.ts';

/** What can be picked about a rift that is open, next to the levels to open one at. Higher than any level. */
const [CLOSE, KEEP] = [1001, 1002];

/** What one can do about a rift now, and how it is doing. */
function describeRunning({ closesAt, completedAt }: Rift) {
    if (closesAt !== undefined)
        return { note: 'It’s about to close', does: 'Keep the rift open', value: KEEP };
    return completedAt !== undefined
        ? { note: 'Its boss is beaten', does: 'Close the rift', value: CLOSE }
        : { note: 'Its boss still lives', does: 'Abandon the rift', value: CLOSE };
}

/** Such as "Rift 4", or "Rift 4, Hard". */
const getTitle = (rift: Rift): string =>
    [`Rift ${rift.level ?? 1}`, getSpecialDifficulty({ difficulties }, rift)]
        .filter(Boolean)
        .join(', ');

/** What to know about a level, for each difficulty. */
const describeLevel = (level: number) =>
    Object.fromEntries(
        Object.keys(difficulties).map((name) => [name, describeRiftPower(level, name)]),
    );

/** The conduit: a rig around a hole in the deck, down to the Bloom. Opens and closes rifts. */
export const riftstone = {
    model: {
        name: 'file',
        file: 'slackwater/conduit',
        // As the town around it.
        scale: TOWN_SCALE,
        color: BLOOM_THEME.main,
        // Paler than the column, so that yellow steel stays yellow in it.
        light: { color: 0xa8ffc0, intensity: 60, range: 12 },
    },
    vfx: { use: { style: 'nova', theme: BLOOM_THEME, radius: 3 } },
    hum: 'machine',
    solid: 1.5,
    isTall: true,
    reach: 3.2 * TOWN_SCALE,
    mindedBy: 'technician',
    prompt: (rift) => (rift ? describeRunning(rift).does : 'Open a rift'),
    controls: (rift, openRiftLevel) =>
        rift
            ? { asks: 'once', title: getTitle(rift), ...describeRunning(rift) }
            : {
                  asks: 'level',
                  difficulties: Object.entries(difficulties).map(([value, { name, text }]) => ({
                      ...{ value, label: name, note: text },
                  })),
                  tiers: collectionTable.tiers.map(({ from, to }) => ({
                      label: `Rifts ${from}–${to}`,
                      collects: { from, to },
                      levels: Array.from({ length: to - from + 1 }, (_, index) => ({
                          value: from + index,
                          does: `Open rift ${from + index}`,
                          note: describeLevel(from + index),
                          isOpen: from + index <= openRiftLevel,
                      })),
                      opensBy: `Beat the boss of rift ${from - 1} to open these`,
                  })),
              },
    interact(ctx) {
        // Whoever was asked gets what they picked or nothing, whatever a friend did to the rift meanwhile.
        if (ctx.choice === CLOSE) ctx.closeRift();
        else if (ctx.choice === KEEP) ctx.keepRift();
        else if (ctx.choice !== undefined) ctx.openRift(ctx.choice, ctx.difficulty);
        else if (!ctx.rift) ctx.openRift();
        else if (ctx.rift.closesAt === undefined) ctx.closeRift();
        else ctx.keepRift();
    },
} satisfies EntityDef;
