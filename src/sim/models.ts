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

/** Anything that stands still: props, and entities that aren't actors. */
export interface StillModel extends Model {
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

/** Something worn, drawn on its wearer. Where it goes depends on the name. */
export interface WornModel extends Model {
    name: 'pointedHat' | 'saddlebags';
}
