import { expect, it } from 'vitest';
import { getEntityMenu } from './entityMenu.ts';

const now = { rift: null, openRiftLevel: 3 };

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

it('asks which of several choices, the usual one last, and nothing about a single one', () => {
    const choices = (_: unknown, count: number) =>
        Array.from({ length: count }, (__, value) => ({ value, label: `Level ${value}` }));
    const interact = () => {};
    const menu = getEntityMenu({ interact, choices }, now);
    expect(menu?.entries[2]).toMatchObject({ label: 'Level 2', act: { type: 'use', choice: 2 } });
    expect(menu?.usual).toBe(2);
    expect(getEntityMenu({ interact, choices }, { ...now, openRiftLevel: 1 })).toBeUndefined();
    expect(getEntityMenu({ interact }, now)).toBeUndefined();
});
