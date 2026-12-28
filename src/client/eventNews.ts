import { getItemName } from '../sim/affixes.ts';
import { TICK_RATE } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import { getItemDef } from '../sim/items.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import type { createCollectionPanel } from './collectionPanel.ts';
import type { createHud } from './hud.ts';
import type { InventoryPanel } from './inventoryPanel.ts';
import type { createLevelBanner } from './levelBanner.ts';
import type { PlayedWorld } from './playedWorld.ts';
import type { Frame } from './session.ts';

const REMARK_TICKS = 4 * TICK_RATE;

/** Tells the player what the events of a frame mean for them, outside of the picture. */
export function tellNews(
    content: Content,
    { remarks, staring }: PlayedWorld,
    player: Actor,
    { events, time }: Pick<Frame, 'events' | 'time'>,
    {
        hud,
        inventory,
        levelBanner,
        collectionPanel,
    }: {
        hud: Pick<ReturnType<typeof createHud>, 'say' | 'announceDiscovery'>;
        inventory: Pick<InventoryPanel, 'flash'>;
        levelBanner: Pick<ReturnType<typeof createLevelBanner>, 'announce'>;
        collectionPanel: Pick<ReturnType<typeof createCollectionPanel>, 'celebrate'>;
    },
): void {
    for (const event of events)
        if (event.type === 'discovery') hud.announceDiscovery(getItemDef(content, event.kind).name);
        else if (event.type === 'betWon') inventory.flash(event.item, event.rarity);
        else if (event.type === 'craft') inventory.flash(event.item, 'memento');
        else if (event.type === 'stare') {
            const { entity, actor, ticks, says } = event;
            staring.set(entity, { actor, until: time + ticks });
            if (says !== undefined) remarks.set(entity, { text: says, until: time + REMARK_TICKS });
        } else if (event.type === 'grab') {
            remarks.set(event.keeper, { text: event.says, until: time + REMARK_TICKS });
            if (event.actor !== player.id) continue;
            const { name } = getItemName(content, event.item);
            hud.say(`${name} is on their shelf now, for ${event.price} scrap`);
        } else if (event.type === 'levelUp' && event.actor === player.id)
            levelBanner.announce(player, event.from, event.level);
        else if (event.type === 'outfitFinished' && event.actor === player.id)
            collectionPanel.celebrate(event.outfit);
}

/** Where everyone in town looks who looks at a player now, by their id. */
export function findStares(
    { staring }: PlayedWorld,
    { actors, time }: Pick<Frame, 'actors' | 'time'>,
): Map<number, Vec2> {
    for (const [id, { until }] of staring) if (until < time) staring.delete(id);
    return new Map(
        [...staring].flatMap(([id, { actor }]) => {
            const at = actors.find((one) => one.id === actor)?.position;
            return at ? [[id, at] as const] : [];
        }),
    );
}
