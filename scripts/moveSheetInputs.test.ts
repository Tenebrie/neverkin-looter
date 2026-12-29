import { describe, expect, it } from 'vitest';
import { DEFAULT_MOVE_SHEET, MOVE_SHEET_USAGE, parseMoveSheetArgs } from './moveSheetInputs.ts';

describe('parseMoveSheetArgs', () => {
    it('draws every move with every weapon on every body', () => {
        const { rows, out } = parseMoveSheetArgs([
            ...['slash,thrust', '--weapons', 'sword,spear', '--bodies', 'witch,dryad'],
        ]);
        expect(out).toBe(DEFAULT_MOVE_SHEET);
        expect(rows.map(({ label }) => label)).toHaveLength(8);
        expect(rows[0]).toMatchObject({
            ...{ label: 'slash with sword witch', body: 'witch', weapon: 'sword' },
            ...{ parts: [{ move: 'slash' }], isTransition: false },
        });
        expect(rows[0]?.moments).toContain(0);
    });

    it('takes a weapon in either hand', () => {
        const [both, left] = parseMoveSheetArgs([
            'slash',
            '--weapons',
            'sword+handgun,+sword',
        ]).rows.filter(({ body }) => body === 'witch');
        expect(both).toMatchObject({ weapon: 'sword', offWeapon: 'handgun' });
        expect(left).toMatchObject({ offWeapon: 'sword' });
        expect(left).not.toHaveProperty('weapon');
    });

    it('dresses everyone in what they are given, and in nothing unless told', () => {
        const [plain] = parseMoveSheetArgs(['slash']).rows;
        expect(plain).not.toHaveProperty('wears');
        const [dressed] = parseMoveSheetArgs(['slash', '--wears', 'gown,strawHat']).rows;
        expect(dressed).toMatchObject({ wears: ['gown', 'strawHat'] });
    });

    it('draws a move with either hand at once', () => {
        const args = ['overhead+powerShot', '--weapons', 'sword+handgun', '--bodies', 'witch'];
        expect(parseMoveSheetArgs(args).rows).toMatchObject([
            { parts: [{ move: 'overhead', left: 'powerShot' }] },
        ]);
        expect(() => parseMoveSheetArgs(['overhead+slosh'])).toThrow('There is no move slosh');
    });

    it('puts something before the move, which may be cut off', () => {
        const getParts = (from: string) =>
            parseMoveSheetArgs(['slash', '--from', from, '--bodies', 'witch']).rows[0]?.parts;
        expect(getParts('slash')).toMatchObject([{ move: 'slash', to: 1 }, { move: 'slash' }]);
        expect(getParts('kick:-0.2')).toMatchObject([{ move: 'kick', to: -0.2 }, {}]);
        expect(getParts('run')).toMatchObject([{ seconds: 1, isRunning: true }, {}]);
    });

    it('draws how a weapon is carried by whoever stands or runs', () => {
        const { rows } = parseMoveSheetArgs([
            'stand,run',
            '--weapons',
            'spear',
            '--bodies',
            'witch',
        ]);
        expect(rows.map(({ parts }) => parts)).toEqual([
            [{ seconds: 1 }],
            [{ seconds: 1, isRunning: true }],
        ]);
        expect(rows.every(({ isTransition }) => isTransition)).toBe(true);
    });

    it('draws moments that are evenly apart, for as long as those last', () => {
        const { rows } = parseMoveSheetArgs([
            ...['walk', '--every', '0.1', '--after', '1', '--bodies', 'witch'],
        ]);
        const { moments = [], parts = [], lasts } = rows[0] ?? {};
        const span = ((lasts?.windup ?? 0) + (lasts?.recovery ?? 0)) * 1.15;
        expect((moments[0] ?? 0) * span).toBeCloseTo(1);
        expect(((moments[1] ?? 0) - (moments[0] ?? 0)) * span).toBeCloseTo(0.1);
        expect(parts[0]).toMatchObject({ seconds: 1 + 0.1 * moments.length });
        expect(() => parseMoveSheetArgs(['walk', '--every', 'x'])).toThrow('Not two times');
    });

    it('says what is wrong instead of drawing someone who does nothing', () => {
        expect(() => parseMoveSheetArgs([])).toThrow(MOVE_SHEET_USAGE);
        expect(() => parseMoveSheetArgs(['slosh'])).toThrow('There is no move slosh');
        // What only monsters do is one.
        expect(parseMoveSheetArgs(['smash']).rows).toHaveLength(3);
        expect(() => parseMoveSheetArgs(['slash', '--weapons', 'wand'])).toThrow('no weapon wand');
        expect(() => parseMoveSheetArgs(['slash', '--from', 'slash:3'])).toThrow('Not a moment');
        expect(() => parseMoveSheetArgs(['slash', '--lasts', '1,0'])).toThrow('Not two times');
        // Another commit may have had others.
        expect(parseMoveSheetArgs(['slosh', '--commit', 'main']).commit).toBe('main');
    });
});
