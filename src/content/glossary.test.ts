import { expect, it } from 'vitest';
import { collectKeywords, getKeyword, getKeywords } from '../client/keywords.ts';
import { listBaseStats } from '../client/statText.ts';
import type { ItemDef, SkillDef } from '../sim/api.ts';
import { content } from './gameContent.ts';

it('names every keyword once, so that a word always explains the same thing', () => {
    const names = collectKeywords(content).map(({ name }) => name.toLowerCase());
    expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([]);
});

it('marks only keywords that exist', () => {
    const keywords = getKeywords(content);
    const skills: SkillDef[] = Object.values(content.skills);
    const texts = [
        ...collectKeywords(content).map(({ description }) => description),
        ...Object.values(content.items).flatMap(({ effect }) => effect ?? []),
        ...skills.flatMap((def) => def.description?.(def.values ?? {}) ?? []),
    ];
    const unknown = texts.flatMap((text) =>
        [...text.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)]
            .map(([, shown = '', name]) => name ?? shown)
            .filter((name) => !getKeyword(keywords, name)),
    );
    expect(unknown).toEqual([]);
});

it('has an explanation with an icon for every stat of a base item', () => {
    const keywords = getKeywords(content);
    const lacking = Object.values<ItemDef>(content.items).flatMap((def) => {
        const { main, second, third, others } = listBaseStats(content, def);
        return [main, second, third, ...others].flatMap((stat) =>
            stat && getKeyword(keywords, stat.name)?.icon === undefined ? [stat.name] : [],
        );
    });
    expect(lacking).toEqual([]);
});
