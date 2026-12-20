// The 3D things in the world, by name and colour. Only the renderer knows how to build them. The
// simulation ignores them. They are here so that one definition can describe everything.

/** The body of an actor. */
export interface ActorModel {
    name: 'capsule' | 'dummy' | 'witch' | 'dryad' | 'spitter' | 'brute' | 'mender';
    color: number;
    height: number;
    light?: ModelLight;
    /** Held out wide. */
    arms?: boolean;
}

export interface ModelLight {
    color: number;
    intensity: number;
    range: number;
}
