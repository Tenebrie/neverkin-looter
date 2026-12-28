import type { Content, SkillDef } from '../sim/content.ts';
import { collectKeywords } from './keywords.ts';
import { describeAffixes } from './terminal/affixTexts.ts';

/** Descriptions of pictures, which nobody reads as part of the game. */
const NOT_SHOWN = ['alt', 'look'];

/** Every text in a definition, however deep, with where it is. */
function listTexts(value: unknown, path: string, seen: Set<unknown>): [string, string][] {
    if (typeof value === 'string') return [[path, value]];
    if (typeof value !== 'object' || value === null || seen.has(value)) return [];
    seen.add(value);
    return Object.entries(value).flatMap(([key, part]: [string, unknown]) =>
        NOT_SHOWN.includes(key) ? [] : listTexts(part, `${path}.${key}`, seen),
    );
}

/**
 * Every text that content has for players, with where it is, for checking how they are written. Ids and icons are among
 * them, as they are texts as well. Skills say theirs with any values.
 */
export function listShownTexts(content: Content): [where: string, text: string][] {
    const anyValues = new Proxy<Record<string, number>>({}, { get: () => 2 });
    const skills: Readonly<Record<string, SkillDef>> = content.skills;
    return [
        ...listTexts(content, 'content', new Set()),
        ...Object.entries(skills).map(([id, skill]): [string, string] => [
            `skills.${id}`,
            skill.description?.(anyValues) ?? '',
        ]),
        ...Object.entries(describeAffixes(content)).map(([id, text]): [string, string] => [
            `affixes.${id}`,
            text,
        ]),
        ...collectKeywords(content).map(({ name, description }): [string, string] => [
            `keywords.${name}`,
            description,
        ]),
    ];
}
