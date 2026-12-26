import { expect, it } from 'vitest';
import { content } from '../content/gameContent.ts';
import { rollItem } from './affixes.ts';
import { EMPTY_COLLECTION } from './collection.ts';
import { createRng } from './rng.ts';
import { createLoot } from './loot.ts';
import { createGroundSource } from './ground.ts';
import type { SimEvent } from './events.ts';
import { updateNotices } from './stickyFingers.ts';
import { getSellingPrice } from './trading.ts';
import { getEntityDef, getTalk, spawnEntity } from './entities.ts';
import { createWorld, spawnActor } from './world.ts';

/** One that none of them scorns, and one that all but the gardener do. */
const hat = { id: 900, ...rollItem(content, 'pointedHat', 5, 'rare', createRng(1)) };
const plainHat = { id: 900, kind: 'workGloves', level: 5, affixes: [] };

/** A player in town who stands as close to someone as one can on their south, or further away, and drops a hat at them. */
function dropAt(kind: string, seed: number, { away = 2.5, item = hat } = {}) {
    const world = createWorld(seed);
    const place = content.room.entities.find((entity) => entity.kind === kind);
    if (!place) throw new Error(`No ${kind}`);
    const keeper = spawnEntity(world, place);
    const { x, y } = keeper.position;
    const groundOf = createGroundSource(content);
    const spot = groundOf(world).findSpot({ x, y: y + away }, 0.5);
    const hero = spawnActor(world, content, 'player', spot);
    hero.account = 1;
    hero.inventory = { bag: [], worn: {}, held: item };
    world.accounts = {
        1: {
            locker: [],
            scrap: 0,
            shelves: {},
            clothes: {},
            paid: {},
            collection: EMPTY_COLLECTION,
        },
    };
    const events: SimEvent[] = [];
    const emit = (event: SimEvent) => void events.push(event);
    const loot = createLoot(content, world, groundOf, emit);
    loot.act(hero, { type: 'drop', towards: keeper.position });
    const wait = (ticks: number) => {
        for (let i = 0; i < ticks; i++) {
            world.tick++;
            updateNotices(content, world, emit);
        }
    };
    return { world, events, wait, shelf: () => world.accounts?.[1]?.shelves };
}

const seeds = Array.from({ length: 60 }, (_, index) => index + 1);
const people = Object.keys(content.entities).filter(
    (kind) => getTalk(getEntityDef(content, kind))?.drops !== undefined,
);

it.each(people)(
    'has %s take some of what is dropped at them, and sell it back for little',
    (kind) => {
        let taken = 0;
        for (const seed of seeds) {
            const { world, events, wait, shelf } = dropAt(kind, seed);
            expect(world.drops).toHaveLength(1);
            wait(300);
            const [stare, event] = events;
            if (event?.type !== 'grab') {
                expect(world.drops).toHaveLength(1);
                continue;
            }
            taken++;
            expect(stare).toMatchObject({
                type: 'stare',
                actor: event.actor,
                entity: event.keeper,
            });
            expect(world.drops).toEqual([]);
            const [there] = Object.values(shelf() ?? {}).flat();
            expect(there).toMatchObject({ item: hat, price: event.price, from: 'player' });
            expect(event.price).toBeLessThan(getSellingPrice(content, hat) / 2);
        }
        expect(taken / seeds.length).toBeGreaterThan(0.1);
        expect(taken / seeds.length).toBeLessThan(0.7);
    },
);

it('leaves alone what lies further off, and what was picked up in time', () => {
    for (const seed of seeds) {
        const far = dropAt('gardener', seed, { away: 12 });
        far.wait(300);
        expect(far.events).toEqual([]);
        const quick = dropAt('gardener', seed);
        quick.wait(60);
        quick.world.drops = [];
        quick.wait(300);
        expect(quick.events).toEqual([]);
    }
});

it('has them complain about some of what they scorn, and never take it', () => {
    const complaintsOf = (kind: string, item: typeof plainHat) =>
        seeds.flatMap((seed) => {
            const { world, events, wait } = dropAt(kind, seed, { item });
            wait(400);
            expect(world.drops).toHaveLength(1);
            expect(world.drops[0]).not.toHaveProperty('notice');
            return events.map((event) => (event.type === 'stare' ? event.says : event.type));
        });
    const pike = { ...plainHat, kind: 'boathookPike' };
    for (const [kind, item] of [
        ['bartender', plainHat],
        ['gambler', plainHat],
        ['partsDealer', plainHat],
        ['curioDealer', pike],
        ['gardener', pike],
    ] as const) {
        const said = complaintsOf(kind, item);
        const lines = getTalk(getEntityDef(content, kind))?.drops?.complaints ?? [];
        expect(new Set(said), kind).toEqual(new Set(lines));
        expect(said.length / seeds.length).toBeGreaterThan(0.25);
        expect(said.length / seeds.length).toBeLessThan(0.75);
    }
});

it('takes what a shopkeeper loves, however plain it is', () => {
    const said = seeds.flatMap((seed) => {
        const { events, wait } = dropAt('curioDealer', seed, { item: plainHat });
        wait(400);
        return events.map(({ type }) => type);
    });
    expect(said).toContain('grab');
});
