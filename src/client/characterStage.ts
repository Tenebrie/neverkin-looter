import type { ListedCharacter } from '../net/protocol.ts';
import type { Gender, World } from '../sim/world.ts';
import { createWorld, populateRoom, spawnActor } from '../sim/world.ts';
import type { Content } from '../sim/content.ts';
import type { View } from './render/renderer.ts';
import { describeEntities } from './view/entityViews.ts';
import { createViewBuilder } from './view/viewBuilder.ts';

/** A character as they are shown while choosing one. */
export interface Figure {
    class: string;
    body?: string;
    gender?: Gender;
    /** What they wear. What the class starts with, if missing. */
    worn?: ListedCharacter['worn'];
}

export interface CharacterStage {
    /** What to draw at a time in seconds: the figure from close by, turned by this many radians. */
    view(figure: Figure, turn: number, time: number): View;
}

/** Where they stand in the town, with nothing between them and the camera, not even the washing. */
const PLACE = { x: 0, y: -0.4 };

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
            for (const actor of world.actors) actor.facing = Math.PI / 2 + turn;
            const drawn = viewBuilder.view(world.actors, PLACE, 0);
            return {
                ...{ ...drawn, time, entities, drops: [], rift: null },
                ...{ isInRift: false, isPortrait: true },
            };
        },
    };
}

function dressUp(
    world: World,
    content: Content,
    { class: ofClass, body, gender, worn }: Figure,
    id: number,
): void {
    // The server may be of another build than this page.
    const isKnown = content.classes?.[ofClass] && (body === undefined || content.bodies?.[body]);
    if (!isKnown) return;
    const actor = spawnActor(world, content, ofClass, PLACE, {
        ...{ id, ...(body !== undefined && { body }), ...(gender && { gender }) },
    });
    if (!worn || !actor.inventory) return;
    const items = worn.flatMap(({ kind, slots }, index) =>
        content.items?.[kind] ? slots.map((slot) => [slot, { id: index, kind }] as const) : [],
    );
    actor.inventory = { bag: [], worn: Object.fromEntries(items) };
}
