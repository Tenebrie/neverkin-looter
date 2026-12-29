import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Connection } from '../../src/net/connection.ts';
import type { ServerMessage } from '../../src/net/protocol.ts';
import type { Game, IssueReport, TerminalAccess } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import type { AffixDef } from '../../src/sim/affixes.ts';
import type { Content } from '../../src/sim/content.ts';
import { carveDungeon, isInside } from '../../src/sim/dungeon.ts';
import type { BodyDef } from '../../src/sim/items.ts';
import type { PlaceMood } from '../../src/sim/mood.ts';
import type { TilesetDef } from '../../src/sim/tileset.ts';
import type { Actor, Vec2 } from '../../src/sim/world.ts';
import { worldCommands } from '../../src/terminal/allWorldCommands.ts';
import { CommandError } from '../../src/terminal/commandError.ts';
import { complete } from '../../src/terminal/completion.ts';
import { collectionContent } from '../support/collectionContent.ts';
import { strictHost } from '../support/host.ts';

const body: BodyDef = {
    slots: [
        {
            name: 'head',
            label: 'Head',
            takes: 'head',
            at: { x: 0, y: 0 },
            size: { width: 2, height: 2 },
        },
    ],
    size: { width: 2, height: 1 },
};
const stats = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, skills: [] };
const wolf = { ...stats, team: 'monsters', think: () => undefined } as const;
const createAffix = (more: Pick<AffixDef, 'kind' | 'family' | 'rollsOn'>): AffixDef => ({
    name: more.family,
    tiers: [{ level: 1, min: 2, max: 2 }],
    ...more,
});
const isAnyFit = () => true;
const piece = { icon: '', wornOn: 'head', shape: ['#'], drop: 1 } as const;

/** Fixed content, so that the live game can change without these tests. */
const tileset: TilesetDef = {
    walls: {
        pieces: [{ file: 'reeds', weight: 1 }],
        repeat: 1,
        top: { edge: 0, back: 0 },
        shade: 0,
    },
    ground: { surface: 'stone', slabs: { width: 1, depth: 1, colors: [0, 0] } },
    props: {
        pillars: ['reed'],
        wayLamp: 'reed',
        sideLamp: 'reed',
        growth: 'reed',
        corners: ['reed'],
    },
};

const mood = (name: string): PlaceMood => ({
    ...{ name, shade: 0x102030, light: 0xf0e0d0, purity: 1, contrast: 1 },
});

const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: { ...stats, team: 'players', body, wears: ['cap'] },
        ghost: { ...stats, team: 'players', maxHealth: 7 },
        wolf,
        mite: { ...wolf, radius: 0.2, unitSize: [4, 6] },
        boss: { ...wolf, radius: 1 },
        dummy: { ...stats, team: 'monsters', invulnerable: true },
        practiceFriend: { ...stats, name: 'Pal', team: 'players', unplayed: true, neverDies: true },
    },
    items: {
        cap: { icon: '', name: 'Cap', wornOn: 'head', shape: ['##'] },
        bobbleHat: {
            ...{ icon: '', name: 'Bobble Hat', wornOn: 'head', shape: ['#'] },
            inherent: ['warm'],
        },
        torch: { icon: '', name: 'Torch', wornOn: 'head', shape: ['#'], weakType: 'fire' },
    },
    affixes: {
        warm: createAffix({ kind: 'prefix', family: 'warmth', rollsOn: { head: 'any' } }),
        ofSun: createAffix({ kind: 'suffix', family: 'sun', rollsOn: { head: 'any' } }),
        ofMud: createAffix({ kind: 'suffix', family: 'mud', rollsOn: { feet: 'any' } }),
        knitted: {
            ...createAffix({ kind: 'prefix', family: 'made', rollsOn: { head: 'any' } }),
            alters: { tags: ['woollen'] },
        },
        singed: {
            ...createAffix({ kind: 'prefix', family: 'made', rollsOn: { head: 'any' } }),
            alters: { weakType: 'fire' },
        },
        ofMoths: createAffix({ kind: 'suffix', family: 'moths', rollsOn: { head: ['woollen'] } }),
        ofDust: {
            ...createAffix({ kind: 'suffix', family: 'dust', rollsOn: { head: 'any' } }),
            shelved: true,
        },
    },
    buffs: {
        blessed: { maxStacks: 5, seconds: 8 },
        conga: {},
        ...{ magic: {}, rare: {}, fast: {}, hot: {}, huge: {}, grown: { maxStacks: 100 } },
    },
    skills: {},
    levels: { thresholds: [100, 300], worth: { ordinary: 1, ranks: {} } },
    unitRanks: {
        magic: { modifiers: ['fast', 'hot'], count: 1, fits: isAnyFit },
        rare: {
            modifiers: ['fast', 'hot', 'huge'],
            count: 2,
            fits: (modifier, size) => modifier !== 'huge' || size === 1,
            createName: () => 'Grim',
        },
    },
    rift: {
        portal: { kind: 'gate', position: { x: 8, y: 0 } },
        arrival: { x: 8, y: 4 },
        exit: 'exit',
        closeDelay: 2,
        levels: { highest: 3 },
        difficulties: {
            mild: { name: 'Mild', text: 'As usual', tierOdds: [1, 1, 1, 1, 1] },
            grim: { name: 'Grim', text: 'Worse', tierOdds: [1, 1, 1, 1, 1] },
        },
        getCrowdBuffs: (_players, level) => ({ grown: level }),
        generate(rng, _players, _level, { asked } = { seen: [] }) {
            const { dungeon, rooms } = carveDungeon(rng, {
                ...{ cell: 2, path: 6, branches: 3, room: [6, 9], end: 10 },
            });
            const end = rooms.find(({ role }) => role === 'end')?.center ?? { x: 0, y: 0 };
            const boss = { kind: 'boss', position: end };
            return { dungeon, props: [], monsters: [], boss, tileset: asked ?? 'marsh' };
        },
        training: {
            build: () => ({
                dungeon: {
                    ...{ origin: { x: 1000, y: 1000 }, cell: 10 },
                    ...{ rows: ['###', '#.#', '#.#', '###'], entrance: { x: 1015, y: 1025 } },
                },
                props: [],
                pens: [
                    {
                        ...{ name: 'Wolf', pack: 'wolf', gate: { x: 1015, y: 1020 } },
                        area: { at: { x: 1015, y: 1015 }, width: 10, depth: 10 },
                    },
                ],
            }),
            rollPack: (_rng, { pack, area }) => [{ kind: pack, position: { ...area.at } }],
        },
    },
    tilesets: {
        marsh: {
            ...tileset,
            name: 'Marsh',
            moods: { misty: mood('Misty'), bright: mood('Bright') },
        },
        moor: tileset,
    },
    entities: { gate: { reach: 1 }, exit: { reach: 1 } },
};

type Answer = Extract<ServerMessage, { type: 'answer' }>;

function join(game: Game) {
    let receive: (data: string) => void = () => {};
    let close = () => {};
    const told: ServerMessage[] = [];
    const connection: Connection = {
        send(data) {
            if (typeof data === 'string') told.push(JSON.parse(data) as ServerMessage);
        },
        close: () => close(),
        onMessage: (handler) => (receive = handler),
        onClose: (handler) => (close = handler),
    };
    game.join(connection);
    let nextId = 1;
    const send = (message: object) => receive(JSON.stringify(message));
    /** Everything the server answered to a line, the last answer last. */
    const type = (line: string, aim: Vec2 = { x: 0, y: 0 }): Answer[] => {
        const id = nextId++;
        send({ type: 'command', id, line, aim });
        return told.filter((message) => message.type === 'answer').filter((one) => one.id === id);
    };
    /** Runs a line that must work, and returns what it says. */
    const run = (line: string, aim?: Vec2): string => {
        const answers = type(line, aim);
        expect(answers.at(-1), line).toMatchObject({ done: true });
        const said = answers.flatMap(({ lines }) => lines).join('\n');
        expect(answers.at(-1)?.failed, said).toBeUndefined();
        return said;
    };
    /** Runs a line that must fail, and returns why. */
    const fail = (line: string): string => {
        const last = type(line).at(-1);
        expect(last, line).toMatchObject({ failed: true, done: true });
        return last?.lines.join('\n') ?? '';
    };
    const getActor = (): Actor => {
        const id = told.flatMap((one) => (one.type === 'welcome' ? one.playerId : []))[0];
        const actor = game.world.actors.find((other) => other.id === id);
        if (!actor) throw new Error('No actor');
        return actor;
    };
    return { send, told, type, run, fail, getActor, leave: () => close() };
}

function start(terminal: TerminalAccess | undefined = {}, played: Content = content) {
    const reports: IssueReport[] = [];
    const monitor = {
        ...{ record() {}, report() {} },
        saveReport(report: IssueReport) {
            reports.push(structuredClone(report));
            return 'saved';
        },
    };
    const game = createGame(played, 'hero', () => 5, strictHost, monitor, undefined, terminal);
    return { game, reports, client: join(game) };
}

let game: Game;
let client: ReturnType<typeof join>;
beforeEach(() => ({ game, client } = start()));

const monsters = () =>
    game.world.actors.filter(({ kind }) => content.actors[kind]?.team === 'monsters');
const isInRift = ({ position }: Actor) =>
    game.world.rift !== null && isInside(game.world.rift.dungeon, position);

describe('outside development', () => {
    it('refuses every command, and never offers the terminal', () => {
        const live = createGame(content, 'hero', () => 5, strictHost);
        const player = join(live);
        const before = structuredClone(live.world);
        for (const line of ['spawn wolf', 'god', 'reset', 'branch main'])
            expect(player.fail(line)).toBe('Commands are for development only');
        expect(live.world).toEqual(before);
        expect(player.told.map(({ type }) => type)).not.toContain('terminal');
        expect(client.told.map(({ type }) => type)).toContain('terminal');
    });

    it('is where a server is that nobody told otherwise', async () => {
        const { readFileSync } = await import('node:fs');
        const read = (path: string) =>
            readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
        for (const script of ['scripts/dev.mjs', 'scripts/play.mjs'])
            expect(read(script)).toContain("'--terminal'");
        expect(read('package.json')).not.toContain('--terminal');
    });
});

describe('spawn', () => {
    it('adds a whole unit where the player points, from where they are', () => {
        client.run('tp 3 2');
        expect(client.run('spawn mite', { x: 5, y: 1 })).toMatch(/^Spawned [456] mite at level 1$/);
        const unit = monsters();
        expect(unit.length).toBeGreaterThanOrEqual(4);
        expect(new Set(unit.map((actor) => actor.unit?.id)).size).toBe(1);
        for (const actor of unit) {
            expect(actor.unit?.size).toBe(unit.length);
            expect(Math.hypot(actor.position.x - 8, actor.position.y - 3)).toBeLessThan(3);
        }
    });

    it('rolls modifiers that suit a rare swarm, with a name for the leader', () => {
        client.run('spawn mite rare --level 2', { x: 5, y: 0 });
        const [leader, ...others] = monsters();
        expect(leader?.label).toBe('Grim');
        for (const actor of [leader, ...others])
            expect(Object.keys(actor?.buffs ?? {}).sort()).toEqual([
                ...['fast', 'grown', 'hot', 'rare'],
            ]);
        expect(leader?.buffs['grown']?.stacks).toBe(2);
        expect(others.every(({ label }) => label === undefined)).toBe(true);
    });

    it('takes modifiers, a level and several units', () => {
        client.run('spawn wolf --count 3 --modifier huge --level 3', { x: 5, y: 0 });
        const units = monsters();
        expect(new Set(units.map((actor) => actor.unit?.id)).size).toBe(3);
        for (const { buffs } of units)
            expect(Object.keys(buffs).sort()).toEqual(['grown', 'huge', 'rare']);
    });

    it('takes the first rank that can have all the modifiers', () => {
        expect(client.run('spawn wolf --modifier fast')).toContain('1 magic wolf');
        expect(client.run('spawn wolf --modifier fast --modifier hot')).toContain('1 rare wolf');
        const all = '--modifier fast --modifier hot --modifier huge';
        expect(client.fail(`spawn wolf ${all}`)).toContain('No rank has all of these at once');
        expect(client.run(`spawn wolf rare ${all}`)).toContain('fast, hot, huge');
    });

    it('stays inside the town', () => {
        client.run('spawn wolf', { x: 500, y: 0 });
        expect(monsters()[0]?.position.x).toBeLessThanOrEqual(20);
    });
});

describe('items', () => {
    const inBag = () => client.getActor().inventory?.bag.map((entry) => entry.item) ?? [];

    it('go into the bag, and to the ground once it is full', () => {
        expect(client.run('give cap')).toMatch(/^In your bag: Cap, /);
        expect(inBag()).toMatchObject([{ kind: 'cap', level: 1 }]);
        // As many as fit, two cells each.
        while (inBag().length < 36) client.run('give cap');
        expect(game.world.drops).toHaveLength(0);
        expect(client.run('give cap')).toMatch(/^At your feet/);
        expect(game.world.drops).toHaveLength(1);
    });

    it('have the affixes that were asked for, and only those', () => {
        client.run('give cap --affix warm --level 4');
        expect(inBag()).toMatchObject([
            { kind: 'cap', level: 4, affixes: [{ id: 'warm', value: 2 }] },
        ]);
    });

    it('always have what their kind always has', () => {
        client.run('give bobbleHat');
        expect(inBag()[0]?.affixes?.map(({ id }) => id)).toEqual(['warm']);
    });

    it('are refused if nothing like them could drop', () => {
        expect(client.fail('give cap --affix ofMud')).toContain("ofMud doesn't go on cap");
        expect(client.fail('give cap common --affix warm')).toContain('up to 0 affixes');
        expect(client.fail('give cap --affix warm --affix warm')).toContain('only one affix');
        expect(client.fail('give cap --affix ofDust')).toContain('ofDust is shelved');
        expect(client.fail('give torch --affix singed')).toContain('changes nothing about torch');
        expect(inBag()).toEqual([]);
    });

    it('can have what another of their affixes opens them to', () => {
        expect(client.fail('give cap --affix ofMoths')).toContain("ofMoths doesn't go on cap");
        client.run('give cap --affix ofMoths --affix knitted');
        expect(inBag()[0]?.affixes?.map(({ id }) => id)).toEqual(['knitted', 'ofMoths']);
    });
});

describe('queue', () => {
    it('lists what is going to drop soon, and empties it', () => {
        expect(client.run('queue')).toBe('Nothing is in your queue');
        client.getActor().lootQueue = [
            { kind: 'cap' },
            { kind: 'torch', affixes: [{ id: 'warm' }, { family: 'sun' }] },
        ];
        expect(client.run('queue').split('\n')).toEqual([
            'common cap',
            'magic torch: warm, any sun',
        ]);
        expect(client.run('queue clear')).toBe('Took out 2');
        expect(client.run('queue')).toBe('Nothing is in your queue');
    });
});

describe('drop', () => {
    /** Kinds that drop at different levels, and as often as each other. */
    const droppingContent: Content = {
        ...content,
        items: {
            // What the hero starts with, which never drops.
            cap: { ...piece, name: 'Cap', drop: 0 },
            beanie: { ...piece, name: 'Beanie' },
            tiara: { ...piece, name: 'Tiara', dropLevels: { from: 3 } },
            boater: { ...piece, name: 'Boater', dropLevels: { from: 1, to: 2 } },
            mitten: { ...piece, name: 'Mitten', wornOn: 'hands', tags: ['woollen'] },
            slingshot: {
                ...{ ...piece, name: 'Slingshot', wornOn: 'weapon' },
                weapon: {
                    ...{ kind: 'sling', fights: 'ranged', power: 'attack' },
                    damage: { min: 1, max: 2 },
                },
            },
            crown: { ...piece, name: 'Crown', react: {} },
            heirloom: { ...piece, name: 'Heirloom', drop: 0 },
        },
        affixes: {
            ...content.affixes,
            kindled: {
                ...createAffix({ kind: 'prefix', family: 'made', rollsOn: { weapon: 'any' } }),
                alters: { weakType: 'fire' },
            },
        },
        weaponKinds: { sling: { name: 'sling', strikes: 'shot' } },
        itemTags: { woollen: { name: 'woollen', description: '' } },
        loot: {
            ordinary: { chance: 0 },
            ranks: {},
            rarities: [
                {
                    level: 1,
                    weights: { common: 1, magic: 1, rare: 0, legendary: 0 },
                    stepsUpTo: 'rare',
                },
            ],
            stepShare: 0.5,
        },
    };
    const kindsOf = () => new Set(game.world.drops.map(({ item }) => item.kind));
    beforeEach(() => ({ game, client } = start({}, droppingContent)));

    it('drops anything that ordinary monsters would, at their feet and at their level', () => {
        client.run('tp 4 -5');
        client.run('level 2');
        const said = client.run('drop --count 50');
        expect(said.split('\n')).toHaveLength(50);
        expect(said).toMatch(/^At your feet: .* of level 2/);
        const { drops } = game.world;
        expect(drops).toHaveLength(50);
        for (const { item, from } of drops) {
            expect(item.level).toBe(2);
            expect(from).toEqual({ x: 4, y: -5 });
        }
        expect([...kindsOf()].sort()).toEqual(['beanie', 'boater', 'mitten', 'slingshot']);
        const rarities = new Set(drops.map(({ item }) => item.affixes?.length ?? 0));
        expect(Math.max(...rarities)).toBeLessThanOrEqual(2);
        expect(client.getActor().inventory?.bag).toEqual([]);
    });

    it.each([
        ['head', ['beanie', 'tiara']],
        ['hands', ['mitten']],
        ['sling', ['slingshot']],
        ['ranged', ['slingshot']],
        ['tiara', ['tiara']],
        ['crown', ['crown']],
    ])('drops only what was asked for: %s', (what, kinds) => {
        client.run(`drop ${what} --level 4 --count 30`);
        expect([...kindsOf()].sort()).toEqual(kinds);
        for (const { item } of game.world.drops) expect(item.level).toBe(4);
    });

    it('drops what only an affix makes what was asked for', () => {
        client.run('drop woollen --count 40');
        for (const { item } of game.world.drops)
            expect(item.kind === 'mitten' || item.affixes?.some(({ id }) => id === 'knitted')).toBe(
                true,
            );
        expect(kindsOf().size).toBeGreaterThan(1);
        game.world.drops = [];
        client.run('drop fire --count 5');
        for (const { item } of game.world.drops) {
            expect(item.kind).toBe('slingshot');
            expect(item.affixes?.map(({ id }) => id)).toContain('kindled');
        }
        expect(client.fail('drop fire --common')).toContain('That takes an affix');
    });

    it('rolls the rarity that was asked for, either way', () => {
        expect(client.run('drop beanie --legendary')).toContain('beanie of level 1');
        client.run('drop beanie --rarity legendary');
        // More than ordinary monsters ever give.
        for (const { item } of game.world.drops) expect(item.affixes?.length).toBeGreaterThan(2);
        client.run('drop beanie --common');
        expect(game.world.drops.at(-1)?.item.affixes ?? []).toEqual([]);
        expect(client.fail('drop --rare --legendary')).toContain('only one rarity');
        expect(client.fail('drop --rare --rarity magic')).toContain('only one rarity');
        client.run('drop --rare --rarity rare');
    });

    it('says from or up to which level something drops, if not now', () => {
        expect(client.fail('drop tiara')).toBe(
            "tiara doesn't drop at level 1. It does from level 3 on",
        );
        expect(client.fail('drop boater --level 5')).toBe(
            "boater doesn't drop at level 5. It only does up to level 2",
        );
        expect(client.fail('drop heirloom')).toContain('It never does');
        expect(client.fail('drop bow')).toContain('No slot, tag or item is called "bow"');
        expect(game.world.drops).toEqual([]);
    });

    it('leaves a unique unidentified that nobody has discovered, as monsters do', () => {
        client.run('drop crown');
        expect(game.world.drops[0]?.unidentified).toEqual({ shape: ['#'] });
        game.world.discovered = ['crown'];
        client.run('drop crown');
        expect(game.world.drops[1]?.unidentified).toBeUndefined();
    });

    it('suggests slots, tags and items, and each only once', () => {
        const known = { content: droppingContent };
        const suggest = (line: string) =>
            complete(line, line.length, worldCommands, known).suggestions;
        const values = suggest('drop ').map(({ value }) => value);
        expect(new Set(values).size).toBe(values.length);
        expect(values).toEqual(expect.arrayContaining(['head', 'sling', 'woollen', 'tiara']));
        expect(suggest('drop sling')[0]).toEqual({ value: 'sling', note: 'any sling' });
        expect(suggest('drop sling --leg')[0]?.value).toBe('--legendary');
        expect(suggest('drop --rarity r')[0]?.value).toBe('rare');
    });
});

describe('restock', () => {
    it('refills the shops for everyone, who lose what they sold', () => {
        const shops = {
            stall: {
                name: 'Hats',
                stock: {
                    ...{ sells: () => true, count: 3, markup: 2 },
                    rarities: { common: 1, magic: 0, rare: 0, legendary: 0 },
                },
            },
        };
        const worth = { base: 1, affix: { worst: 2, average: 2, best: 2 }, unique: 0 };
        ({ game, client } = start(
            {},
            {
                ...content,
                items: { ...content.items, beanie: { ...piece, name: 'Beanie' } },
                trade: { worth, shops },
            },
        ));
        join(game);
        const listIds = () =>
            Object.values(game.world.accounts ?? {}).map(({ shelves }) =>
                shelves['stall']?.map(({ item }) => item.id),
            );
        const before = listIds();
        expect(before).toHaveLength(2);
        expect(client.run('restock')).toBe('Every shop has new goods');
        for (const [index, ids] of listIds().entries()) {
            expect(ids).toHaveLength(3);
            expect(before[index]).toHaveLength(3);
            for (const id of ids ?? []) expect(before[index]).not.toContain(id);
        }
    });

    it('says so where there are no shops', () => {
        expect(client.fail('restock')).toBe('There are no shops here');
    });
});

describe('the player', () => {
    it('gets levels and experience, up and down', () => {
        expect(client.run('level 3')).toBe('You are level 3');
        expect(client.getActor().experience).toBe(300);
        expect(client.run('level 1')).toBe('You are level 1');
        expect(client.run('xp 150')).toBe('You have 150 experience, which is level 2');
        expect(client.run('xp -500')).toContain('level 1');
        expect(client.fail('level 4')).toContain('from 1 to 3');
    });

    it('is healed, also when dead, and hurt by nothing as a god', async () => {
        const player = client.getActor();
        player.health = 0;
        client.run('heal');
        expect(player.health).toBe(10);
        expect(client.run('god')).toBe('Nothing hurts you now');
        expect(client.getActor().invulnerable).toBe(true);
        await game.tick();
        expect(client.run('god')).toBe('You can be hurt again');
        expect(client.getActor().invulnerable).toBeFalsy();
    });

    it('plays slower or faster, until told otherwise', async () => {
        client.run('game speed 0.2');
        await game.tick();
        expect(game.speed).toBe(0.2);
        expect(client.fail('game speed 0')).toContain('from 0.02 to 3');
        client.run('game speed');
        expect(game.speed).toBe(1);
    });

    it('has players get going and stop as quickly as told, until told otherwise', () => {
        client.run('game acceleration 30');
        client.run('game braking 60');
        expect(game.world.handling).toEqual({ acceleration: 30, braking: 60 });
        expect(client.run('game acceleration')).toContain('as usual');
        expect(game.world.handling).toEqual({ braking: 60 });
    });

    it('has players walk as fast during attacks as told, until told otherwise', () => {
        client.run('game braking 60');
        client.run('game lightPace 0.8');
        client.run('game heavyPace 0.2');
        const attackPace = { light: 0.8, heavy: 0.2 };
        expect(game.world.handling).toEqual({ braking: 60, attackPace });
        client.run('game lightPace');
        expect(game.world.handling).toEqual({ braking: 60, attackPace: { heavy: 0.2 } });
        client.run('game heavyPace');
        expect(game.world.handling).toEqual({ braking: 60 });
    });

    it('lets enemies attack all at once, until told otherwise', () => {
        expect(client.run('game auction off')).toBe('The auction is off');
        expect(game.world.auction).toBe('off');
        expect(client.fail('game auction 3')).toContain('on or off');
        expect(client.fail('game speed off')).toContain('from 0.02 to 3');
        expect(client.run('game auction on')).toBe('The auction is on');
        expect(game.world.auction).toBeUndefined();
        client.run('game auction off');
        client.run('game auction');
        expect(game.world.auction).toBeUndefined();
    });

    it('gets buffs, another class and ready skills', () => {
        client.run('buff bless 3');
        expect(client.getActor().buffs['blessed']?.stacks).toBe(3);
        client.getActor().cooldowns = { anything: 5 };
        client.run('skill');
        expect(client.getActor().cooldowns).toEqual({});
        client.run('class ghost');
        expect(client.getActor()).toMatchObject({ kind: 'ghost' });
    });

    it('goes where they want, if anyone can be there', () => {
        client.run('tp 4 -5.5');
        expect(client.getActor().position).toEqual({ x: 4, y: -5.5 });
        expect(client.run('pos', { x: 1, y: 1 })).toBe('You: 4 -5.5, in the town\nPointer: 5 -4.5');
        expect(client.fail('tp 500 0')).toContain('Nobody can be there');
        expect(client.getActor().position).toEqual({ x: 4, y: -5.5 });
    });
});

describe('rifts', () => {
    it('open at any level in place of the last, and lead to the boss and home', () => {
        expect(client.fail('boss')).toContain('No rift is open');
        client.run('rift 2');
        const first = game.world.rift;
        expect(first?.level).toBe(2);
        expect(isInRift(client.getActor())).toBe(true);
        client.run('rift 3');
        expect(game.world.rift).not.toBe(first);
        expect(game.world.rift?.level).toBe(3);
        expect(monsters().filter(({ kind }) => kind === 'boss')).toHaveLength(1);

        client.run('boss');
        const boss = monsters().find(({ kind }) => kind === 'boss');
        const { x, y } = client.getActor().position;
        const distance = Math.hypot((boss?.position.x ?? 0) - x, (boss?.position.y ?? 0) - y);
        expect(distance).toBeGreaterThan(3);
        expect(distance).toBeLessThan(16);

        client.run('kill boss');
        expect(client.getActor().experience).toBe(1);
        client.run('home');
        expect(isInRift(client.getActor())).toBe(false);
        expect(game.world.rift?.level).toBe(3);
    });

    it('open in a place that is asked for, if there is such a place', () => {
        client.run('rift --in marsh');
        expect(game.world.rift?.tileset).toBe('marsh');
        client.run('rift 2 --in moor');
        expect([game.world.rift?.tileset, game.world.rift?.level]).toEqual(['moor', 2]);
        expect(client.fail('rift --in nowhere')).toContain('nowhere');
        client.run('rift');
        expect(game.world.rift?.tileset).toBe('marsh');
    });

    it('open in a mood that is asked for, in the place that has it, and say where that is', () => {
        for (const line of ['rift 2 --mood bright', 'rift 2 --in marsh --mood bright']) {
            expect(client.run(line)).toBe('You are in a new rift of level 2 in Bright Marsh');
            expect(game.world.rift).toMatchObject({ tileset: 'marsh', mood: 'bright' });
        }
        expect(client.fail('rift --in moor --mood bright')).toContain('moor has no mood');
        expect(client.fail('rift --mood gloomy')).toContain('gloomy');
        client.run('rift --in moor');
        expect(game.world.rift).not.toHaveProperty('mood');
    });

    it('open on a difficulty, and say so unless it is the usual one', () => {
        expect(client.run('rift 2 --in moor --difficulty grim')).toBe(
            'You are in a new rift of level 2 on Grim in moor',
        );
        expect(game.world.rift?.difficulty).toBe('grim');
        for (const line of ['rift 2 --in moor --difficulty mild', 'rift 2 --in moor'])
            expect(client.run(line)).toBe('You are in a new rift of level 2 in moor');
        expect(game.world.rift).not.toHaveProperty('difficulty');
        expect(client.fail('rift --difficulty worse')).toContain('worse');
    });
});

describe('gym', () => {
    it('takes one to the first place at their own level, or to what they ask for', () => {
        expect(client.run('gym')).toBe('You are in the gym of marsh, at level 1');
        expect(isInRift(client.getActor())).toBe(true);
        client.run('level 3');
        expect(client.run('gym moor')).toBe('You are in the gym of moor, at level 3');
        // Where one is already, unless told.
        expect(client.run('gym --level 2 --difficulty grim')).toBe(
            'You are in the gym of moor, at level 2 on Grim',
        );
        expect(game.world.rift).toMatchObject({ tileset: 'moor', level: 2, difficulty: 'grim' });
        expect(client.run('gym --difficulty mild')).toBe('You are in the gym of moor, at level 3');
        expect(game.world.rift).not.toHaveProperty('difficulty');
        expect(client.fail('gym nowhere')).toContain('nowhere');
        expect(client.fail('gym --level 4')).toContain('from 1 to 3');
    });

    it('is told anew when only its level changes, without walking again', async () => {
        client.run('gym');
        const actor = client.getActor();
        actor.position = { x: 1017, y: 1017 };
        for (let i = 0; i < 5; i++) await game.tick();
        client.run('gym --level 2');
        expect(actor.position).toEqual({ x: 1017, y: 1017 });
        for (let i = 0; i < 5; i++) await game.tick();
        const rifts = client.told.flatMap((one) => (one.type === 'rift' ? [one.rift?.level] : []));
        expect(rifts).toEqual([1, 2]);
    });

    it('brings back at once whom a command kills, and gives nothing for them', async () => {
        client.run('gym');
        const [wolf] = monsters();
        expect(client.run('kill all')).toBe('Killed 1 monster');
        await game.tick();
        expect(monsters()).toHaveLength(1);
        expect(monsters()[0]?.id).not.toBe(wolf?.id);
        expect(client.getActor().experience ?? 0).toBe(0);
        client.run('home');
        expect(isInRift(client.getActor())).toBe(false);
        client.run('rift 2');
        expect(game.world.rift).not.toHaveProperty('training');
    });
});

describe('kill', () => {
    it('reaches those in sight, a kind, or all, as if they had been fought', () => {
        client.run('spawn wolf --count 2', { x: 5, y: 0 });
        client.run('spawn mite', { x: 0, y: 5 });
        client.run('spawn dummy', { x: 0, y: -5 });
        expect(client.run('kill wolf')).toBe('Killed 2 monsters');
        client.run('tp -19 -19');
        expect(client.run('kill')).toBe('Killed 0 monsters');
        expect(client.run('kill all')).toMatch(/^Killed [456] monsters$/);
        // Nothing ever hurts the dummy.
        expect(monsters().filter(({ health }) => health > 0)).toMatchObject([{ kind: 'dummy' }]);
    });
});

describe('conga', () => {
    it('has a practice friend, whom using it again takes away', () => {
        const friends = () => game.world.actors.filter(({ kind }) => kind === 'practiceFriend');
        expect(client.run('friend', { x: 5, y: 0 })).toContain('Pal could use some healing');
        expect(friends()).toMatchObject([{ position: { x: 5, y: 0 } }]);
        client.run('friend');
        expect(friends()).toEqual([]);
    });

    it('invites everyone around who can dance, until it is used again', () => {
        expect(client.run('conga')).toContain('Nobody is around');
        client.run('spawn wolf rare', { x: 5, y: 0 });
        client.run('spawn wolf', { x: 0, y: 5 });
        client.run('spawn dummy', { x: 0, y: -5 });
        expect(client.run('conga')).toContain('Grim and 1 monster would like to dance');
        const dancing = () => monsters().filter(({ buffs }) => buffs['conga']);
        expect(dancing().map(({ kind }) => kind)).toEqual(['wolf', 'wolf']);
        client.run('conga');
        expect(dancing()).toEqual([]);
    });
});

describe('reset', () => {
    it('starts over around everyone, whose clients go on', async () => {
        const other = join(game);
        const ids = [client.getActor().id, other.getActor().id];
        for (let i = 0; i < 5; i++) await game.tick();
        const { tick } = game.world;
        for (const line of ['spawn wolf', 'rift 2', 'level 3', 'give cap']) client.run(line);
        expect(client.run('reset')).toContain('This is a new world\nNothing is saved here');
        expect(game.world.actors.map(({ id }) => id)).toEqual(ids);
        expect(game.world.rift).toBeNull();
        expect(game.world.tick).toBeGreaterThanOrEqual(tick);
        expect(client.getActor()).toMatchObject({ kind: 'hero', position: { x: 0, y: 0 } });
        expect(client.getActor().experience ?? 0).toBe(0);
        for (let i = 0; i < 5; i++) await game.tick();
        expect(game.world.tick).toBeGreaterThan(tick);
    });
});

it('tells in reports which commands were used since the world began', async () => {
    const { game, reports, client } = start();
    const report = () =>
        client.send({ type: 'report', note: '', image: 'data:image/jpeg;base64,/9j/', client: {} });
    report();
    client.run('spawn wolf');
    client.run('reset');
    await game.tick();
    client.run('god');
    client.fail('spwan wolf');
    report();
    expect(reports[0]?.commands).toBeUndefined();
    expect(reports[1]?.commands?.map(({ line }) => line)).toEqual(['reset', 'god']);
    expect(reports[1]?.commands?.at(-1)).toMatchObject({ player: client.getActor().id });
});

describe('branch', () => {
    it('is only there where builds can be switched', () => {
        expect(client.fail('branch main')).toContain('There is no command "branch"');
    });

    it('offers names, says that it builds, and passes on what went wrong', async () => {
        const switchTo = vi.fn((name: string | undefined) =>
            name === 'main'
                ? Promise.resolve('abc123 A commit')
                : Promise.reject(new CommandError("It doesn't build")),
        );
        const all = [{ name: 'main', committedAt: 1000 }, { name: 'rats' }];
        const builds = { list: () => Promise.resolve([...all]), switchTo };
        const { game, client } = start({ builds });
        const last = () => client.told.at(-1);
        await vi.waitFor(() => expect(last()).toEqual({ type: 'terminal', builds: all }));
        // Asking for the list also brings the suggestions up to date.
        all.unshift({ name: 'newest', committedAt: 2000 });
        client.type('branch');
        await vi.waitFor(() =>
            expect(last()).toMatchObject({
                lines: [
                    'Branches, the latest first:',
                    expect.stringMatching(/^newest {2}.*d ago$/) as string,
                    expect.stringMatching(/^main {4}/) as string,
                    'rats    branch',
                ],
            }),
        );
        expect(client.told).toContainEqual({ type: 'terminal', builds: all });
        const [first] = client.type('branch main');
        expect(first?.lines[0]).toContain('Building main');
        expect(first?.done).toBeUndefined();
        await vi.waitFor(() =>
            expect(last()).toMatchObject({ lines: ['Switching to abc123 A commit'], done: true }),
        );
        expect(switchTo).toHaveBeenCalledWith('main', { anyway: false });
        client.type('branch rats --anyway');
        await vi.waitFor(() =>
            expect(last()).toMatchObject({ lines: ["It doesn't build"], failed: true }),
        );
        // The slash is a habit from elsewhere.
        client.type('/reload');
        await vi.waitFor(() => expect(switchTo).toHaveBeenCalledTimes(3));
        expect(switchTo).toHaveBeenLastCalledWith(undefined, { anyway: false });
        game.announceRestart();
        expect(last()).toEqual({ type: 'restarting' });
    });
});

it('adds items to the collection and takes them out again', () => {
    const { items, collection } = collectionContent;
    const { client, game } = start({}, { ...content, items, collection });
    const { account = -1 } = client.getActor();
    const listKinds = () => game.world.accounts?.[account]?.collection.kinds;
    expect(client.run('collection unlock coat')).toBe('Added 1');
    expect(client.run('collection unlock coat')).toBe('Added 0');
    expect(listKinds()).toEqual(['coat']);
    client.run('collection unlock all');
    expect(listKinds()).toEqual(['coat', 'boots', 'irons', 'helmet', 'cap', 'crown']);
    expect(client.run('collection lock coat')).toBe('Took out 1');
    expect(listKinds()).not.toContain('coat');
    client.run('collection lock all');
    const { collection: left } = game.world.accounts?.[account] ?? {};
    expect(left).toEqual({ kinds: [], rewarded: [] });
    client.fail('collection unlock heirloom');
});

it('gives scrap and takes it, but never more than there is', () => {
    const { account = -1 } = client.getActor();
    expect(client.run('scrap 1000')).toBe('You have 1000 scrap');
    expect(client.run('scrap -300')).toBe('You have 700 scrap');
    expect(game.world.accounts?.[account]?.scrap).toBe(700);
    expect(client.run('scrap -5000')).toBe('You have 0 scrap');
    client.fail('scrap 0.5');
});
