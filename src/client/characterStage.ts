import type { ListedCharacter } from '../net/protocol.ts';
import type { Gender, Vec2, World } from '../sim/world.ts';
import { createWorld, populateRoom, spawnActor } from '../sim/world.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef } from '../sim/content.ts';
import type { View, ViewCamera } from './render/renderer.ts';
import { describeEntities } from './view/entityViews.ts';
import { createViewBuilder } from './view/viewBuilder.ts';

/** A character as they are shown while choosing one. */
export interface Figure {
    class: string;
    body?: string;
    gender?: Gender;
    /** Whether they are only being created. */
    isNew: boolean;
    /** What they wear. What the class starts with, if missing. */
    worn?: ListedCharacter['worn'];
}

export interface CharacterStage {
    /** What to draw at a time in seconds: the figure from close by, turned by this many radians. */
    view(figure: Figure, turn: number, time: number): View;
}

/** Where someone stands in the town, and from where they are seen, however tall they are. */
interface Spot {
    at: Vec2;
    camera: ViewCamera;
}
/** At the tailor's, on the free end of the barge. */
const NEW: Spot = { at: { x: 3.7, y: 10.4 }, camera: { from: [5.1, 2, 5.1], height: 1.2 } };
/** On the square, with the way into the rift behind them. */
const READY: Spot = { at: { x: 0, y: -0.4 }, camera: { from: [0, 2, 7.2], height: 1.2 } };
/** How far they are turned away from the camera, in radians. */
const THREE_QUARTERS = -0.6;

/** The town with nobody in it but the character that a player looks at. Nothing happens there. */
export function createCharacterStage(content: Content): CharacterStage {
    const world = createWorld();
    populateRoom(world, content);
    const entities = describeEntities(content, world.plainEntities);
    const viewBuilder = createViewBuilder(content);
    let shown = '';
    /** Below 0, so that none is ever that of someone in the game. */
    let lastId = 0;

    return {
        view(figure, turn, time) {
            const wanted = JSON.stringify(figure);
            if (wanted !== shown) {
                shown = wanted;
                world.actors = [];
                dressUp(world, content, figure, --lastId);
            }
            const { at, camera } = figure.isNew ? NEW : READY;
            const [x, , y] = camera.from;
            for (const actor of world.actors)
                actor.facing = Math.atan2(y, x) + THREE_QUARTERS + turn;
            const drawn = viewBuilder.view(world.actors, at, 0);
            return {
                ...{ ...drawn, time, entities, drops: [], rift: null },
                ...{ isInRift: false, camera },
            };
        },
    };
}

function dressUp(
    world: World,
    content: Content,
    { class: ofClass, body, gender, worn, isNew }: Figure,
    id: number,
): void {
    // The server may be of another build than this page.
    const isKnown = content.classes?.[ofClass] && (body === undefined || content.bodies?.[body]);
    if (!isKnown) return;
    const actor = spawnActor(world, content, ofClass, (isNew ? NEW : READY).at, {
        ...{ id, ...(body !== undefined && { body }), ...(gender && { gender }) },
    });
    // Whole, as after their first tick in the game, which there is none of here.
    const { ties } = getActorDef(content, actor);
    if (ties) giveBuff(content, actor, ties.kept, actor.id, { stacks: ties.count });
    if (!worn || !actor.inventory) return;
    const items = worn.flatMap(({ kind, slots }, index) =>
        content.items?.[kind] ? slots.map((slot) => [slot, { id: index, kind }] as const) : [],
    );
    actor.inventory = { bag: [], worn: Object.fromEntries(items) };
}
