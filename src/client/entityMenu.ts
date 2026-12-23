import type { AnyEntityDef, Offer, ScreenName } from '../sim/entities.ts';
import { getTalk } from '../sim/entities.ts';
import type { Rift } from '../sim/rift.ts';

/** What picking an entry does. An answer is said in the menu itself, which stays open for it. */
export type MenuAct =
    | { type: 'use'; choice: number }
    | { type: 'open'; screen: ScreenName }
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

const toAct = (offer: Offer): MenuAct =>
    'opens' in offer
        ? { type: 'open', screen: offer.opens }
        : { type: 'answer', text: offer.answers };

/** What to ask before this is used now. Undefined if using it needs no question. */
export function getEntityMenu(
    def: AnyEntityDef,
    { rift, openRiftLevel }: { rift: Rift | null; openRiftLevel: number },
): EntityMenu | undefined {
    const talk = getTalk(def);
    if (talk) {
        const { name, greeting, offers } = talk;
        return {
            speaker: { name, says: greeting },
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
