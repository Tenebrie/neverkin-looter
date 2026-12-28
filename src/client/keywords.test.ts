import { expect, it } from 'vitest';
import type { AffixDef } from '../sim/affixes.ts';
import type { Content, HealingTypeDef } from '../sim/content.ts';
import type { DamageType } from '../sim/stats.ts';
import { DAMAGE_TYPES } from '../sim/stats.ts';
import { content as game } from '../content/gameContent.ts';
import {
    collectKeywords,
    findKeywords,
    getBuildUpName,
    getKeyword,
    getKeywords,
} from './keywords.ts';
import { describeAffix } from './statText.ts';

const theme = { hot: 0, main: 0, deep: 0 };

const content: Content = {
    room: { width: 1, height: 1 },
    actors: {},
    skills: {},
    glossary: {
        criticalHit: { name: 'Critical hit', description: 'Hits harder.' },
        critical: { name: 'Critical', description: 'Very important.' },
        precision: { name: 'Precision', description: 'The chance of a critical hit.' },
    },
    buffs: {
        burning: { name: 'Burning', description: 'Losing health.' },
        tower: { name: 'The Tower', description: 'Explodes.' },
        death: { name: 'Death', description: 'Withers.', onlyWhereMarked: true },
        // Hidden, so nothing to explain.
        quiet: { description: 'Nobody sees this.' },
    },
    damageTypes: Object.fromEntries(
        DAMAGE_TYPES.map((type) => [
            type,
            {
                name: type.charAt(0).toUpperCase() + type.slice(1),
                theme,
                heals: 0,
                ...(type === 'fire' && { description: 'Hot.', ailment: 'burning' }),
            },
        ]),
    ) as Record<DamageType, HealingTypeDef>,
};
const keywords = getKeywords(content);

it('finds keywords by name, whatever the case, also in their plural', () => {
    expect(findKeywords('Two critical hits for some precision.', keywords)).toEqual([
        'Two ',
        { text: 'critical hits', keyword: 'Critical hit' },
        ' for some ',
        { text: 'precision', keyword: 'Precision' },
        '.',
    ]);
});

it('finds whole words only, the longest name first', () => {
    expect(findKeywords('A colder fire, and a critical mistake.', keywords)).toEqual([
        'A colder ',
        { text: 'fire', keyword: 'Fire' },
        ', and a ',
        { text: 'critical', keyword: 'Critical' },
        ' mistake.',
    ]);
    expect(findKeywords('Precisionist', keywords)).toEqual(['Precisionist']);
});

it('finds a keyword with an everyday meaning only where text marks it', () => {
    expect(findKeywords('Explodes on death.', keywords)).toEqual(['Explodes on death.']);
    expect(findKeywords('[[Death]] withers.', keywords)).toEqual([
        { text: 'Death', keyword: 'Death' },
        ' withers.',
    ]);
});

it('marks other text as a keyword where text says which, and leaves unknown words plain', () => {
    expect(findKeywords('[[Resists|precision]] [[nothing]]', keywords)).toEqual([
        { text: 'Resists', keyword: 'Precision' },
        ' nothing',
    ]);
});

it('leaves a keyword plain in its own explanation', () => {
    expect(findKeywords('Precision, not fire.', keywords, 'precision')).toEqual([
        'Precision, not ',
        { text: 'fire', keyword: 'Fire' },
        '.',
    ]);
});

it('explains a damage type with what it leaves, and named buffs with their descriptions', () => {
    const all = collectKeywords(content);
    expect(all.find(({ name }) => name === 'Fire')?.description).toBe(
        'Hot. Hits leave [[Burning]].',
    );
    expect(all.find(({ name }) => name === 'Cold')?.description).toBe('It leaves nothing behind');
    expect(all.map(({ name }) => name)).toContain('The Tower');
    expect(all.some(({ description }) => description === 'Nobody sees this.')).toBe(false);
});

it('explain what an affix that alters its item opens it to, by the affixes that ask for it', () => {
    const affix = (name: string, rest: Partial<AffixDef> = {}): AffixDef => ({
        ...{ name, kind: 'prefix', family: name, rollsOn: { hand: 'any' } },
        tiers: [{ level: 1, min: 1, max: 1 }],
        ...rest,
    });
    const content: Content = {
        ...{ room: { width: 1, height: 1 }, actors: {}, skills: {} },
        itemTags: { kind: { name: 'kind', description: 'Is kind.' } },
        affixes: {
            kindly: affix('Kindly', { alters: { tags: ['kind'] } }),
            burning: affix('Burning', { alters: { weakType: 'fire' } }),
            helping: affix('Helping', { rollsOn: { hand: ['kind'] } }),
            healing: affix('Healing', { rollsOn: { hand: ['other', 'kind'] } }),
            shelved: affix('Shelved', { rollsOn: { hand: ['kind'] }, shelved: true }),
        },
    };
    const read = (id: string) =>
        describeAffix(content, { id: 1, kind: '' }, { id, value: 1 }).map(({ text }) => text);
    expect(read('kindly')).toEqual(['Can have [[Kind|Kind modifiers]] modifiers']);
    expect(read('burning')).toEqual([
        '[[Weak fire Alignment]]',
        'Can have [[Fire|Fire modifiers]] modifiers',
    ]);
    const keywords = getKeywords(content);
    expect(getKeyword(keywords, 'Kind modifiers')?.description).toContain('Helping and Healing.');
    expect(getKeyword(keywords, 'Fire modifiers')?.description).toContain('none yet');
});

it('calls what a type builds up in one word, whatever its status is called', () => {
    expect(getBuildUpName(game, 'physical')).toBe('Bleed Buildup');
    expect(getBuildUpName(game, 'static')).toBe('Static Buildup');
});
