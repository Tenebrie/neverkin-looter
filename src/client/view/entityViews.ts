import type { Content } from '../../sim/content.ts';
import type { Entity } from '../../sim/entities.ts';
import type { EntityView } from '../render/renderer.ts';

/** The entities that aren't actors. Where their models come from is settled here, not in renderers. */
export function describeEntities(
    content: Content,
    plainEntities: readonly Entity[],
    pointedAt?: number,
): EntityView[] {
    return plainEntities.flatMap(({ id, kind, position, turn }) => {
        const model = content.entities?.[kind]?.model;
        return model
            ? [
                  {
                      id,
                      kind,
                      position,
                      model,
                      ...(turn !== undefined && { turn }),
                      ...(id === pointedAt && { isPointedAt: true }),
                  },
              ]
            : [];
    });
}
