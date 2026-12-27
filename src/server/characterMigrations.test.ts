import { describe, expect, it } from 'vitest';
import type { Json } from './migrations/allMigrations.ts';
import { to2NameBodyAndGender } from './migrations/to2NameBodyAndGender.ts';
import { to3CharacterList } from './migrations/to3CharacterList.ts';
import { to4SwordsAndRapiers } from './migrations/to4SwordsAndRapiers.ts';
import { to5StatPoints } from './migrations/to5StatPoints.ts';
import { to8Warden } from './migrations/to8Warden.ts';

const migrate = (...characters: Json[]) => {
    const save = { world: { weather: 'rain' }, players: [{ key: 'me', characters, friends: [1] }] };
    return to2NameBodyAndGender.migrate(save) as typeof save;
};
const one = (kind: string) => ({ class: kind, experience: 3.5, items: [{ kind: 'cap' }], pet: 1 });

it('calls older characters by their class as it is named now, and gives them the body it had', () => {
    const classes = ['hexdealer', 'briar', 'moire', 'player'];
    expect(migrate(...classes.map(one)).players[0]?.characters).toEqual([
        { ...one('hexdealer'), name: 'Hexdealer', body: 'human', gender: 'female' },
        { ...one('sentinel'), name: 'Sentinel', body: 'cervitaur', gender: 'female' },
        { ...one('dancer'), name: 'Dancer', body: 'human', gender: 'female' },
        { ...one('player'), name: 'Prototype' },
    ]);
});

it('leaves everything that it does not know as it was, and in its place', () => {
    const odd = [one('necromancer'), 17, null, [one('briar')], { class: 5 }, {}];
    const { world, players } = migrate(...odd);
    expect(players).toEqual([{ key: 'me', characters: odd, friends: [1] }]);
    expect(world).toEqual({ weather: 'rain' });
    for (const strange of [undefined, 'none', [3, { key: 'me' }, { characters: 'none' }]]) {
        const save = { world: {}, ...(strange !== undefined && { players: strange }) };
        expect(to2NameBodyAndGender.migrate(structuredClone(save))).toEqual(save);
    }
});

describe('the list of a browser’s characters', () => {
    const list = (...players: Json[]) => {
        const save = { world: { weather: 'rain' }, players, leftOver: ['before'] };
        return to3CharacterList.migrate(structuredClone(save));
    };

    it('has those of all its windows, in their order, each with an id', () => {
        const migrated = list(
            { key: 'a-b.3', characters: [one('mage')] },
            { key: 'you', characters: [one('mage')] },
            { key: 'a-b', characters: [one('hexdealer'), one('dancer')], friends: [1] },
            { key: 'a-b.2', characters: [one('sentinel')] },
        );
        expect(migrated).toEqual({
            world: { weather: 'rain' },
            players: [
                {
                    ...{ key: 'a-b', friends: [1] },
                    characters: [
                        { id: 'old1', ...one('hexdealer') },
                        { id: 'old2', ...one('dancer') },
                        { id: 'old3', ...one('sentinel') },
                        { id: 'old4', ...one('mage') },
                    ],
                },
                { key: 'you', characters: [{ id: 'old1', ...one('mage') }] },
            ],
            leftOver: ['before'],
        });
    });

    it('takes in a second window whose first has no characters', () => {
        const { players } = list({ key: 'me.2', characters: [one('mage')] });
        expect(players).toEqual([{ key: 'me', characters: [{ id: 'old1', ...one('mage') }] }]);
    });

    it('loses nothing that it does not know', () => {
        const odd: Json[] = [17, null, { id: 'old1', class: 'mage' }, {}, { id: 5 }];
        const strange: Json[] = [
            'none',
            { key: 5, characters: [] },
            { key: 'me', characters: 'none' },
        ];
        const twice = { key: 'you', characters: [one('mage')] };
        const { players, leftOver } = list(
            ...strange,
            { key: 'you', characters: odd },
            twice,
            { key: 'you.2', characters: [], friends: [2] },
            // Other numbers were never given out.
            { key: 'you.5', characters: [] },
        );
        expect(players).toEqual([
            ...strange,
            {
                key: 'you',
                characters: [17, null, { id: 'old1', class: 'mage' }, { id: 'old2' }, { id: 5 }],
            },
            twice,
            { key: 'you.5', characters: [] },
        ]);
        expect(leftOver).toEqual(['before', { key: 'you.2', friends: [2] }]);
        for (const none of [{}, { players: 'none' }])
            expect(to3CharacterList.migrate(structuredClone(none))).toEqual(none);
    });
});

it('turns axes into cutlasses and knives into foils wherever they are, and touches nothing else', () => {
    const axe = {
        kind: 'hatchet',
        level: 8,
        affixes: [{ id: 'searing', value: 5 }],
        worn: ['main'],
    };
    const save = (first: string, second: string) => ({
        world: {
            drops: [{ item: { ...axe, kind: first } }],
            clothes: [{ shop: 'a', kind: second }],
        },
        players: [
            { key: 'hatchet', characters: [{ name: 'hatchet', items: [{ ...axe, kind: first }] }] },
            { key: 'me', locker: [{ kind: second, x: 1 }, { kind: 'cap' }, null, 5] },
        ],
        leftOver: [{ kind: 'hatchet' }],
    });
    expect(to4SwordsAndRapiers.migrate(save('hatchet', 'paringKnife'))).toEqual(
        save('harbourCutlass', 'fencingFoil'),
    );
    expect(to4SwordsAndRapiers.migrate({ world: {} })).toEqual({ world: {} });
});

it('turns percentages into points that grow with the item, wherever it is, and touches nothing else', () => {
    const item = (level: number | undefined, values: Record<string, number>) => ({
        kind: 'foil',
        ...(level !== undefined && { level }),
        affixes: Object.entries(values).map(([id, value]) => ({ id, value })),
    });
    const save = (...[grown, young, plain]: Json[]) => ({
        world: { drops: [{ item: grown! }] },
        players: [{ key: 'me', characters: [{ items: [young!, null, 5] }], locker: [plain!] }],
        leftOver: [grown!],
    });
    const old = [
        item(11, { poised: 18, cruel: 25, bracing: 15, purposeful: 20, searing: 30 }),
        item(1, { flourishing: 12, keenEyed: 8, ofNerve: 15 }),
        item(undefined, { poised: 14, ofPlanting: 8.5 }),
    ];
    const migrated = to5StatPoints.migrate(save(...old));
    const now = [
        item(11, { poised: 36, cruel: 50, bracing: 20, purposeful: 20, searing: 30 }),
        item(1, { flourishing: 12, keenEyed: 8, ofNerve: 10 }),
        item(undefined, { poised: 14, ofPlanting: 8.5 }),
    ];
    expect(migrated).toEqual({ ...save(...now), leftOver: [old[0]] });
    expect(to5StatPoints.migrate({ world: {} })).toEqual({ world: {} });
});

it('makes a Warden of every Sentinel, whatever they are called and whatever else is there', () => {
    const named = { ...one('sentinel'), name: 'Sentinel' };
    const odd = [one('dancer'), 17, null, { class: 5 }];
    const save = {
        world: { weather: 'rain' },
        players: [{ key: 'me', characters: [named, ...odd] }, 3],
    };
    expect(to8Warden.migrate(structuredClone(save))).toEqual({
        ...save,
        players: [{ key: 'me', characters: [{ ...named, class: 'warden' }, ...odd] }, 3],
    });
});
