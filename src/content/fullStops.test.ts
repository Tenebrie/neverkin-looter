import { expect, it } from 'vitest';
import { collectKeywords } from '../client/keywords.ts';
import type { SkillDef } from '../sim/content.ts';
import { content } from './gameContent.ts';

/** Descriptions of pictures, which nobody reads as part of the game. */
const NOT_SHOWN = ['alt', 'look'];

const isSingleSentence = (text: string): boolean => !/[.!?…]["’”)]?\s+\S/.test(text);
const endsWrong = (text: string): boolean =>
    /\s/.test(text) && isSingleSentence(text) && /[^.]\.$/.test(text);

/** Every text in a definition, however deep, with where it is. Skills say theirs with any values. */
function listTexts(value: unknown, path: string, seen: Set<unknown>): [string, string][] {
    if (typeof value === 'string') return [[path, value]];
    if (typeof value !== 'object' || value === null || seen.has(value)) return [];
    seen.add(value);
    return Object.entries(value).flatMap(([key, part]: [string, unknown]) =>
        NOT_SHOWN.includes(key) ? [] : listTexts(part, `${path}.${key}`, seen),
    );
}

it('ends no text that is a single sentence with a full stop', () => {
    const anyValues = new Proxy<Record<string, number>>({}, { get: () => 2 });
    const skills: Readonly<Record<string, SkillDef>> = content.skills;
    const texts = [
        ...listTexts(content, 'content', new Set()),
        ...Object.entries(skills).map(([id, skill]): [string, string] => [
            `skills.${id}`,
            skill.description?.(anyValues) ?? '',
        ]),
        ...collectKeywords(content).map(({ name, description }): [string, string] => [
            `keywords.${name}`,
            description,
        ]),
    ];
    expect(texts.length).toBeGreaterThan(500);
    expect(texts.filter(([, text]) => endsWrong(text))).toEqual([]);
});
