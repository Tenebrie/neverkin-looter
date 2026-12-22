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

/** What the body of every actor has. */
interface ActorModelBase extends Model {
    /** Where its health bar goes, and how tall it is for anything that goes by that. */
    height: number;
}

/** A body that the renderer builds in one way only, whatever it belongs to. */
export interface PlainActorModel extends ActorModelBase {
    name: 'capsule' | 'dummy' | 'witch' | 'dryad' | 'spitter' | 'brute' | 'mender';
    /** Held out wide. */
    arms?: boolean;
}

/**
 * A dock rat that the Bloom grows on. One model for every strain: they differ in size, fur and how
 * far the growth has spread. `color` is that of the growth's glow, and of its health bar.
 */
export interface RatModel extends ActorModelBase {
    name: 'rat';
    /** From the tip of its nose to its rump, in world units. Its tail is as long again. */
    length: number;
    fur: number;
    /** How far along its back the growth has spread, from its neck: 0 for none, 1 to its tail. */
    growth: number;
    /** Soft and swaying, or hardened into spines that it can raise. */
    growthKind: 'fronds' | 'quills';
}

/** The body of an actor. */
export type ActorModel = PlainActorModel | RatModel;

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

/** A chest, shut or with its lid up. */
export interface ChestModel extends StillModelBase {
    name: 'chest';
    open?: boolean;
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
export type StillModel = DrawnModel | ChestModel | FileModel | SeaModel;

/** Something worn, drawn on its wearer. Where it goes depends on the name. */
export interface WornModel extends Model {
    name: 'pointedHat' | 'saddlebags';
}
