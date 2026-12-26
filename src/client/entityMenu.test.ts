import { expect, it } from 'vitest';
import { getEntityMenu } from './entityMenu.ts';

const getProgress = ({ from }: { from: number }) => ({ have: from, all: 10 });
const now = { rift: null, openRiftLevel: 3, getProgress };

it('lets everyone who talks also say goodbye', () => {
    const interact = {
        ...{ name: 'Ada', greeting: 'Hello' },
        smallTalk: [
            { label: 'Cards?', opens: 'cards' },
            { label: 'Any news?', answers: 'None' },
        ],
        offers: [{ label: 'My things', opens: 'locker' }],
    } as const;
    expect(getEntityMenu({ interact }, now)).toEqual({
        speaker: { name: 'Ada', says: 'Hello' },
        smallTalk: [
            { label: 'Cards?', act: { type: 'open', screen: 'cards' } },
            { label: 'Any news?', act: { type: 'answer', text: 'None' } },
        ],
        entries: [
            { label: 'My things', act: { type: 'open', screen: 'locker' } },
            { label: 'Goodbye', act: { type: 'leave' } },
        ],
        usual: 0,
    });
    expect(getEntityMenu({ interact: { ...interact, offers: [] } }, now)?.entries).toHaveLength(1);
});

it('has them show off what they were sold, if they have words for it', () => {
    const ada = { name: 'Ada', greeting: 'Hello', offers: [] };
    const getWords = (interact: typeof ada & { showsOff?: string }) =>
        [false, true].map(
            (isDressedUp) => getEntityMenu({ interact }, { ...now, isDressedUp })?.speaker?.says,
        );
    expect(getWords({ ...ada, showsOff: 'Nice, no?' })).toEqual(['Hello', 'Nice, no?']);
    expect(getWords(ada)).toEqual(['Hello', 'Hello']);
});

it('opens the shop that someone offers', () => {
    const offers = [{ label: 'Hats?', opens: 'shop', shop: 'hatter' }] as const;
    const menu = getEntityMenu({ interact: { name: 'Ada', greeting: 'Hello', offers } }, now);
    const act = { type: 'open', screen: 'shop', shop: 'hatter' };
    expect(menu?.entries[0]).toEqual({ label: 'Hats?', act });
});

it('asks for a level by tier, and takes the highest that is open unless told otherwise', () => {
    const tiers = (_: unknown, open: number) =>
        [1, 3].map((from) => ({
            label: `From ${from}`,
            collects: { from, to: from + 1 },
            levels: [from, from + 1].map((value) => ({
                ...{ value, note: `Note ${value}`, isOpen: value <= open },
            })),
            opensBy: 'Win',
        }));
    const interact = () => {};
    const getMenu = (openRiftLevel: number) =>
        getEntityMenu({ interact, tiers }, { ...now, openRiftLevel });
    const all = getMenu(3);
    expect(all?.usual).toBe(1);
    expect(all?.entries[0]).toMatchObject({ start: { level: 1 }, progress: { have: 1, all: 10 } });
    expect(all?.entries[1]).toMatchObject({ start: { level: 0 }, progress: { have: 3, all: 10 } });
    // Also when there is only one, as the bars are worth seeing.
    const first = getMenu(1);
    expect(first?.usual).toBe(0);
    expect(first?.entries).toMatchObject([{ start: { level: 0 } }, { start: { opensBy: 'Win' } }]);
    expect(getEntityMenu({ interact, tiers: () => [] }, now)).toBeUndefined();
    expect(getEntityMenu({ interact }, now)).toBeUndefined();
});
