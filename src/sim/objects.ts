import type { Content } from './content.ts';
import type { Rift } from './rift.ts';
import type { Vec2 } from './world.ts';

/** Something that stands in the world and never moves. */
export interface PlacedObject {
    /** Key into `Content.objects`. */
    kind: string;
    position: Vec2;
}

/** What an object's code can see and do. */
export interface ObjectContext {
    readonly rift: Rift | null;
    openRift(): void;
    /** Closes it at once if nobody is inside. Otherwise it waits a moment. */
    closeRift(): void;
    /** Changes one's mind about closing it. */
    keepRift(): void;
    /** Takes the player into the rift, to where they left it. */
    enterRift(): void;
    /** Takes the player to the town. */
    goHome(): void;
}

export interface ObjectDef {
    /** The radius of the part that can't be walked through. */
    solid?: number;
    /** How far from its middle a player may be to use it. */
    reach?: number;
    /** What pressing the interaction key would do now. Undefined if nothing. */
    prompt?: (rift: Rift | null) => string | undefined;
    /** A player pressed the interaction key next to it. */
    interact?: (ctx: ObjectContext) => void;
    /** A player walked into its reach. */
    touch?: (ctx: ObjectContext) => void;
}

export function getObjectDef(content: Content, kind: string): ObjectDef {
    const def = content.objects?.[kind];
    if (!def) throw new Error(`Unknown object kind: ${kind}`);
    return def;
}

/** The closest object within its own reach that does what is asked for. */
export function findObjectInReach(
    content: Content,
    rift: Rift | null,
    { x, y }: Vec2,
    isWanted: (def: ObjectDef) => boolean,
): (PlacedObject & { def: ObjectDef }) | undefined {
    let best: (PlacedObject & { def: ObjectDef }) | undefined;
    let closest = Infinity;
    for (const object of [...(content.room.objects ?? []), ...(rift?.objects ?? [])]) {
        const def = getObjectDef(content, object.kind);
        if (def.reach === undefined || !isWanted(def)) continue;
        const distance = Math.hypot(object.position.x - x, object.position.y - y);
        if (distance > def.reach || distance >= closest) continue;
        best = { ...object, def };
        closest = distance;
    }
    return best;
}
