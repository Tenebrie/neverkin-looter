import { expect, it } from 'vitest';
import { content } from '../content/gameContent.ts';
import { createLoot } from './loot.ts';
import { createGroundSource } from './ground.ts';
import type { SimEvent } from './events.ts';
import { updateGrabs } from './stickyFingers.ts';
import { getSellingPrice } from './trading.ts';
import { getEntityDef, getTalk, spawnEntity } from './entities.ts';
import { createWorld, spawnActor } from './world.ts';

const item = { id: 900, kind: 'pointedHat', level: 5, affixes: [] };

/** A player in town who stands as close to someone as one can on their south, or further away, and drops a hat at them. */
function dropAt(kind: string, seed: number, away = 2.5) {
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
    world.accounts = { 1: { locker: [], scrap: 0, shelves: {}, clothes: {}, paid: {} } };
    const events: SimEvent[] = [];
    const emit = (event: SimEvent) => void events.push(event);
    const loot = createLoot(content, world, groundOf, emit);
    loot.act(hero, { type: 'drop', towards: keeper.position });
    const wait = (ticks: number) => {
        for (let i = 0; i < ticks; i++) {
            world.tick++;
            updateGrabs(content, world, emit);
        }
    };
    return { world, events, wait, shelf: () => world.accounts?.[1]?.shelves };
}

const seeds = Array.from({ length: 60 }, (_, index) => index + 1);
const people = Object.keys(content.entities).filter(
    (kind) => getTalk(getEntityDef(content, kind))?.grabs !== undefined,
);

it.each(people)(
    'has %s take some of what is dropped at them, and sell it back for little',
    (kind) => {
        let taken = 0;
        for (const seed of seeds) {
            const { world, events, wait, shelf } = dropAt(kind, seed);
            expect(world.drops).toHaveLength(1);
            wait(300);
            const [event] = events;
            if (event?.type !== 'grab') {
                expect(world.drops).toHaveLength(1);
                continue;
            }
            taken++;
            expect(world.drops).toEqual([]);
            const [there] = Object.values(shelf() ?? {}).flat();
            expect(there).toMatchObject({ item, price: event.price, from: 'player' });
            expect(event.price).toBeLessThan(getSellingPrice(content, item) / 2);
        }
        expect(taken / seeds.length).toBeGreaterThan(0.1);
        expect(taken / seeds.length).toBeLessThan(0.7);
    },
);

it('leaves alone what lies further off, and what was picked up in time', () => {
    for (const seed of seeds) {
        const far = dropAt('gardener', seed, 12);
        far.wait(300);
        expect(far.events).toEqual([]);
        const quick = dropAt('gardener', seed);
        quick.wait(60);
        quick.world.drops = [];
        quick.wait(300);
        expect(quick.events).toEqual([]);
    }
});
