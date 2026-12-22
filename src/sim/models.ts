// The 3D things in the world, by name and colour. Only the renderer knows how to build them. The
// simulation ignores them. They are here so that one definition can describe everything.

/** What every model has. */
export interface Model {
    name: string;
    color: number;
    light?: ModelLight;
}

export interface ModelLight {
    color: number;
    intensity: number;
    range: number;
}

/** The body of an actor. */
export interface ActorModel extends Model {
    name: 'capsule' | 'dummy' | 'witch' | 'dryad' | 'spitter' | 'brute' | 'mender';
    height: number;
    /** Held out wide. */
    arms?: boolean;
}

/** What everything that stands still has. */
interface StillModelBase extends Model {
    /** Turned around the up axis, in radians, from the way it was made. */
    turn?: number;
}

/** Built by the renderer from simple shapes. */
export interface DrawnModel extends StillModelBase {
    name:
        | 'riftstone'
        | 'portal'
        | 'statue'
        | 'chest'
        | 'bonfire'
        | 'torch'
        | 'log'
        | 'tent'
        | 'stall'
        | 'crate'
        | 'lantern'
        | 'tree'
        | 'mushrooms'
        | 'pillar'
        | 'crystal'
        | 'rubble';
}

/**
 * Made elsewhere, such as in Blender, with its own colours. `color` is for what the renderer adds,
 * such as the flames of a fire.
 */
export interface FileModel extends StillModelBase {
    name: 'file';
    /** In `public/models`, without `.glb`. */
    file: string;
}

/** Sea that takes the place of the ground under it, as a rectangle around where it stands. */
export interface SeaModel extends StillModelBase {
    name: 'sea';
    width: number;
    depth: number;
}

/** Anything that stands still: props, and entities that aren't actors. */
export type StillModel = DrawnModel | FileModel | SeaModel;

/** Something worn, drawn on its wearer. Where it goes depends on the name. */
export interface WornModel extends Model {
    name: 'pointedHat' | 'saddlebags';
}
