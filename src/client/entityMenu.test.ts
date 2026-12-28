import { expect, it } from 'vitest';
import type { AnyEntityDef } from '../sim/entities.ts';
import type { RiftChoice } from '../sim/rift.ts';
import type { MenuContext } from './entityMenu.ts';
import { getEntityMenu, listValues } from './entityMenu.ts';

const getProgress = ({ from }: { from: number }) => ({ have: from, all: 10 });
const choice = { open: 3, offered: 2, level: 2 };
const now = { rift: null, choice, today: 'monday', getProgress } as const;
const getTalkMenu = (def: AnyEntityDef, more: Partial<MenuContext> = {}) => {
    const menu = getEntityMenu(def, { ...now, ...more });
    return menu?.type === 'talk' ? menu.talk : undefined;
};

it('lets everyone who talks also say goodbye', () => {
    const interact = {
        ...{ name: 'Ada', greeting: 'Hello' },
        smallTalk: [
            { label: 'Cards?', opens: 'cards' },
            { label: 'Any news?', answers: 'None' },
        ],
        offers: [{ label: 'My things', opens: 'locker' }],
    } as const;
    expect(getTalkMenu({ interact })).toEqual({
        speaker: { name: 'Ada', says: 'Hello' },
        smallTalk: [
            { label: 'Cards?', act: { type: 'open', screen: 'cards' } },
            { label: 'Any news?', act: { type: 'answer', text: 'None' } },
        ],
        entries: [
            { label: 'My things', act: { type: 'open', screen: 'locker' } },
            { label: 'Goodbye', act: { type: 'leave' } },
        ],
    });
    expect(getTalkMenu({ interact: { ...interact, offers: [] } })?.entries).toHaveLength(1);
});

it('has them show off what they were sold, if they have words for it', () => {
    const ada = { name: 'Ada', greeting: 'Hello', offers: [] };
    const getWords = (interact: typeof ada & { showsOff?: string }) =>
        [false, true].map(
            (isDressedUp) => getTalkMenu({ interact }, { isDressedUp })?.speaker.says,
        );
    expect(getWords({ ...ada, showsOff: 'Nice, no?' })).toEqual(['Hello', 'Nice, no?']);
    expect(getWords(ada)).toEqual(['Hello', 'Hello']);
});

it('answers with what they say on that day', () => {
    const answers = {
        ...{ monday: 'Early', tuesday: 'Late', wednesday: '', thursday: '', friday: '' },
        ...{ saturday: '', sunday: 'Closed' },
    };
    const smallTalk = [{ label: 'Open?', answers }];
    const interact = { name: 'Ada', greeting: 'Hello', smallTalk, offers: [] };
    const hear = (today: MenuContext['today']) =>
        getTalkMenu({ interact }, { today })?.smallTalk[0];
    expect(hear('monday')?.act).toEqual({ type: 'answer', text: 'Early' });
    expect(hear('sunday')?.act).toEqual({ type: 'answer', text: 'Closed' });
});

it('opens the shop that someone offers', () => {
    const offers = [{ label: 'Hats?', opens: 'shop', shop: 'hatter' }] as const;
    const menu = getTalkMenu({ interact: { name: 'Ada', greeting: 'Hello', offers } });
    const act = { type: 'open', screen: 'shop', shop: 'hatter' };
    expect(menu?.entries[0]).toEqual({ label: 'Hats?', act });
});

const interact = () => {};
const controls = (_: unknown, { open, offered }: RiftChoice) => ({
    asks: 'level' as const,
    start: offered,
    tiers: [1, 3].map((from) => ({
        label: `From ${from}`,
        collects: { from, to: from + 1 },
        levels: [from, from + 1].map((value) => ({
            ...{ value, does: `Go ${value}`, note: `Note ${value}`, isOpen: value <= open },
        })),
        ...(from + 1 > open && { opensBy: 'Win' }),
    })),
});

it('asks for a level by tier, and begins with the one that is offered', () => {
    const getControls = (open: number) => {
        const menu = getEntityMenu({ interact, controls }, { ...now, choice: { ...choice, open } });
        return menu?.type === 'controls' && menu.controls.asks === 'level' ? menu.controls : null;
    };
    const all = getControls(4);
    expect(all?.start).toBe(2);
    expect(all?.tiers).toMatchObject([
        { progress: { have: 1, all: 10 } },
        { progress: { have: 3, all: 10 } },
    ]);
    expect(all?.tiers.map(({ opensBy }) => opensBy)).toEqual([undefined, undefined]);
    // Also when there is only one, as the bars are worth seeing.
    const first = getControls(2);
    expect(first?.tiers.map(({ opensBy }) => opensBy)).toEqual([undefined, 'Win']);
    expect(getEntityMenu({ interact }, now)).toBeUndefined();
});

it('has whoever minds a thing talk next to its controls', () => {
    const minder = { interact: { name: 'Ada', greeting: 'Hello', offers: [] } };
    const menu = getEntityMenu({ interact, controls }, { ...now, minder });
    expect(menu).toMatchObject({ type: 'controls', minder: { speaker: { name: 'Ada' } } });
    expect(getEntityMenu({ interact, controls }, now)).not.toHaveProperty('minder');
});

it('tells when a thing asks something else, but not when more of the same is open', () => {
    const list = (def: AnyEntityDef, open = 1) => {
        const menu = getEntityMenu(def, { ...now, choice: { ...choice, open } });
        return menu && listValues(menu);
    };
    expect(list({ interact, controls })).toEqual([1, 2, 3, 4]);
    expect(list({ interact, controls }, 3)).toEqual([1, 2, 3, 4]);
    const once = { asks: 'once' as const, title: 'It', note: '', does: 'Stop', value: 9 };
    expect(list({ interact, controls: () => once })).toEqual([9]);
});
