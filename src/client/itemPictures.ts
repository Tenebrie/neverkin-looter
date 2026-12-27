// Where the kept pictures of items are, which `npm run images -- --keep` puts there. The client
// serves `public/` as the site's root.
import type { ItemDef } from '../sim/items.ts';

/** The folder of the pictures, within `public/`, with one `<kind>.webp` for each item that has one. */
export const ITEM_PICTURE_FOLDER = 'images/items';

/**
 * The address of an item's picture, or nothing if it shows its icon. The style and seed are in it,
 * so that a picture kept again isn't taken from the browser's cache.
 */
export function getItemPictureUrl(kind: string, def: ItemDef): string | undefined {
    const { style, seed } = def.image ?? {};
    if (style === undefined || seed === undefined) return undefined;
    const drawn = typeof seed === 'number' ? seed : `pc${seed.pc}`;
    return `/${ITEM_PICTURE_FOLDER}/${kind}.webp?${style}-${drawn}`;
}
