import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ITEM_PICTURE_FOLDER } from '../client/itemPictures.ts';
import { fitsSlot, getItemDef } from '../sim/items.ts';
import { content } from './gameContent.ts';

it('gives every slot of every body the outline of something with a picture that it takes', () => {
    for (const [kind, actor] of Object.entries(content.actors)) {
        for (const slot of actor.body?.slots ?? []) {
            const where = `${kind} ${slot.name}`;
            expect(slot.silhouette, where).toBeDefined();
            const def = getItemDef(content, slot.silhouette ?? '');
            expect(fitsSlot(def, slot), where).toBe(true);
            expect(def.image?.seed, where).toBeDefined();
            expect(existsSync(`public/${ITEM_PICTURE_FOLDER}/${slot.silhouette}.webp`), where).toBe(
                true,
            );
        }
    }
});
