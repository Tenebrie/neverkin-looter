import { expect, it } from 'vitest';
import { to11SettlingBarrier } from './migrations/to11SettlingBarrier.ts';

it('turns what was made for a barrier with a pause into what fits one that settles', () => {
    const item = (level: number) => ({
        kind: 'vest',
        level,
        affixes: [
            { id: 'quickcharge', value: 1 },
            { id: 'humming', value: 10 },
            { id: 'sharing', value: 8 },
        ],
    });
    const retorting = { kind: 'vest', affixes: [{ id: 'retorting', value: 5 }] };
    // One that is still to drop says only which.
    const recipe = { kind: 'vest', affixes: [{ id: 'quickcharge' }, { family: 'guard' }] };
    const save = {
        world: { drops: [{ item: item(8) }] },
        players: [{ characters: [{ items: [item(2), retorting], lootQueue: [recipe] }] }],
    };
    const others = [
        { id: 'humming', value: 3 },
        { id: 'sharing', value: 8 },
    ];
    expect(to11SettlingBarrier.migrate(save)).toEqual({
        world: {
            drops: [{ item: { ...item(8), affixes: [{ id: 'sealed', value: 30 }, ...others] } }],
        },
        players: [
            {
                characters: [
                    {
                        items: [
                            { ...item(2), affixes: [{ id: 'sealed', value: 23 }, ...others] },
                            { ...retorting, affixes: [{ id: 'retorting', value: 23 }] },
                        ],
                        lootQueue: [
                            { ...recipe, affixes: [{ id: 'sealed' }, { family: 'guard' }] },
                        ],
                    },
                ],
            },
        ],
    });
});
