import { getSize, getTitle } from '../sim/actorStats.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef } from '../sim/content.ts';
import type { AnyEntityDef, Entity } from '../sim/entities.ts';
import { findUsable, getEntityDef, getPrompt, getTalk } from '../sim/entities.ts';
import { getOpenRift, isTraining } from '../sim/rift.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import type { Label } from './labels.ts';
import type { PlayedWorld } from './playedWorld.ts';
import type { Renderer, ScreenRect } from './render/renderer.ts';
import type { Frame } from './session.ts';

/** How far above a head its label is, in world units. */
const LABEL_GAP = 0.3;
/** How high above its gate the name of a pen hangs, in world units. */
const SIGN_HEIGHT = 1.6;

/** What it says above who or what is pointed at: a name, or what one would do there, unless the prompt says that. */
function getLabel(
    content: Content,
    { session }: PlayedWorld,
    player: Actor,
    { id, kind }: Entity,
): string {
    const { world } = session;
    const def: AnyEntityDef = getEntityDef(content, kind);
    const name = getTalk(def)?.name;
    if (name !== undefined) return name;
    if (def.isPlain) return '';
    if (findUsable(content, world, player)?.entity.id === id) return '';
    return getPrompt(def, getOpenRift(world)) ?? '';
}

/** Where the words of someone go: above them, or if they can't be seen, where they still can be read. */
function placeAbove(bounds: ScreenRect | undefined): Vec2 {
    const { innerWidth: width, innerHeight: height } = window;
    if (!bounds || bounds.left > bounds.right) return { x: width / 2, y: height * 0.7 };
    return {
        x: Math.max(180, Math.min(width - 180, (bounds.left + bounds.right) / 2)),
        y: Math.max(110, Math.min(height - 20, bounds.top - 6)),
    };
}

/** What it says above everyone and everything in this frame. `says` is what whoever one talks to says. */
export function listOverheadTexts(
    content: Content,
    renderer: Pick<Renderer, 'toScreen' | 'getScreenBounds'>,
    played: PlayedWorld,
    {
        player,
        shown,
        clickable,
        mount,
        says,
    }: {
        player: Actor;
        shown: Pick<Frame, 'actors' | 'plainEntities' | 'time'>;
        clickable: Entity | undefined;
        mount: Actor | undefined;
        says: string | undefined;
    },
): Label[] {
    const { remarks, asking } = played;
    const { world } = played.session;
    const pens = (isTraining(world, player) && world.rift?.training?.pens) || [];
    const talking = says === undefined ? undefined : asking;
    for (const [id, { until }] of remarks) if (until < shown.time) remarks.delete(id);
    const labelled = shown.plainEntities.filter(
        ({ id }) => id === clickable?.id || id === talking || remarks.has(id),
    );
    return [
        ...labelled.map((entity) => {
            const { id } = entity;
            return {
                id,
                // While they talk, it is in their menu.
                text: id === talking ? '' : getLabel(content, played, player, entity),
                says: id === talking ? says : remarks.get(id)?.text,
                isTalking: id === talking,
                at: placeAbove(renderer.getScreenBounds(id)),
            };
        }),
        ...(mount
            ? [
                  {
                      // No other label has it.
                      id: -mount.id,
                      text: player.ridesOn === mount.id ? 'Hop off' : 'Ride',
                      at: placeAbove(renderer.getScreenBounds(mount.id)),
                  },
              ]
            : []),
        ...pens.map(({ name, gate }, index) => ({
            id: `pen${index}`,
            text: name,
            at: renderer.toScreen(gate, SIGN_HEIGHT),
        })),
        ...shown.actors.flatMap((actor) => {
            const { id, position, label } = actor;
            // Those with a title have it at the top of the screen.
            if (label === undefined || getTitle(content, actor) !== undefined) return [];
            const height =
                (getActorDef(content, actor).model?.height ?? 0) * getSize(content, actor);
            return [{ id, text: label, at: renderer.toScreen(position, height + LABEL_GAP) }];
        }),
    ];
}
