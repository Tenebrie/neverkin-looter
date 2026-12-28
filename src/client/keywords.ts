import { joinSentences } from '../sim/sentences.ts';
import type { Content } from '../sim/content.ts';
import type { IconPath } from '../sim/iconPath.ts';
import type { DamageType } from '../sim/stats.ts';
import { DAMAGE_TYPES, isHealingType } from '../sim/stats.ts';
import { createIcon, css, markAsValue } from './elements.ts';

// Words that tooltips mark, so that clicking one explains it, see `keywordStack.ts`. They come from
// the glossary, the damage types and named buffs, each with its own explanation.

/** A word that tooltips mark, and what clicking it explains. */
export interface Keyword {
    name: string;
    /** May name other keywords, which are marked in turn. */
    description: string;
    /** Shown before its name. */
    icon?: IconPath;
    color?: number;
    /** That of its icon where it stands for a stat, if not `color`. */
    iconColor?: number;
    onlyWhereMarked: boolean;
    /** Text writes it as any other word, see `GlossaryEntry.isPlainWord`. */
    isPlainWord?: boolean;
}

export interface Keywords {
    /** By name in lower case. */
    byName: ReadonlyMap<string, Keyword>;
    /** Finds those that text needn't mark, the longest first, so that phrases win over words. */
    pattern: RegExp | undefined;
}

/** A run of text, or a keyword in it as written there. */
export type TextPart = string | { text: string; keyword: string };

/** `[[word]]` or `[[shown text|word]]`. Brackets never occur in game text otherwise. */
const MARKUP = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;

/** The words that a text marks explicitly, by the keyword each asks for. */
export const listMarkedWords = (text: string): string[] =>
    [...text.matchAll(MARKUP)].map(([, shown = '', name]) => name ?? shown);

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** What the resistance to a type is called, by the type's name. */
export const getResistanceName = (typeName: string) => `${typeName} Resistance`;

/** The alignment and weak alignment of a type are keywords of their own, in its colour. */
export const getAlignmentName = (typeName: string) => `${typeName} Alignment`;
export const getWeakAlignmentName = (typeName: string) => `Weak ${typeName} Alignment`;

/** The status that hits of a type leave, as texts call it. Some types leave none. */
const findStatusName = (content: Content, type: DamageType): string | undefined => {
    const { ailment } = content.damageTypes?.[type] ?? {};
    return ailment && content.buffs?.[ailment]?.name;
};

/** What a type builds up, by the status that it leaves, such as `Bleeding Buildup` for physical. */
export function getBuildUpName(content: Content, type: DamageType): string {
    const status = findStatusName(content, type) ?? content.damageTypes?.[type]?.name ?? type;
    // Static's status is a buildup itself.
    return status.endsWith(' Buildup') ? status : `${status} Buildup`;
}

/** What a tag or a type is called where affixes ask for it, such as `Fire`. */
export function getAskedName(content: Content, tag: string): string {
    const name =
        content.itemTags?.[tag]?.name ?? content.damageTypes?.[tag as DamageType]?.name ?? tag;
    return `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}

/** What the affixes that ask for a tag are called together, such as `Fire modifiers`. */
export const getModifiersName = (content: Content, tag: string): string =>
    `${getAskedName(content, tag)} modifiers`;

/** Explains what every tag that an affix can give its item opens it to. */
function listModifierKeywords(content: Content): Keyword[] {
    const affixes = Object.values(content.affixes ?? {}).filter(({ shelved }) => !shelved);
    const given = affixes.flatMap(({ alters: { tags = [], weakType } = {} }) => [
        ...tags,
        ...(weakType === undefined ? [] : [weakType]),
    ]);
    return [...new Set(given)].map((tag): Keyword => {
        const asking = affixes.filter(({ rollsOn }) =>
            Object.values(rollsOn).some((rule) => rule !== 'any' && rule?.includes(tag)),
        );
        const names = [...new Set(asking.map(({ name }) => name))];
        const listed = [names.slice(0, -1).join(', '), ...names.slice(-1)].filter(Boolean);
        const name = getModifiersName(content, tag);
        const type = content.damageTypes?.[tag as DamageType];
        return {
            name,
            description:
                names.length > 0
                    ? `Affixes that only drop on such items: ${listed.join(' and ')}. Each also needs the right slot.`
                    : 'Affixes that only drop on such items. There are none yet.',
            ...(type?.icon !== undefined && { icon: type.icon }),
            ...(type && { color: type.theme.main }),
            onlyWhereMarked: true,
            isPlainWord: true,
        };
    });
}

/**
 * Every keyword, from the glossary first, then damage types, tags and buffs. The first of a name wins.
 */
export function collectKeywords(content: Content): Keyword[] {
    const fromGlossary = Object.values(content.glossary ?? {}).map(
        ({
            name,
            description,
            icon,
            theme,
            iconColor,
            onlyWhereMarked = false,
            isPlainWord = false,
        }): Keyword => ({
            name,
            description,
            ...(icon !== undefined && { icon }),
            ...(theme && { color: theme.main }),
            ...(iconColor !== undefined && { iconColor }),
            ...(isPlainWord && { isPlainWord }),
            onlyWhereMarked,
        }),
    );
    const named = new Set(Object.values(content.buffs ?? {}).map(({ name }) => name));
    const fromTypes = DAMAGE_TYPES.flatMap((type): Keyword[] => {
        const def = content.damageTypes?.[type];
        if (!def) return [];
        const left = findStatusName(content, type);
        const buildUp = getBuildUpName(content, type);
        const heals = isHealingType(type);
        const leaves = left
            ? `${heals ? 'It leaves' : 'Hits leave'} [[${left}]]`
            : 'It leaves nothing behind';
        const description = joinSentences(def.description, leaves);
        // What a type that heals does is unlike all others, so it says so itself.
        const healing = heals ? def.description : undefined;
        // It looks like the status that it is named after.
        const leftBuff = def.ailment && content.buffs?.[def.ailment];
        const leftLook = leftBuff
            ? {
                  ...(leftBuff.icon !== undefined && { icon: leftBuff.icon }),
                  ...(leftBuff.theme && { color: leftBuff.theme.main }),
              }
            : {};
        const look = { ...(def.icon !== undefined && { icon: def.icon }), color: def.theme.main };
        return [
            { name: def.name, description, ...look, onlyWhereMarked: false },
            // Nobody resists being healed.
            ...(heals
                ? []
                : [
                      {
                          name: getResistanceName(def.name),
                          description: `[[Resistance]] to [[${def.name}]] damage: takes its percentage off each such hit, and wears down by what it takes`,
                          ...look,
                          onlyWhereMarked: true,
                      },
                  ]),
            {
                name: getAlignmentName(def.name),
                description: joinSentences(
                    `An [[Alignment]] that makes its share of what you deal [[${def.name}]]`,
                    healing,
                ),
                ...look,
                onlyWhereMarked: true,
            },
            {
                name: getWeakAlignmentName(def.name),
                description: joinSentences(
                    `A [[Weak Alignment]] that deals [[${def.name}]], as far as your other alignment leaves room for it`,
                    healing,
                ),
                ...look,
                onlyWhereMarked: true,
            },
            // Those that fill a bar, such as Dazed's, are buffs that explain themselves.
            ...(left && !named.has(buildUp)
                ? [
                      {
                          name: buildUp,
                          description: `A [[Status Buildup]]: how much [[${left}]] your [[${def.name}]] ${heals ? 'healing leaves' : 'hits leave'}`,
                          ...leftLook,
                          onlyWhereMarked: true,
                      },
                  ]
                : []),
        ];
    });
    const fromBuffs = Object.values(content.buffs ?? {}).flatMap(
        ({ name, description, icon, theme, onlyWhereMarked = false }): Keyword[] =>
            name && description
                ? [
                      {
                          name,
                          description,
                          ...(icon !== undefined && { icon }),
                          ...(theme && { color: theme.main }),
                          onlyWhereMarked,
                      },
                  ]
                : [],
    );
    return [...fromGlossary, ...fromTypes, ...listModifierKeywords(content), ...fromBuffs];
}

const cache = new WeakMap<Content, Keywords>();

export function getKeywords(content: Content): Keywords {
    const cached = cache.get(content);
    if (cached) return cached;
    const byName = new Map<string, Keyword>();
    for (const keyword of collectKeywords(content)) {
        const key = keyword.name.toLowerCase();
        if (!byName.has(key)) byName.set(key, keyword);
    }
    const found = [...byName.values()]
        .filter(({ onlyWhereMarked }) => !onlyWhereMarked)
        .map(({ name }) => escape(name))
        .sort((a, b) => b.length - a.length);
    // Whole words only, also in their plural.
    const pattern =
        found.length > 0
            ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${found.join('|')})s?(?![\\p{L}\\p{N}])`, 'giu')
            : undefined;
    const keywords = { byName, pattern };
    cache.set(content, keywords);
    return keywords;
}

/** The keyword that a word in text stands for, also in its plural. */
export function getKeyword(keywords: Keywords, word: string): Keyword | undefined {
    const key = word.toLowerCase();
    return keywords.byName.get(key) ?? keywords.byName.get(key.replace(/s$/, ''));
}

/**
 * Text split into keywords and what lies between them. Marked ones always count, and others are
 * found by name. `except` is left plain, such as a keyword in its own explanation.
 */
export function findKeywords(text: string, keywords: Keywords, except?: string): TextPart[] {
    const parts: TextPart[] = [];
    const push = (part: TextPart) => {
        const last = parts.at(-1);
        if (typeof part === 'string' && typeof last === 'string')
            parts[parts.length - 1] = last + part;
        else if (part !== '') parts.push(part);
    };
    const isExcepted = (keyword: Keyword) =>
        except !== undefined && keyword.name.toLowerCase() === except.toLowerCase();
    const findByName = (plain: string) => {
        if (!keywords.pattern) return push(plain);
        let from = 0;
        for (const match of plain.matchAll(keywords.pattern)) {
            const keyword = getKeyword(keywords, match[0]);
            if (!keyword || isExcepted(keyword)) continue;
            push(plain.slice(from, match.index));
            push({ text: match[0], keyword: keyword.name });
            from = match.index + match[0].length;
        }
        push(plain.slice(from));
    };
    let from = 0;
    for (const match of text.matchAll(MARKUP)) {
        findByName(text.slice(from, match.index));
        const [, shown = '', name] = match;
        const keyword = getKeyword(keywords, name ?? shown);
        push(keyword && !isExcepted(keyword) ? { text: shown, keyword: keyword.name } : shown);
        from = match.index + match[0].length;
    }
    findByName(text.slice(from));
    return parts;
}

/** A word that opens its keyword's explanation when clicked. */
export function createKeywordElement(keyword: Keyword, text: string): HTMLElement {
    const element = document.createElement('span');
    element.className = 'keyword';
    element.dataset.keyword = keyword.name;
    element.textContent = text;
    if (keyword.color !== undefined) element.style.setProperty('--keyword', css(keyword.color));
    return element;
}

/**
 * A keyword that is only its icon, such as a resistance of a monster. Its explanation also says
 * `data-detail`, which is about the one it is on, and shows as soon as the pointer is on it.
 */
export function createKeywordTile(keyword: Keyword): HTMLElement {
    const element = createKeywordElement(keyword, '');
    element.dataset.peek = '';
    if (keyword.icon !== undefined) element.append(createIcon(keyword.icon));
    return element;
}

/**
 * Makes an element of its own explain a keyword as a tile does, such as a stat with its icon and value.
 * Unlike in a tile, what it says stays a text of its own, which edit mode can reword.
 */
export function explainOnHover(element: HTMLElement, keyword: Keyword, detail?: string): void {
    element.dataset.keyword = keyword.name;
    element.dataset.peek = '';
    if (detail !== undefined) element.dataset.detail = detail;
}

/**
 * A share that text marks with a keyword that has an icon, such as `[[150%|Attack damage]]`. It
 * reads as skill texts show what their values grow with: `(150% ⚔)`.
 */
const SHARE = /^\d+(?:\.\d+)?%$/;

/** A share and the icon of what it is a share of, in brackets, which opens that keyword. */
export function createShareElement(keyword: Keyword, share: string): HTMLElement {
    const element = createKeywordElement(keyword, `(${share}`);
    element.classList.add('scaling');
    markAsValue(element);
    if (keyword.icon !== undefined) {
        const icon = createIcon(keyword.icon);
        icon.classList.add('inline-icon');
        element.append(icon);
    }
    element.append(')');
    return element;
}

/** Splits numbers off into `b` elements, because they are what players compare. */
function appendNumbers(parent: HTMLElement, text: string): void {
    for (const part of text.split(/(\d+(?:\.\d+)?%?)/)) {
        if (!/^\d/.test(part)) {
            if (part !== '') parent.append(part);
            continue;
        }
        const number = document.createElement('b');
        number.textContent = part;
        parent.append(number);
    }
}

/** A keyword in a text, written as its name is, such as `Barrier` for `barrier`. Others stay. */
const writeAsNamed = (text: string, name: string): string =>
    text.toLowerCase().startsWith(name.toLowerCase()) ? name + text.slice(name.length) : text;

/** `*word*` stands out. */
const STRESSED = /\*([^*]+)\*/;

/** Appends text with its keywords marked, `asNamed` with the capitals of names wherever they stand. Between
 * asterisks, it is bold. */
export function appendKeywordText(
    parent: HTMLElement,
    text: string,
    keywords: Keywords,
    {
        except,
        boldNumbers = false,
        asNamed = false,
    }: { except?: string; boldNumbers?: boolean; asNamed?: boolean } = {},
): void {
    // Every second piece was between asterisks.
    const pieces = text.split(STRESSED);
    if (pieces.length > 1) {
        for (const [index, piece] of pieces.entries()) {
            const host = index % 2 === 1 ? document.createElement('b') : parent;
            appendKeywordText(host, piece, keywords, {
                ...(except !== undefined && { except }),
                boldNumbers: boldNumbers && host === parent,
                asNamed,
            });
            if (host !== parent) parent.append(host);
        }
        return;
    }
    for (const part of findKeywords(text, keywords, except)) {
        if (typeof part !== 'string') {
            const keyword = keywords.byName.get(part.keyword.toLowerCase());
            if (!keyword) continue;
            const isShare = keyword.icon !== undefined && SHARE.test(part.text);
            parent.append(
                isShare
                    ? createShareElement(keyword, part.text)
                    : createKeywordElement(
                          keyword,
                          asNamed && !keyword.isPlainWord
                              ? writeAsNamed(part.text, keyword.name)
                              : part.text,
                      ),
            );
        } else if (boldNumbers) appendNumbers(parent, part);
        else parent.append(part);
    }
}
