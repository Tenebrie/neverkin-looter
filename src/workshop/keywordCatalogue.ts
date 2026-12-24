import type { Keyword } from '../client/keywords.ts';
import { collectKeywords, findKeywords, getKeywords } from '../client/keywords.ts';
import type { Subject } from '../net/workshopChanges.ts';
import { getAffixName } from '../net/workshopChangeText.ts';
import type { Content } from '../sim/content.ts';
import type { DraftedContent } from './applyDraft.ts';
import { listLinesOf } from './applyDraft.ts';
import { listAffixes, listItems } from './catalogue.ts';
import { getTopValue } from './workshopState.ts';

// Which words texts explain, and which texts mention them.

/** What mentions a keyword: something that can be opened, or anything else by its name. */
export interface Mention {
    about?: Subject;
    name: string;
}

interface Text extends Mention {
    texts: readonly string[];
    /** The keyword that it is the explanation of, which doesn't mention itself. */
    except?: string;
}

/** Those that come from damage types and buffs, which explain themselves. */
export const listGivenKeywords = (content: Content): Keyword[] =>
    collectKeywords({ ...content, glossary: {} });

/** Every text in which players can click a keyword. */
function listTexts({ content, describeLines }: DraftedContent): Text[] {
    return [
        ...listAffixes(content).map(([id, affix]) => ({
            about: { type: 'affix', id } as const,
            name: getAffixName(affix),
            texts: listLinesOf(
                content,
                id,
                getTopValue(affix, affix.tiers[0]?.level ?? 1) ?? 0,
                ...([affix.tiers[0]?.level ?? 1, describeLines] as const),
            ).map(({ text }) => text),
        })),
        ...listItems(content).map(([id, { name, effect = '' }]) => ({
            ...{ about: { type: 'item', id } as const, name, texts: [effect] },
        })),
        ...Object.entries(content.glossary ?? {}).map(([id, { name, description }]) => ({
            ...{
                about: { type: 'keyword', id } as const,
                name,
                texts: [description],
                except: name,
            },
        })),
        ...listGivenKeywords(content).map(({ name, description }) => ({
            ...{ name, texts: [description], except: name },
        })),
        ...Object.entries(content.skills).map(([id, skill]) => ({
            name: `${skill.name ?? id} (skill)`,
            texts: [skill.description?.(skill.values ?? {}) ?? ''],
        })),
    ];
}

const known = new WeakMap<DraftedContent, ReadonlyMap<string, readonly Mention[]>>();

/** What mentions each keyword, by its name in lower case. Marked or not, as tooltips find them. */
export function listMentions(drafted: DraftedContent): ReadonlyMap<string, readonly Mention[]> {
    const found = known.get(drafted);
    if (found) return found;
    const keywords = getKeywords(drafted.content);
    const mentions = new Map<string, Mention[]>();
    for (const { texts, except, ...mention } of listTexts(drafted)) {
        const parts = texts.flatMap((text) => findKeywords(text, keywords, except));
        const names = parts.flatMap((part) =>
            typeof part === 'string' ? [] : [part.keyword.toLowerCase()],
        );
        for (const name of new Set(names))
            mentions.set(name, [...(mentions.get(name) ?? []), mention]);
    }
    known.set(drafted, mentions);
    return mentions;
}
