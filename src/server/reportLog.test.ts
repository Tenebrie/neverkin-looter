import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account } from '../sim/accounts.ts';
import type { Content } from '../sim/content.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import type { IssueReport } from './game.ts';
import { getFormat, migrations } from './migrations/allMigrations.ts';
import { createReportLog, loadReportedWorld, nameReport } from './reportLog.ts';
import { createStatsLog } from './statsLog.ts';

const stats = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, skills: [] };
const content: Content = {
    room: { width: 20, height: 20 },
    actors: {
        hero: { ...stats, team: 'players' },
        wolf: { ...stats, team: 'monsters' },
    },
    skills: {},
};

/** The first bytes of a JPEG. */
const PICTURE = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const AT = new Date(2026, 11, 21, 14, 3, 9);

function createReport(): IssueReport {
    const world = createWorld(3);
    world.tick = 900;
    spawnActor(world, content, 'wolf', { x: 4, y: 4 });
    const hero = spawnActor(world, content, 'hero', { x: 1, y: 2 });
    const other = spawnActor(world, content, 'hero', { x: -1, y: 0 });
    hero.buffs = { forever: { stacks: 1, ticksLeft: Infinity, source: hero.id } };
    return {
        note: 'The wolf walked through a wall!',
        image: `data:image/jpeg;base64,${PICTURE.toString('base64')}`,
        client: { renderer: 'flat', errors: [{ at: '2026-12-21T12:03:08Z', message: 'oops' }] },
        player: { id: other.id, kind: 'hero' },
        tick: 900,
        events: [
            {
                tick: 899,
                event: { type: 'death', actor: 1, kind: 'wolf', position: { x: 4, y: 4 } },
            },
        ],
        world,
    };
}

let folder: string;
beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'entailorment-reports-'));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe('saving', () => {
    it('writes the picture, what is known and the world, and marks the stats', async () => {
        const statsLog = createStatsLog(join(folder, 'stats.jsonl'));
        const log = createReportLog(join(folder, 'reports'), statsLog.note, () => AT, 'abc1234');
        const report = createReport();
        const name = log.saveReport(report);

        expect(name).toBe('2026-12-21_14-03-09-the-wolf-walked-through-a');
        const saved = join(folder, 'reports', name ?? '');
        expect(readFileSync(join(saved, 'screenshot.jpg'))).toEqual(PICTURE);
        const about = JSON.parse(readFileSync(join(saved, 'report.json'), 'utf8')) as unknown;
        expect(about).toEqual({
            note: report.note,
            commit: 'abc1234',
            format: getFormat(migrations),
            player: report.player,
            tick: 900,
            client: report.client,
            events: report.events,
        });
        expect(loadReportedWorld(join(saved, 'world.json')).tick).toBe(900);
        await vi.waitFor(() => {
            const lines = readFileSync(join(folder, 'stats.jsonl'), 'utf8').trim().split('\n');
            const marks = lines.map((line) => JSON.parse(line) as Record<string, unknown>);
            expect(marks).toEqual([expect.objectContaining({ report: name, note: report.note })]);
        });
    });

    it('copies the world at once', () => {
        const log = createReportLog(folder, undefined, () => AT);
        const report = createReport();
        const name = log.saveReport(report) ?? '';
        report.world.tick = 901;
        expect(loadReportedWorld(join(folder, name)).tick).toBe(900);
    });

    it('numbers reports that would have the same name', () => {
        const log = createReportLog(folder, undefined, () => AT);
        const names = [0, 1, 2].map(() => log.saveReport(createReport()));
        expect(names.map((name) => name?.slice(-6))).toEqual(['ough-a', 'gh-a-2', 'gh-a-3']);
        for (const name of names)
            expect(existsSync(join(folder, name ?? '', 'world.json'))).toBe(true);
    });

    it('says so when it cannot write', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const log = createReportLog(join(folder, 'missing\0folder'), undefined, () => AT);
        expect(log.saveReport(createReport())).toBeUndefined();
        expect(warn).toHaveBeenCalledOnce();
        warn.mockRestore();
    });
});

describe('names', () => {
    it('take the first few words of the note, in local time', () => {
        expect(nameReport(AT, 'Boss stuck, in the WALL again and again')).toBe(
            '2026-12-21_14-03-09-boss-stuck-in-the-wall',
        );
        expect(nameReport(AT, 'Täysin rikki')).toBe('2026-12-21_14-03-09-täysin-rikki');
    });

    it('are only the time without words', () => {
        expect(nameReport(AT, '  ?! ')).toBe('2026-12-21_14-03-09');
    });

    it('stay short with long words', () => {
        const name = nameReport(AT, `${'a'.repeat(30)} ${'b'.repeat(30)}`);
        expect(name).toBe(`2026-12-21_14-03-09-${'a'.repeat(30)}-${'b'.repeat(9)}`);
    });
});

describe('loading', () => {
    it('reads the world back as it was, also what never runs out', () => {
        const log = createReportLog(folder, undefined, () => AT);
        const report = createReport();
        const name = log.saveReport(report) ?? '';
        const world = loadReportedWorld(join(folder, name, 'world.json'));
        const hero = world.actors.find(({ position }) => position.x === 1);
        expect(hero?.buffs.forever?.ticksLeft).toBe(Infinity);
        expect(world.rng).toEqual(report.world.rng);
    });

    it('works out which rifts were completed from what was open, in worlds from before', () => {
        const log = createReportLog(folder, undefined, () => AT);
        const report = createReport();
        Object.assign(report.world, { openRiftLevel: 4 });
        expect(
            loadReportedWorld(join(folder, log.saveReport(report) ?? '')).completedRiftLevel,
        ).toBe(3);
        Object.assign(report.world, { openRiftLevel: undefined, completedRiftLevel: 5 });
        expect(
            loadReportedWorld(join(folder, log.saveReport(report) ?? '')).completedRiftLevel,
        ).toBe(5);
    });

    it('keeps what items rolled and what their affixes remember, and loads items from before', () => {
        const log = createReportLog(folder, undefined, () => AT);
        const report = createReport();
        const state = { version: 2, affixes: { ofTheOpening: { hit: [4, 5] } } };
        const rolled = {
            id: 40,
            kind: 'gloves',
            level: 3,
            affixes: [{ id: 'honed', value: 2 }],
            name: 'Brine Grasp',
            state,
        };
        const old = { id: 41, kind: 'hat' };
        const [, hero] = report.world.actors;
        if (!hero) throw new Error('No hero');
        hero.inventory = { bag: [{ item: old, x: 0, y: 0, turns: 0 }], worn: { hands: rolled } };
        report.world.drops = [
            {
                id: 42,
                item: { id: 42, kind: 'boots' },
                position: hero.position,
                from: hero.position,
                droppedAt: 1,
            },
        ];
        const name = log.saveReport(report) ?? '';
        const world = loadReportedWorld(join(folder, name));
        const loaded = world.actors.find(({ id }) => id === hero.id);
        expect(loaded?.inventory).toEqual(hero.inventory);
        expect(world.drops).toEqual(report.world.drops);
    });

    it('keeps the uniques that were discovered and what lies unidentified, and loads worlds from before', () => {
        const log = createReportLog(folder, undefined, () => AT);
        const report = createReport();
        report.world.discovered = ['thermos', 'sporeCrown'];
        const lying = { position: { x: 1, y: 2 }, from: { x: 0, y: 0 }, droppedAt: 1 };
        report.world.drops = [
            { id: 43, item: { id: 43, kind: 'charm' }, ...lying, unidentified: { shape: ['#'] } },
        ];
        const world = loadReportedWorld(join(folder, log.saveReport(report) ?? ''));
        expect(world.discovered).toEqual(['thermos', 'sporeCrown']);
        expect(world.drops).toEqual(report.world.drops);

        // From before anything was discovered: nothing is.
        const before = createReport();
        delete before.world.discovered;
        const old = loadReportedWorld(join(folder, log.saveReport(before) ?? ''));
        expect(old.discovered).toBeUndefined();
    });

    it('gives accounts from before there was a collection an empty one', () => {
        const log = createReportLog(folder, undefined, () => AT);
        const report = createReport();
        const has = { locker: [], scrap: 7, shelves: {}, clothes: {}, paid: {} };
        report.world.accounts = { 3: has as unknown as Account };
        const world = loadReportedWorld(join(folder, log.saveReport(report) ?? ''));
        expect(world.accounts?.[3]).toEqual({ ...has, collection: { kinds: [], rewarded: [] } });
    });

    it('turns items that are gone into what they became', () => {
        const log = createReportLog(folder, undefined, () => AT);
        const report = createReport();
        const position = { x: 1, y: 1 };
        const drop = { id: 77, position, from: position, droppedAt: 0 };
        report.world.drops = [{ ...drop, item: { id: 77, kind: 'hatchet' } }];
        const world = loadReportedWorld(join(folder, log.saveReport(report) ?? ''));
        expect(world.drops.map(({ item }) => item.kind)).toEqual(['harbourCutlass']);
    });

    it('converts what items rolled in reports from before stats were in points, and only there', () => {
        const log = createReportLog(folder, undefined, () => AT);
        const report = createReport();
        const position = { x: 1, y: 1 };
        const item = { id: 78, kind: 'foil', level: 11, affixes: [{ id: 'poised', value: 18 }] };
        report.world.drops = [{ id: 78, position, from: position, droppedAt: 0, item }];
        const saved = join(folder, log.saveReport(report) ?? '');
        const load = () => loadReportedWorld(saved).drops[0]?.item.affixes?.[0]?.value;
        expect(load()).toBe(18);
        const about = join(saved, 'report.json');
        const { format, ...old } = JSON.parse(readFileSync(about, 'utf8')) as { format: number };
        expect(format).toBeGreaterThanOrEqual(5);
        writeFileSync(about, JSON.stringify(old));
        expect(load()).toBe(36);
    });

    it('puts the player who reported first, from the folder or its world', () => {
        const log = createReportLog(folder, undefined, () => AT);
        const report = createReport();
        const name = log.saveReport(report) ?? '';
        const ids = report.world.actors.map(({ id }) => id);
        expect(ids).toEqual([1, 2, 3]);
        for (const path of [join(folder, name), join(folder, name, 'world.json')]) {
            expect(loadReportedWorld(path).actors.map(({ id }) => id)).toEqual([3, 1, 2]);
        }
    });
});
