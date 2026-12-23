import type { Account } from '../../sim/accounts.ts';
import type { Content } from '../../sim/content.ts';
import type { AnyEntityDef } from '../../sim/entities.ts';
import { getTalk } from '../../sim/entities.ts';
import { getItemDef } from '../../sim/items.ts';
import { getGarments } from '../../sim/merchantClothes.ts';
import type { WornView } from '../render/renderer.ts';

/**
 * What a shopkeeper has on of what our player sold them, see `merchantClothes.ts`. Everyone has shelves of their own, so everyone sees them in what they sold themselves.
 */
export function getClothesSold(
    content: Content,
    def: AnyEntityDef,
    account: Pick<Account, 'shelves' | 'clothes'> | undefined,
): WornView[] {
    const shops = getTalk(def)?.offers.flatMap((offer) =>
        'opens' in offer && offer.opens === 'shop' ? [offer.shop] : [],
    );
    if (!account) return [];
    return (shops ?? []).flatMap((shop) =>
        getGarments(content, account, shop).flatMap(({ place, item }) => {
            const { wornModel } = getItemDef(content, item.kind);
            return wornModel ? [{ ...wornModel, slot: place }] : [];
        }),
    );
}
