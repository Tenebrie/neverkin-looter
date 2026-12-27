import { expect, it } from 'vitest';
import { content } from '../content/gameContent.ts';
import { createGameRecord } from './gameRecord.ts';
import type { Json } from './migrations/allMigrations.ts';
import { migrations } from './migrations/allMigrations.ts';
import { readSave } from './saveFormat.ts';
import { getAffixDef, getRollRange } from '../sim/affixes.ts';
import { listOutcomes } from '../sim/crafting.ts';
import { getItemWorth } from '../sim/itemWorth.ts';

/** What `main` writes: format 5, for a character who wears these. */
function readFromMain(items: Json[]) {
    const save = {
        migrations: migrations.slice(0, 4).map(({ name }) => name),
        world: { openRiftLevel: 1, discovered: [], drops: [] },
        players: [
            {
                key: 'browser',
                characters: [
                    {
                        id: 'a',
                        name: 'Wren',
                        class: 'sentinel',
                        body: 'cervitaur',
                        gender: 'female',
                        experience: 10,
                        items,
                    },
                ],
            },
        ],
    };
    const record = createGameRecord(content, readSave(JSON.stringify(save), migrations).data);
    return record.findCharacter('browser', 'a');
}
const itemWith = (kind: string, id: string, value: number, level: number) => ({
    kind,
    level,
    affixes: [{ id, value }],
    bag: { x: 0, y: 0, turns: 0 },
});

it('lets a Sentinel of main play on', () => {
    expect(readFromMain([])).toMatchObject({ class: 'warden', name: 'Wren' });
});

it('leaves no affix of an item from main without any effect', () => {
    const [item] = readFromMain([itemWith('workGloves', 'ofTheLeech', 3, 5)])?.items ?? [];
    const [affix] = item?.affixes ?? [];
    expect(Object.keys(content.affixes)).toContain(affix?.id);
});

it('lets a memento replace an affix that is gone from the game', () => {
    const [item] = readFromMain([itemWith('workGloves', 'ofTheLeech', 3, 5)])?.items ?? [];
    const [affix] = item?.affixes ?? [];
    const now = { id: 1, kind: 'workGloves', level: 5, affixes: item?.affixes ?? [] };
    expect(getItemWorth(content, now)).toBeGreaterThan(0);
    const usable = ['windingKey', 'chaoticWindingKey', 'snowGlobe', 'elevatorButton'].filter(
        (kind) => listOutcomes(content, { kind }, now, affix?.id ?? null).length > 0,
    );
    expect(usable).not.toEqual([]);
});

it('keeps of the Sidestep within what it can roll by now', () => {
    const [item] = readFromMain([itemWith('softBoots', 'ofTheSidestep', 25, 1)])?.items ?? [];
    const [affix] = item?.affixes ?? [];
    const range = getRollRange(getAffixDef(content, 'ofTheSidestep'), 1);
    expect(affix?.value).toBeLessThanOrEqual(range?.max ?? 0);
});
