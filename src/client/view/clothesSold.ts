import type { Account } from '../../sim/accounts.ts';
import type { Content } from '../../sim/content.ts';
import type { AnyEntityDef } from '../../sim/entities.ts';
import { getTalk } from '../../sim/entities.ts';
import { getItemDef } from '../../sim/items.ts';
import type { WornView } from '../render/renderer.ts';

/** Where people who live in the town wear things. Their hands are busy. */
const PLACES = ['head', 'torso', 'waist', 'hands', 'legs', 'feet'];

/**
 * What a shopkeeper has on of what our player sold them: the last thing for each place, for as long as it
 * is on their shelf. Everyone has shelves of their own, so everyone sees them in what they sold themselves.
 */
export function getClothesSold(
    content: Content,
    def: AnyEntityDef,
    account: Pick<Account, 'shelves'> | undefined,
): WornView[] {
    const shops = getTalk(def)?.offers.flatMap((offer) =>
        'opens' in offer && offer.opens === 'shop' ? [offer.shop] : [],
    );
    const worn = new Map<string, WornView>();
    for (const shop of shops ?? [])
        for (const { item, from } of account?.shelves[shop] ?? []) {
            const { wornModel, wornOn } = getItemDef(content, item.kind);
            const slot = [wornOn].flat().find((place) => PLACES.includes(place));
            if (from === 'player' && wornModel && slot !== undefined)
                worn.set(slot, { ...wornModel, slot });
        }
    return [...worn.values()];
}
