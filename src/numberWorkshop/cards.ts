import { appendKeywordText, getKeywords } from '../client/keywords.ts';
import { describeItem } from '../client/itemTooltip.ts';
import { showSkill } from '../client/skillTooltip.ts';
import { describeAffix } from '../client/statText.ts';
import { content as gameContent } from '../content/gameContent.ts';
import type { RolledAffix } from '../sim/items.ts';
import { getAffixDef, getRarity } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { listAllBodies } from '../sim/content.ts';
import type { Item } from '../sim/items.ts';
import { fitsSlot, getItemDef } from '../sim/items.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { listItemsWith } from '../workshop/previewPane.ts';
import type { Address } from '../workshop/workshopAddress.ts';
import { formatAddress, parseAddress } from '../workshop/workshopAddress.ts';
import { make } from '../workshopKit/pageParts.ts';
import type { Card } from './charts/chartParts.ts';
import { addTip } from './charts/chartParts.ts';

// What items, affixes and skills are, in the game's own words, wherever the page names one.

const content: Content = gameContent;

const linkTo = (change: Partial<Address>): string =>
    `/workshop${formatAddress({ ...parseAddress(''), ...change })}`;

const createTooltip = (): HTMLElement =>
    make('div', { className: 'tooltip item-tooltip', dataset: { keywords: '' } });

export function makeItemCard(item: Item): Card {
    const { level = 1, affixes = [], kind } = item;
    const rarity = getRarity(item);
    return {
        workshop: linkTo({
            ...{ view: 'items', id: kind, level, rarity },
            wanted: affixes.map(({ id }) => id),
        }),
        draw() {
            const def = getItemDef(content, kind);
            const bodies = listAllBodies(content);
            const body =
                bodies.find(({ slots }) => slots.some((slot) => fitsSlot(def, slot))) ?? bodies[0];
            const tooltip = createTooltip();
            tooltip.dataset.rarity = rarity;
            if (body) tooltip.append(describeItem(content, body, item, undefined));
            return tooltip;
        },
    };
}

/** A base without affixes. */
export const makeBaseCard = (kind: string, level: number): Card =>
    makeItemCard({ id: 1, kind, level });

/** An affix with what it rolled, or with a roll of choice. */
export const makeAffixCard = (affix: RolledAffix, level: number): Card => ({
    workshop: linkTo({ view: 'affixes', id: affix.id, level }),
    draw() {
        const def = getAffixDef(content, affix.id);
        const tooltip = createTooltip();
        const line = (className: string, text: string) => {
            const element = make('div', { className });
            appendKeywordText(element, text, getKeywords(content), { asNamed: true });
            tooltip.append(element);
        };
        line('name', def.name);
        line('kind', def.kind === 'prefix' ? 'Prefix' : 'Suffix');
        // Some say something about what they are on.
        const kind = listItemsWith(content, affix.id)[0]?.id;
        if (kind === undefined) return tooltip;
        const item = { id: 1, kind, level, affixes: [affix] };
        for (const { text } of describeAffix(content, item, affix)) line(`affix ${def.kind}`, text);
        if (def.details !== undefined) line('details', def.details);
        return tooltip;
    },
});

/** A skill as someone has it who has just started with a class. */
export const makeSkillCard = (kind: string, skill: string): Card => ({
    draw() {
        const tooltip = make('div', { className: 'tooltip', dataset: { keywords: '' } });
        const actor = spawnActor(createWorld(1), content, kind, { x: 0, y: 0 });
        showSkill(tooltip, content, actor, skill);
        return tooltip;
    },
});

/** A name that says what it is while the pointer is on it. */
export function makeKnownName(name: string, card: Card, rarity?: string): HTMLElement {
    const element = make('span', { className: 'known' }, name);
    if (rarity !== undefined) element.dataset.rarity = rarity;
    addTip(element, '', [], card);
    return element;
}
