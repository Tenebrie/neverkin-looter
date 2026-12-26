import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { places } from '../src/content/allPlaces.ts';
import { rooms } from '../src/content/allRooms.ts';
import { content } from '../src/content/gameContent.ts';
import type { RoomChange } from '../src/net/roomChanges.ts';
import { DRAWING_SPACE, isRoomName, toRoomPlan } from '../src/net/roomChanges.ts';
import { fromPlan, toPlan } from '../src/riftWorkshop/drawingPlan.ts';
import type { RoomPlan } from '../src/sim/roomPlan.ts';
import type { RoomSource } from './roomFiles.ts';
import { ALL_ROOMS, getPlacePath, getRoomPath, listObstacles, planRoomFiles } from './roomFiles.ts';

const root = resolve(import.meta.dirname, '..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
const names = Object.keys(rooms) as (keyof typeof rooms)[];

describe('the rooms of the game', () => {
    const source: RoomSource = { rooms, places, props: Object.keys(content.props ?? {}), read };

    it('are all in the list, under the names of their files', () => {
        const files = readdirSync(resolve(root, 'src/content/rooms'))
            .filter((file) => !file.endsWith('.test.ts'))
            .map((file) => file.replace(/\.ts$/, ''));
        expect([...names].sort()).toEqual(files.sort());
        for (const name of names) expect(isRoomName(name)).toBe(true);
        for (const place of Object.keys(places))
            expect(existsSync(resolve(root, getPlacePath(place)))).toBe(true);
    });

    it.each(names)('%s fits the workshop, and comes back as it was', async (name) => {
        const room: RoomPlan = rooms[name];
        for (const size of [room.plan.length, room.plan[0]?.length ?? 0])
            expect(size).toBeLessThanOrEqual(DRAWING_SPACE);
        const { plan } = toPlan(fromPlan(room), room.turns);
        const sent = toRoomPlan(JSON.parse(JSON.stringify(plan)));
        expect(sent).toEqual(room);
        if (!sent) return;
        // As if the code had it otherwise so far, so that it is written.
        const other: RoomPlan = { turns: 'fixed', plan: ['#++#', '#..#', '####'] };
        const now = { ...source, rooms: { ...rooms, [name]: other }, places: {} };
        const change: RoomChange = { type: 'room', room: name, from: other, to: sent };
        const path = getRoomPath(name);
        const text = read(path);
        const blank = text.replace(/plan: \[[^]*?\],\n/, 'plan: [],\n');
        const files = await planRoomFiles([change], {
            ...now,
            read: (asked) => (asked === path ? blank : read(asked)),
        });
        expect(files.get(path)).toBe(text);
        expect(files.size).toBe(1);
    });

    it('are left alone by changes that they already have', async () => {
        const name = names[0] ?? 'dryDock';
        const same: RoomChange = { type: 'room', room: name, from: rooms[name], to: rooms[name] };
        expect(await planRoomFiles([same], source)).toEqual(new Map());
    });

    it('can be made likelier in any place, whatever rules they have there', () => {
        for (const [place, { rooms: choices }] of Object.entries(places))
            for (const choice of choices) {
                const [name] =
                    Object.entries(rooms).find(
                        ([, plan]) => 'drawn' in choice && plan === choice.drawn,
                    ) ?? [];
                if (name === undefined) continue;
                const change: RoomChange = {
                    ...{ type: 'weight', place, room: name },
                    ...{ from: choice.weight, to: choice.weight + 1 },
                };
                expect(listObstacles([change], source), `${name} in ${place}`).toEqual([]);
            }
    });

    it('stand in places that offer all of their pieces', () => {
        for (const { rooms: choices, pieces } of Object.values(places)) {
            const offered = new Set<string>(pieces.map(({ piece }) => piece.prop));
            for (const prop of offered) expect(Object.keys(content.props ?? {})).toContain(prop);
            for (const choice of choices)
                if ('drawn' in choice) {
                    const { pieces: used = {} }: RoomPlan = choice.drawn;
                    for (const { prop } of Object.values(used)) expect(offered).toContain(prop);
                }
        }
    });
});

describe('writing rooms', () => {
    const yard: RoomPlan = {
        turns: 'any',
        plan: ['##++##', '#....#', '+....+', '+....+', '#....#', '##++##'],
    };
    const nook: RoomPlan = { turns: 'mirrored', plan: ['#++#', '#..#', '####'] };
    const pier: RoomPlan = {
        ...{ turns: 'any', plan: ['#++###', '#....#', '#.BB.#', '#.BB.#', '#....#', '######'] },
        pieces: { B: { prop: 'boat', fills: 'block', turn: Math.PI / 2 } },
    };
    const texts: Record<string, string> = {
        [ALL_ROOMS]: [
            `import { nook } from './rooms/nook.ts';`,
            `import { yard } from './rooms/yard.ts';`,
            `import type { RoomPlan } from '../sim/api.ts';`,
            '',
            '/** Every room. */',
            'export const rooms = {',
            '    nook,',
            '    yard,',
            '} satisfies Record<string, RoomPlan>;',
            '',
        ].join('\n'),
        [getPlacePath('cave')]: [
            `import { rooms } from '../allRooms.ts';`,
            '',
            'export const cave = {',
            '    rooms: [',
            '        // The middle of it all.',
            '        { drawn: rooms.yard, weight: 1 },',
            '        { drawn: rooms.nook, weight: 0.5 },',
            `        { rolled: 'box', weight: 1 },`,
            '    ],',
            '    boss: 1,',
            '} as const satisfies Thing;',
            '',
        ].join('\n'),
    };
    const layout = {
        path: 6,
        branches: [1, 2],
        loops: 0,
        fights: 3,
        room: [6, 9],
        end: 10,
    } as const;
    const source: RoomSource = {
        rooms: { nook, yard },
        places: {
            cave: {
                rooms: [
                    { drawn: yard, weight: 1 },
                    { drawn: nook, weight: 0.5 },
                    { rolled: 'box', weight: 1 },
                ],
                layout,
            },
        },
        props: ['boat'],
        read(path) {
            const text = texts[path];
            if (text === undefined) throw new Error(`Nobody should read ${path}`);
            return text;
        },
    };
    const added: RoomChange = { type: 'room', room: 'pier', from: null, to: pier };
    const weigh = (room: string, from: number | null, to: number | null): RoomChange => ({
        ...{ type: 'weight', place: 'cave', room, from, to },
    });

    it('adds a new one everywhere it belongs', async () => {
        const files = await planRoomFiles([added, weigh('pier', null, 2)], source);
        expect([...files.keys()]).toEqual([getRoomPath('pier'), ALL_ROOMS, getPlacePath('cave')]);
        expect(files.get(getRoomPath('pier'))).toBe(
            [
                `import { defineRoom } from '../defineRoom.ts';`,
                '',
                '/** Pier, from the rift workshop. */',
                'export const pier = defineRoom({',
                `    turns: 'any',`,
                `    plan: ['#++###', '#....#', '#.BB.#', '#.BB.#', '#....#', '######'],`,
                '    pieces: {',
                `        B: { prop: 'boat', fills: 'block', turn: Math.PI / 2 },`,
                '    },',
                '});',
                '',
            ].join('\n'),
        );
        expect(files.get(ALL_ROOMS)).toContain(
            `import { pier } from './rooms/pier.ts';\nimport { yard }`,
        );
        expect(files.get(ALL_ROOMS)).toContain('    nook,\n    pier,\n    yard,\n}');
        expect(files.get(getPlacePath('cave'))).toContain(
            'weight: 0.5 },\n        { drawn: rooms.pier, weight: 2 },\n        { rolled',
        );
    });

    it('changes what a place has, and leaves the rest as it is', async () => {
        const files = await planRoomFiles([weigh('nook', 0.5, null), weigh('yard', 1, 2)], source);
        const path = getPlacePath('cave');
        const expected = (texts[path] ?? '')
            .replace('        { drawn: rooms.nook, weight: 0.5 },\n', '')
            .replace('rooms.yard, weight: 1', 'rooms.yard, weight: 2');
        expect(files).toEqual(new Map([[path, expected]]));
    });

    const refusals: [string, RoomChange[], RegExp][] = [
        [
            'a door missing',
            [{ ...added, to: { turns: 'any', plan: ['###', '#.#', '###'] } }],
            /door/,
        ],
        [
            'a prop that isn’t there',
            [{ ...added, to: { ...pier, pieces: { B: { prop: 'cow', fills: 'block' } } } }],
            /no prop cow/,
        ],
        [
            'a place that isn’t there',
            [{ type: 'weight', place: 'moon', room: 'yard', from: null, to: 2 }],
            /no place moon/,
        ],
        ['a room that isn’t there', [weigh('pier', null, 1)], /no such room/],
        ['a name like another one', [{ ...added, room: 'Yard' }], /too much like yard/],
        [
            'a room that has changed since',
            [{ type: 'room', room: 'nook', from: yard, to: pier }],
            /has changed/,
        ],
        ['a new room that is there by now', [{ ...added, room: 'nook' }], /has changed/],
        ['a weight that has changed since', [weigh('yard', 3, 2)], /has changed/],
    ];
    it.each(refusals)('refuses %s, and all that came with it', async (_, changes, why) => {
        await expect(planRoomFiles([weigh('nook', 0.5, 2), ...changes], source)).rejects.toThrow(
            why,
        );
    });

    it('refuses to take out a room that a place can’t be without', async () => {
        const bare = { cave: { rooms: [{ drawn: yard, weight: 1 }], layout } };
        const change = weigh('yard', 1, null);
        await expect(planRoomFiles([change], { ...source, places: bare })).rejects.toThrow(
            /missing a room/,
        );
    });
});
