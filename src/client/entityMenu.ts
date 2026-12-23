import type { AnyEntityDef, Offer, Screen } from '../sim/entities.ts';
import { getTalk } from '../sim/entities.ts';
import type { Rift } from '../sim/rift.ts';

/** What picking an entry does. The menu stays open for an answer. */
export type MenuAct =
    | { type: 'use'; choice: number }
    | { type: 'open'; screen: Exclude<Screen['opens'], 'shop'> }
    | { type: 'open'; screen: 'shop'; shop: string }
    | { type: 'answer'; text: string }
    | { type: 'leave' };

export interface MenuEntry {
    label: string;
    /** What else to know about it. */
    note?: string | undefined;
    act: MenuAct;
}

/** What an entity asks of whoever uses it. */
export interface EntityMenu {
    /** Who asks, and what they say. */
    speaker?: { name: string; says: string };
    entries: readonly MenuEntry[];
    /** Which entry pressing the interaction key twice takes. */
    usual: number;
}

function toAct(offer: Offer): MenuAct {
    if (!('opens' in offer)) return { type: 'answer', text: offer.answers };
    return offer.opens === 'shop'
        ? { type: 'open', screen: 'shop', shop: offer.shop }
        : { type: 'open', screen: offer.opens };
}

/**
 * What to ask before this is used now. `isDressedUp` is whether they have something on that our player sold
 * them, see `getClothesSold`. Undefined if using it needs no question.
 */
export function getEntityMenu(
    def: AnyEntityDef,
    {
        rift,
        openRiftLevel,
        isDressedUp = false,
    }: { rift: Rift | null; openRiftLevel: number; isDressedUp?: boolean },
): EntityMenu | undefined {
    const talk = getTalk(def);
    if (talk) {
        const { name, greeting, offers, showsOff } = talk;
        return {
            speaker: { name, says: (isDressedUp ? showsOff : undefined) ?? greeting },
            entries: [
                ...offers.map((offer) => ({ label: offer.label, act: toAct(offer) })),
                { label: 'Goodbye', act: { type: 'leave' } },
            ],
            usual: 0,
        };
    }
    const choices = def.choices?.(rift, openRiftLevel) ?? [];
    if (choices.length < 2) return undefined;
    return {
        entries: choices.map(({ value, label, note }) => ({
            ...{ label, note },
            act: { type: 'use', choice: value },
        })),
        usual: choices.length - 1,
    };
}
