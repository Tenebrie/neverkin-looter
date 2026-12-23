import type { Account } from '../../sim/accounts.ts';
import type { Content } from '../../sim/content.ts';
import type { Entity } from '../../sim/entities.ts';
import type { EntityView } from '../render/renderer.ts';
import { getClothesSold } from './clothesSold.ts';

/**
 * The entities that aren't actors, as our player sees them, whose `account` it is. Where their models come
 * from is settled here, not in renderers.
 */
export function describeEntities(
    content: Content,
    plainEntities: readonly Entity[],
    { pointedAt, account }: { pointedAt?: number | undefined; account?: Account | undefined } = {},
): EntityView[] {
    return plainEntities.flatMap(({ id, kind, position, turn }) => {
        const def = content.entities?.[kind];
        const model = def?.model;
        const worn = def ? getClothesSold(content, def, account) : [];
        return model
            ? [
                  {
                      id,
                      kind,
                      position,
                      model,
                      ...(turn !== undefined && { turn }),
                      ...(id === pointedAt && { isPointedAt: true }),
                      ...(worn.length > 0 && { worn }),
                  },
              ]
            : [];
    });
}
