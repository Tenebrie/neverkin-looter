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
    /** Where it comes in through a window: how wide and how long the oval is that lies on the floor in front of that. */
    window?: { width: number; length: number };
}

/** What the body of every actor has. */
interface ActorModelBase extends Model {
    /** Where its health bar goes, and how tall it is for anything that goes by that. */
    height: number;
}

/** A body that the renderer builds in one way only, whatever it belongs to. */
export interface PlainActorModel extends ActorModelBase {
    name:
        | 'capsule'
        | 'dummy'
        | 'witch'
        | 'witchMan'
        | 'witchEnby'
        | 'birdDancer'
        | 'birdHexdealer'
        | 'birdWarden'
        | 'humanWarden'
        | 'humanWardenMan'
        | 'humanWardenEnby'
        | 'witchDeer'
        | 'witchDeerMan'
        | 'witchDeerEnby'
        | 'dancer'
        | 'dancerMan'
        | 'dancerEnby'
        | 'dryad'
        | 'dryadMan'
        | 'dryadEnby'
        | 'honse'
        | 'browser'
        | 'doorbuster'
        | 'fountainDiva'
        | 'loudspeaker'
        | 'stray'
        | 'floorModel'
        | 'vendling'
        | 'brute'
        | 'mender'
        | 'dockworker'
        | 'rimeling'
        | 'unhugged'
        | 'waiter'
        | 'couple'
        | 'steamerTrunk'
        | 'footsteps';
    /** Held out wide. */
    arms?: boolean;
    /** Of a bird: those that look like a human's, instead of those of a raptor, whose colour fills them. */
    eyes?: 'lifelike';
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

/** A pufferfish on legs. `color` is that of its glowing spots, and of its health bar. */
export interface SpitterModel extends ActorModelBase {
    name: 'spitter';
    /** It has swallowed a ship's stove, which burns in its belly. */
    stove?: boolean;
}

/** The body of an actor. */
export type ActorModel = PlainActorModel | RatModel | SpitterModel;

/** What everything that stands still has. */
interface StillModelBase extends Model {
    /** Turned around the up axis, in radians, from the way it was made, as `Prop.turn` is. */
    turn?: number;
    /** How many times larger it is than it was made. */
    scale?: number;
}

/** Built by the renderer from simple shapes. */
export interface DrawnModel extends StillModelBase {
    name: 'portal' | 'statue' | 'tin';
}

/**
 * Made elsewhere, such as in Blender, with its own colours. `color` is for what the renderer adds,
 * such as the flames of a fire.
 */
export interface FileModel extends StillModelBase {
    name: 'file';
    /** In `public/models`, without `.glb`. */
    file: string;
    /** What shines of it, such as the glass of a lamp, takes `color` too. */
    tintsGlow?: boolean;
}

/** Someone who lives in the town, and stays where they work. */
export type TownspersonName =
    | 'clerk'
    | 'mechanic'
    | 'cook'
    | 'partsDealer'
    | 'gardener'
    | 'curioDealer'
    | 'tailor'
    | 'bartender'
    | 'gambler'
    | 'technician';

/** They look at whoever comes close, each player on their own screen. */
export interface TownspersonModel extends StillModelBase {
    name: 'townsperson';
    who: TownspersonName;
}

/** A rectangle on the ground, from wherever it belongs to. */
export interface GroundRect {
    readonly at: Readonly<{ x: number; y: number }>;
    /** Along x. */
    readonly width: number;
    /** Along y. */
    readonly depth: number;
}

/** What a frog sings in one tune, in semitones above the lowest note of the choir. */
export interface FrogPart {
    /** For someone on their way east, and for anyone who only stands there. */
    readonly there: number;
    /** For someone on their way back west. */
    readonly back: number;
}

/** A frog who sings. */
export interface FrogModel extends StillModelBase {
    name: 'frog';
    /** How low its voice is, in semitones above the lowest of them. The lower, the larger the frog. */
    voice: number;
    /** What it sings in each tune of the choir, which takes up the next one after every rift. */
    parts: readonly FrogPart[];
    /** Where somebody has to walk for it to sing, from where it sits. */
    hears: readonly GroundRect[];
}

/** Lives in the sea, and comes up for whoever stays a while. Each player has it to themselves. */
export interface ListenerModel extends StillModelBase {
    name: 'listener';
    /** Where somebody has to stay for it to come, from where it is. */
    waitsFor: GroundRect;
}

/** Anything that stands still: props, and entities that aren't actors. */
export type StillModel = DrawnModel | FileModel | TownspersonModel | FrogModel | ListenerModel;

/** Clothes that take the shape of whoever wears them. Several items may share one, in other colours. */
export type GarmentName =
    | 'capedBodice'
    | 'vest'
    | 'wiredVest'
    | 'longCoat'
    | 'apron'
    | 'splitSkirt'
    | 'patchworkSkirt'
    | 'trousers'
    | 'lacedBoots'
    | 'softBoots'
    | 'sneakers'
    | 'workGloves'
    | 'longGloves'
    | 'mittens'
    | 'gauntlets'
    | 'deckBelt'
    | 'ropeBelt'
    | 'emitterBelt'
    | 'pouchBelt'
    | 'flaskBelt'
    | 'waistcoat'
    | 'jacket'
    | 'smock'
    | 'gown'
    | 'sleeveGarters'
    | 'fingerlessGloves'
    | 'operaGloves'
    | 'paddedTrousers'
    | 'waders'
    | 'kneeSkirt'
    | 'hitchedSkirt'
    | 'shoes'
    | 'runners'
    | 'rubberBoots'
    | 'heels'
    | 'clogs'
    | 'climbingBoots'
    | 'hoofCovers'
    | 'hoofWraps'
    | 'hoofGuards'
    | 'hoofRibbons'
    | 'hoofSocks'
    | 'hoofSpikes'
    | 'panniers'
    | 'baskets'
    | 'portableBar'
    | 'cableSaddle'
    | 'ridingSaddle'
    | 'barding'
    | 'caparison'
    | 'starCaparison'
    | 'divingGloves'
    | 'uniformCoat'
    | 'starMantle'
    | 'divingSuit'
    | 'flightJacket'
    | 'stripedTrousers'
    | 'starSkirt'
    | 'jodhpurs'
    | 'lanternBelt'
    | 'weightBelt'
    | 'leadBoots'
    | 'signalSaddle'
    | 'tankSaddle'
    | 'weatherSaddle'
    | 'apronCoat'
    | 'quiltedCoat'
    | 'weldingGauntlets'
    | 'hiveSaddle'
    | 'featheredCoat'
    | 'sashBelt'
    | 'falconryGlove'
    | 'lacedKneeBoots'
    | 'hoofJesses'
    | 'falconPerch';

/** What goes on a head. */
export type HatName =
    | 'pointedHat'
    | 'headband'
    | 'crown'
    | 'peakedCap'
    | 'orrery'
    | 'divingHelmet'
    | 'aviatorGoggles'
    | 'flatCap'
    | 'souwester'
    | 'hardHat'
    | 'cyclingCap'
    | 'strawHat'
    | 'fascinator'
    | 'weldingMask'
    | 'veiledHat'
    | 'plumedHat';

/** Weapons that can be seen in the hands of whoever holds them. */
export const WEAPON_NAMES = [
    'sword',
    'sabre',
    'rapier',
    'swordcane',
    'overlock',
    'cleaver',
    'fence',
    'spear',
    'boathook',
    'handgun',
    'rivetGun',
    'ballastGun',
    'staff',
    'pylonStaff',
    'tarotDeck',
    'gildedArcana',
    'silverNeedle',
    'sailmakersNeedle',
] as const;
export type WeaponName = (typeof WEAPON_NAMES)[number];

/**
 * Something worn, drawn on its wearer. Where it goes depends on the name. A body without a way to
 * wear it shows nothing.
 */
export interface WornModel extends Model {
    name: HatName | 'saddlebags' | GarmentName | WeaponName;
    /** For hems, cuffs and patches. A darker `color` unless told. */
    trim?: number;
}
