import { expect, it } from 'vitest';
import type { Json } from './migrations/allMigrations.ts';
import { to2NameBodyAndGender } from './migrations/to2NameBodyAndGender.ts';

const migrate = (...characters: Json[]) => {
    const save = { world: { weather: 'rain' }, players: [{ key: 'me', characters, friends: [1] }] };
    return to2NameBodyAndGender.migrate(save) as typeof save;
};
const one = (kind: string) => ({ class: kind, experience: 3.5, items: [{ kind: 'cap' }], pet: 1 });

it('calls older characters by their class, and gives them the body it had', () => {
    const classes = ['hexdealer', 'briar', 'moire', 'player'];
    expect(migrate(...classes.map(one)).players[0]?.characters).toEqual([
        { ...one('hexdealer'), name: 'Hexdealer', body: 'human', gender: 'female' },
        { ...one('briar'), name: 'Briar', body: 'cervitaur', gender: 'female' },
        { ...one('moire'), name: 'Moiré', body: 'human', gender: 'female' },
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
