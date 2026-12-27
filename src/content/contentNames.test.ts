import { readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { expect, it } from 'vitest';
import type { Content } from '../sim/api.ts';
import { findNames } from '../../tests/support/findNames.ts';
import { content as game } from './gameContent.ts';

// Content refers to other content by name. A wrong one would rarely be an error: nobody ever has a buff
// that doesn't exist, so asking for its stacks is always 0.

const content: Content = game;
const { skills, buffs = {}, actors, classes = {}, ties = {} } = content;

const CONFIG = resolve(import.meta.dirname, '../../tsconfig.json');
const RECORDS: Readonly<Record<string, object>> = {
    skills,
    buffs,
    ties,
    actors: { ...actors, ...classes },
};

/** Names in content that nothing has, as `file: name`. */
function findUnknown(changed?: ReadonlyMap<string, string>): string[] {
    const isContent = (path: string) =>
        path.startsWith(`${import.meta.dirname}/`) && !path.endsWith('.test.ts');
    const names = findNames(CONFIG, isContent, changed);
    // Or else this would pass by finding nothing.
    expect(names.length).toBeGreaterThan(150);
    return names
        .filter(({ record, name }) => !Object.hasOwn(RECORDS[record] ?? {}, name))
        .map(({ path, line, name }) => `${relative(import.meta.dirname, path)}:${line} ${name}`);
}

it('names only what there is, anywhere in content', () => {
    expect(findUnknown()).toEqual([]);
});

it('would notice a wrong name wherever one can be written', () => {
    const MISSPELT: readonly (readonly [file: string, right: string, wrong: string])[] = [
        ['classes/dancer.ts', "dizzyFrom: 'dizzy'", 'dizy'],
        ['classes/dancer.ts', 'opensAt: { pasDeDeux', 'pasDeDeu'],
        ['actors/brute.ts', "broken: 'broken'", 'brokn'],
        ['damageTypes.ts', "ailment: 'dazed'", 'dazd'],
        ['eliteModifiers.ts', 'ctx.self.buffs.frenzy', 'frenzi'],
        ['ribbons.ts', "gives: 'stitched'", 'stiched'],
        ['ribbons.ts', "skill: 'waltzCut'", 'waltzCu'],
        ['skills/pinningSpear.ts', "takeFrom(target, 'airborne')", 'airborn'],
        ['skills/pinningSpear.ts', "if ('airborne'", 'airbourne'],
        ['skills/splitApart.ts', 'buffs: { splinter', 'splintr'],
        ['skills/curtainCall.ts', "ctx.stacks['dressed']", 'dresed'],
        ['skills/glissade.ts', "self.give('glided')", 'glidd'],
        ['skills/glissade.ts', "ctx.tie('laid'", 'layd'],
        ['skills/glissade.ts', "skill: 'glideBack'", 'glideBak'],
    ];
    const changed = new Map<string, string>();
    for (const [file, right, wrong] of MISSPELT) {
        const path = join(import.meta.dirname, file);
        const text = changed.get(path) ?? readFileSync(path, 'utf8');
        expect(text, file).toContain(right);
        changed.set(path, text.replace(right, right.replace(/\w+(?=\W*$)/, wrong)));
    }
    const found = findUnknown(changed).map((place) => place.split(' ')[1]);
    expect(found.sort()).toEqual(MISSPELT.map(([, , wrong]) => wrong).sort());
});

it('has skills that only return to where a buff remembers', () => {
    const places = Object.values(skills).flatMap(({ carries }) =>
        carries?.by === 'return' ? [carries.to] : [],
    );
    expect(places).not.toEqual([]);
    expect(places.filter((buff) => !buffs[buff]?.remembersPlace)).toEqual([]);
});

it('has skills that are a variation of one other at most, with which they share its cooldown', () => {
    const listed = Object.values(skills).flatMap(({ variations = [] }) => variations);
    expect(listed.filter((name, index) => listed.indexOf(name) !== index)).toEqual([]);
});

it('has buffs that burst only into what can go on without its user', () => {
    const last = Object.values(buffs).flatMap(({ burstsInto, castsOnDeath }) =>
        [burstsInto, castsOnDeath].filter((name) => name !== undefined),
    );
    expect(last).not.toEqual([]);
    expect(last.filter((name) => !skills[name]?.outlivesUser)).toEqual([]);
});
