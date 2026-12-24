import { describe, expect, it } from 'vitest';
import type { SkillStrike } from '../../sim/strikes.ts';
import { CUES } from './cues.ts';
import { CELLS, findCell, findStrikeCue, getCellName, listLandingCues } from './strikeCells.ts';

const some = { candidates: ['a-1'] };
const none = { candidates: [] };
const general = { swing: some, hit: some, slam: some };

describe('the cue of a strike', () => {
    it('is that of its cell, or of the closest material, or the one for any', () => {
        const hit = (cues: object, material: 'blade' | 'point' | 'hoof' | undefined) =>
            findStrikeCue({ ...general, ...cues }, { moment: 'hit', material });
        const both = { bladeHit: some, pointHit: some };
        expect(hit(both, 'point')).toBe('pointHit');
        expect(hit({ bladeHit: some }, 'point')).toBe('bladeHit');
        expect(hit({ bladeHit: some }, 'hoof')).toBe('hit');
        expect(hit({ bladeSwing: some, bladeSlam: some }, 'blade')).toBe('hit');
        expect(hit(both, undefined)).toBe('hit');
        // One that lost its sounds is like one that never had any.
        expect(hit({ pointHit: none, bladeHit: some }, 'point')).toBe('bladeHit');
        expect(hit({ pointHit: none, bladeHit: none }, 'point')).toBe('hit');
    });

    it('has sounds in the game for every moment and material', () => {
        expect(CELLS).toHaveLength(3 * 7);
        for (const cell of CELLS)
            expect(CUES[findStrikeCue(CUES, cell)].candidates, getCellName(cell)).not.toEqual([]);
    });
});

it('names every cell differently, and finds it by that name', () => {
    expect(new Set(CELLS.map(getCellName)).size).toBe(CELLS.length);
    for (const cell of CELLS) expect(findCell(getCellName(cell))).toEqual(cell);
    expect(findCell('hoofSlam')).toEqual({ moment: 'slam', material: 'hoof' });
    expect(findCell('hoofWood')).toBeUndefined();
});

it('hears a critical hit instead of an ordinary one, and along with a heavy one', () => {
    const list = (lands: 'hit' | 'slam', isCritical: boolean) =>
        listLandingCues(general, { lands, material: 'blade' }, isCritical);
    expect(list('hit', false)).toEqual(['hit']);
    expect(list('hit', true)).toEqual(['critical']);
    expect(list('slam', true)).toEqual(['critical', 'slam']);
});

it('lets a skill say only what makes sense, when it compiles', () => {
    const strikes: SkillStrike[] = [{ material: 'hoof' }, { lands: 'slam' }];
    // @ts-expect-error What it hits with never sounds like a swing.
    strikes.push({ material: 'hoof', lands: 'swing' });
    // @ts-expect-error Then there is nothing to say.
    strikes.push({});
    // @ts-expect-error There is no such material.
    strikes.push({ material: 'wool' });
    expect(strikes).toHaveLength(5);
});
