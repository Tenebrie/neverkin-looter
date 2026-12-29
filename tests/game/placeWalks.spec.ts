import { places } from '../../src/content/allPlaces.ts';
import type { Vec2 } from '../../src/sim/world.ts';
import { expect, readPosition, runCommand, test } from './fixtures.ts';

test.use({ spawns: false });

/** The middles of the cells on the shortest way over open floor where nothing stands, in a dungeon of cells. */
function findWay(
    { origin, cell, rows }: { origin: Vec2; cell: number; rows: readonly string[] },
    props: readonly { position: Vec2 }[],
    [from, to]: readonly [Vec2, Vec2],
): Vec2[] {
    const toKey = ({ x, y }: Vec2) =>
        `${Math.floor((x - origin.x) / cell)},${Math.floor((y - origin.y) / cell)}`;
    const taken = new Set(props.map(({ position }) => toKey(position)));
    const came = new Map<string, string | undefined>([[toKey(from), undefined]]);
    const read = (key = '') => key.split(',').map(Number) as [number, number];
    for (const key of came.keys()) {
        const [column, row] = read(key);
        for (const [x, y] of [
            [column + 1, row],
            [column - 1, row],
            [column, row + 1],
            [column, row - 1],
        ] as const) {
            const next = `${x},${y}`;
            if (rows[y]?.[x] === '.' && !taken.has(next) && !came.has(next)) came.set(next, key);
        }
    }
    const way: Vec2[] = [];
    for (let at = came.has(toKey(to)) ? toKey(to) : undefined; at; at = came.get(at)) {
        const [column, row] = read(at);
        way.unshift({ x: origin.x + (column + 0.5) * cell, y: origin.y + (row + 0.5) * cell });
    }
    return way;
}

for (const [name, isInTheWay] of [
    // The lamps stand at the edges of passages, which leaves enough room between them, and the grates lie in the floor.
    // Doorbusters leave stands behind, which are no obstacle.
    ['wetfield', (kind: string) => !/^(signpost|grate|figureStand)/.test(kind)],
    ['longWaltz', (kind: string) => !/^(lantern|crystalDrops)/.test(kind)],
] as const)
    test(`a rift in ${name} can be walked from its entrance to its end, and leads home once its boss is dead`, async ({
        page,
        game,
    }, testInfo) => {
        test.setTimeout(180_000);
        const place = places[name];
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto('/');
        await runCommand(page, `rift --in ${name}`);
        const player = game.world.actors.find(({ kind }) => kind === 'player');
        const { rift } = game.world;
        const boss = game.world.actors.find(({ kind }) => kind === place.boss);
        if (!player || !rift || !boss) throw new Error('No rift with a boss');
        expect(rift.tileset).toBe(name);
        await expect.poll(async () => (await readPosition(page)).x).toBeGreaterThan(900);
        await page.waitForTimeout(500);
        await page.screenshot({ path: testInfo.outputPath('entrance.png') });

        // Someone lives there, and would be in the way of a walk.
        const dwellers = place.monsters.flat().map((one) => one.kind as string);
        const isDweller = ({ kind, asleep }: { kind: string; asleep?: boolean }) =>
            asleep === true && dwellers.includes(kind);
        expect(game.world.actors.filter(isDweller).length).toBeGreaterThan(30);
        game.world.actors = game.world.actors.filter((one) => !isDweller(one));

        boss.health = 0;
        await expect.poll(() => game.world.rift?.completedAt).toBeGreaterThan(0);
        // It opens where she stood.
        const exit = rift.boss?.home;
        if (!exit) throw new Error('No way home');
        const props = rift.props.filter(({ kind }) => isInTheWay(kind));
        const way = findWay(rift.dungeon, props, [player.position, exit]);
        expect(way.length).toBeGreaterThan(40);
        // On foot, with the keys, always towards the cell that comes next.
        const held = new Set<string>();
        const hold = async (...wanted: string[]) => {
            for (const key of held) if (!wanted.includes(key)) await page.keyboard.up(key);
            for (const key of wanted) if (!held.has(key)) await page.keyboard.down(key);
            held.clear();
            for (const key of wanted) held.add(key);
        };
        const isHome = () => player.position.x < 900;
        const giveUp = Date.now() + 120_000;
        let last = { ...player.position };
        let next = 0;
        while (!isHome() && Date.now() < giveUp) {
            last = { ...player.position };
            const { x, y } = last;
            const goal = way[next] ?? exit;
            if (next < way.length - 1 && Math.hypot(goal.x - x, goal.y - y) < 0.8) next++;
            const keys = [
                ...(Math.abs(goal.x - x) > 0.35 ? [goal.x > x ? 'KeyD' : 'KeyA'] : []),
                ...(Math.abs(goal.y - y) > 0.35 ? [goal.y > y ? 'KeyS' : 'KeyW'] : []),
            ];
            await hold(...keys);
            await page.waitForTimeout(16);
        }
        await hold();
        await page.screenshot({ path: testInfo.outputPath('home.png') });
        // The way out is at the end, and it leads to the town.
        expect(Math.hypot(exit.x - last.x, exit.y - last.y)).toBeLessThan(3);
        expect(isHome()).toBe(true);
        await expect(page.locator('#hint')).toBeHidden();
        expect(errors).toEqual([]);
    });
