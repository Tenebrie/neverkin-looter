import { expect, it, vi } from 'vitest';
import type { EntityContext, EntityControls, Rift } from '../../sim/api.ts';
import { riftstone } from './riftstone.ts';

const open: Rift = {
    dungeon: { origin: { x: 0, y: 0 }, cell: 2, rows: ['#'], entrance: { x: 0, y: 0 } },
    props: [],
    openedAt: 0,
};

/** Uses the stone, and says which of its doings it asked for. */
function use(rift: Rift | null, choice?: number, difficulty?: string) {
    const [openRift, closeRift, keepRift] = [vi.fn(), vi.fn(), vi.fn()];
    const ctx: Partial<EntityContext> = { rift, choice, difficulty, openRift, closeRift, keepRift };
    riftstone.interact(ctx as EntityContext);
    return {
        opened: openRift.mock.calls,
        closed: closeRift.mock.calls.length,
        kept: keepRift.mock.calls.length,
    };
}
const offer = (open: number, level = 1) => {
    const offered = Math.min(open, level);
    const controls: EntityControls = riftstone.controls(null, { open, offered, level });
    if (controls.asks !== 'level') throw new Error('It asks for no level');
    return controls;
};
const getLevels = (open: number, level?: number) =>
    offer(open, level).tiers.flatMap(({ levels }) => levels);
const getRunning = (rift: Rift) => {
    const controls: EntityControls = riftstone.controls(rift, { open: 3, offered: 1, level: 1 });
    if (controls.asks !== 'once') throw new Error('It asks for a level');
    return controls;
};
const [beaten, closing] = [
    { ...open, completedAt: 5 },
    { ...open, completedAt: 5, closesAt: 9 },
];

it('offers all levels in tiers, and says which are open', () => {
    const levels = (open: number) =>
        offer(open).tiers.map((tier) =>
            tier.levels.filter(({ isOpen }) => isOpen).map(({ value }) => value),
        );
    expect(levels(1)).toEqual([[1], []]);
    expect(levels(9)).toEqual([
        [1, 2, 3, 4, 5, 6, 7],
        [8, 9],
    ]);
    const { tiers } = offer(3);
    expect(tiers.map(({ label }) => label)).toEqual(['Rifts 1–7', 'Rifts 8–10']);
    expect(tiers[0]?.levels[2]?.does).toBe('Open rift 3');
});

it('says which boss opens the first level of each tier that is closed', () => {
    const opensBy = (open: number) => offer(open).tiers.map((tier) => tier.opensBy);
    expect(opensBy(3)).toEqual([
        'Beat the boss of rift 1 to open rift 4',
        'Beat the boss of rift 5 to open rift 8',
    ]);
    expect(opensBy(8)).toEqual([undefined, 'Beat the boss of rift 6 to open rift 9']);
    expect(opensBy(10)).toEqual([undefined, undefined]);
});

it('says what each level is worth to someone, also the closed ones, and offers theirs', () => {
    expect(offer(10, 8).start).toBe(8);
    const worths = getLevels(5, 8).map(({ worth }) => worth);
    expect(worths.map((worth) => worth?.short)).toEqual([
        ...['none', '−80%', '−60%', '−40%', '−20%', '−10%', '−5%'],
        ...[undefined, '+5%', '+10%'],
    ]);
    expect(worths[0]?.text).toBe('No experience, as it is 7 levels below yours');
    expect(worths[6]?.text).toBe('5% less experience, as it is 1 level below yours');
    expect(worths[7]?.text).toBe('Experience as usual, as it is your level');
    expect(worths[9]?.text).toBe('10% more experience, as it is 2 levels above yours');
    expect(getLevels(10, 1)[9]?.worth).toMatchObject({ short: '+100%', is: 'more' });
    // Whoever is at the highest level gets none from any.
    expect(getLevels(10, 10).every(({ worth }) => worth === undefined)).toBe(true);
});

it('offers the difficulties, with what each does at every level', () => {
    const controls = offer(3);
    const values = controls.difficulties?.map(({ value }) => value) ?? [];
    expect(values).toEqual(['normal', 'hard']);
    for (const { levels } of controls.tiers)
        for (const { note } of levels) expect(Object.keys(note)).toEqual(values);
});

it('says how hard the open rift is, unless that is as usual', () => {
    const titleOf = (difficulty: string) => getRunning({ ...open, level: 4, difficulty }).title;
    expect(titleOf('hard')).toBe('Rift 4, Hard');
    expect(titleOf('normal')).toBe('Rift 4');
});

it('says which rift is open, and what one can do about it, as the prompt does', () => {
    expect(getRunning({ ...open, level: 4 }).title).toBe('Rift 4');
    const does = [open, beaten, closing].map((rift) => getRunning(rift).does);
    expect(does).toEqual(['Abandon the rift', 'Close the rift', 'Keep the rift open']);
    expect([open, beaten, closing].map((rift) => riftstone.prompt(rift))).toEqual(does);
    expect(use(open, getRunning(open).value)).toMatchObject({ closed: 1, kept: 0 });
    expect(use(closing, getRunning(closing).value)).toMatchObject({ closed: 0, kept: 1 });
});

it('opens a rift at the chosen level, or at the usual one', () => {
    expect(use(null, 2).opened).toEqual([[2, undefined]]);
    expect(use(null, 2, 'hard').opened).toEqual([[2, 'hard']]);
    expect(use(null).opened).toEqual([[]]);
});

it('never closes a rift that a friend opened while someone was choosing', () => {
    expect(use(open, 2).closed).toBe(0);
    expect(use(open).closed).toBe(1);
});

it('never opens a rift, or keeps one, for someone who wanted to close it as a friend did', () => {
    const { value } = getRunning(open);
    expect(use(null, value).opened).toEqual([]);
    expect(use(closing, value).kept).toBe(0);
    expect(use(null, getRunning(closing).value).opened).toEqual([]);
});
