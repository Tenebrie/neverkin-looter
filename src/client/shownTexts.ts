import type { Content } from '../sim/content.ts';
import { getActorDef, getSkillDef } from '../sim/content.ts';
import { fitsSlot } from '../sim/items.ts';
import { listChoosableSkills } from '../sim/skillChoice.ts';
import { getVariation, hasWeapon } from '../sim/skills.ts';
import { getVariations } from '../sim/skillVariations.ts';
import type { Actor } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { collectKeywords } from './keywords.ts';
import { getSkillText, getSkillTurns } from './skillTooltip.ts';
import { describeAffix } from './statText.ts';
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

/** Someone with each weapon that they could have at level 1, or with one from later on if there is no other of its kind. */
function holdEachWeapon(content: Content, actor: Actor): Actor[] {
    const slots = getActorDef(content, actor).body?.slots ?? [];
    const held = Object.entries(content.items ?? {})
        .filter(([, { weapon }]) => weapon !== undefined)
        .toSorted(([, a], [, b]) => (a.dropLevels?.from ?? 1) - (b.dropLevels?.from ?? 1))
        .flatMap(([kind, def]) => {
            const slot = slots.find((one) => fitsSlot(def, one));
            return slot ? [{ bag: [], worn: { [slot.name]: { id: 0, kind } } }] : [];
        });
    return [actor, ...held.map((inventory) => ({ ...actor, inventory }))];
}

/**
 * What the skills of every class say to someone who has just started, with the first weapon that fits. A skill that each
 * weapon makes something else of is there once, unless it is asked for with `everyWeapon`.
 */
function listSkillTexts(content: Content, everyWeapon: boolean): [string, string][] {
    const texts = new Map<string, string>();
    for (const kind of Object.keys(content.classes ?? {})) {
        const actor = spawnActor(createWorld(1), content, kind, { x: 0, y: 0 });
        const { recall } = getActorDef(content, actor);
        const listed = [...listChoosableSkills(content, actor), ...(recall ? [recall] : [])];
        for (const skill of listed)
            for (const one of everyWeapon ? getVariations(content, skill) : [skill]) {
                if (texts.has(one)) continue;
                const holder = holdEachWeapon(content, actor).find(
                    (other) =>
                        getVariation(content, other, skill) === one &&
                        hasWeapon(content, other, one),
                );
                const [turn] = getSkillTurns(content, holder ?? actor, one);
                if (!turn) continue;
                const parts = getSkillText(
                    getSkillDef(content, one),
                    ...([turn.values, turn.growth, turn.weapon] as const),
                );
                const text = parts.map((part) => (typeof part === 'string' ? part : part.value));
                texts.set(one, text.join(''));
            }
    }
    return [...texts].map(([id, text]) => [`skills.${id}`, text]);
}

/** What the implicits of items say, which are worked out from a value as affixes are. */
const listImplicitTexts = (content: Content): [string, string][] =>
    Object.entries(content.items ?? {}).flatMap(([kind, { implicit }]) =>
        implicit
            ? describeAffix(content, { id: 0, kind }, implicit).map(
                  ({ text }): [string, string] => [`implicits.${kind}`, text],
              )
            : [],
    );

/**
 * Every text that content has for players, with where it is, for checking how they are written. Ids and icons are among
 * them, as they are texts as well. Skills say theirs with the numbers of someone at level 1, see `listSkillTexts`.
 */
export function listShownTexts(
    content: Content,
    { everyWeapon = false }: { everyWeapon?: boolean } = {},
): [where: string, text: string][] {
    return [
        ...listTexts(content, 'content', new Set()),
        ...listSkillTexts(content, everyWeapon),
        ...listImplicitTexts(content),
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
