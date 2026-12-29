import type { Content } from '../../sim/content.ts';
import type { Mood } from '../../sim/mood.ts';
import type { Rift } from '../../sim/rift.ts';
import type {
    ActorModel,
    FileModel,
    ModelLight,
    PlainActorModel,
    RatModel,
    StillModel,
    GarmentName,
    HatName,
    TownspersonModel,
    FrogModel,
    ListenerModel,
    TownspersonName,
    WeaponName,
    WornModel,
} from '../../sim/models.ts';
import type { Theme } from '../../sim/theme.ts';
import type { BodyCoat, BodyState, ElementLook, Pose, WornLook } from '../../sim/vfx.ts';
import type { Vec2 } from '../../sim/world.ts';
import type { LookName } from './mixes.ts';

export type {
    BodyCoat,
    ElementLook,
    ActorModel,
    FileModel,
    ModelLight,
    PlainActorModel,
    Pose,
    RatModel,
    StillModel,
    Theme,
    GarmentName,
    HatName,
    TownspersonModel,
    FrogModel,
    ListenerModel,
    TownspersonName,
    WeaponName,
    WornModel,
};

/** Everything the game needs from a renderer. Implementations only draw; they decide nothing. */
export interface Renderer {
    /** For diagnostics. */
    readonly name: string;
    render(view: View): void;
    /** Goes closer to whoever the camera follows, or further away again, by a part of the whole way. */
    zoom?(by: number): void;
    /** The ground position under a window position, as of the last rendered view. */
    screenToGround(screen: Vec2): Vec2;
    /** The window position of a point this high above the ground, as of the last rendered view. */
    toScreen(ground: Vec2, height: number): Vec2;
    /**
     * Where the body of an actor or another entity is on screen, in window pixels, as of the last rendered view: a rectangle
     * around all of it. Undefined if it wasn't drawn, or the renderer can't tell.
     */
    getScreenBounds(entityId: number): ScreenRect | undefined;
    /**
     * For each foot of an actor, whether it is on the ground, as of the last rendered view. Undefined if it
     * wasn't drawn, or without feet that can be told apart.
     */
    getFeetDown?(entityId: number): readonly boolean[] | undefined;
    /** How an actor's weapon sweeps, as of the last rendered view. Undefined if it doesn't. */
    getSweep?(entityId: number, isLeft: boolean, facing: number): SweepView | undefined;
    /** The next frame rendered, without what the page draws on top. */
    capture(): Promise<ImageBitmap>;
}

/** How a weapon sweeps: to the right if `way` is 1, and which way it points now from its user, in radians. */
export interface SweepView {
    way: 1 | -1;
    points: number | undefined;
}

/** A rectangle on screen, in window pixels. */
export interface ScreenRect {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

export type CreateRenderer = (host: HTMLElement, setup: RenderSetup) => Promise<Renderer>;

export interface RenderSetup {
    content: Content;
    /** Rain-wet decks, while their look is tried out. `?wet` in the address. */
    isWet?: boolean;
}

/** What to draw this frame. */
export interface View {
    /** Game time in seconds. Stands still while paused, and may jump. */
    time: number;
    /** The ground position the camera is centred on. */
    focus: Vec2;
    /** Looks at the focus from somewhere else than usual, as while choosing a character. */
    camera?: ViewCamera;
    /** The map of the rift. Both parts stay the same objects until there is another one. */
    rift: Pick<Rift, 'dungeon' | 'props' | 'tileset'> | null;
    /** Whether the focus is in the rift rather than in the town. */
    isInRift: boolean;
    /** What colours the picture leans towards. As they are if missing. */
    mood?: Mood | undefined;
    /** What the whole picture looks like because of what our player wears, see `WornVfx.look`. */
    wornLook?: WornLook | undefined;
    auras?: readonly AuraView[];
    /** All but the actors. */
    entities: readonly EntityView[];
    /** Items on the ground. Their names are on the page, not in the scene. */
    drops: readonly DropView[];
    actors: readonly ActorView[];
    areas: readonly AreaView[];
    effects: readonly EffectView[];
    /** The opponent our aim is locked on to, if any. */
    lockOn?: LockOnView;
    /** The share of the rift's light that is left, from 0 to 1. All of it if missing. */
    dimmed?: number | undefined;
    /** What has been knocked over in the rift, from the first on. All the rest still stands. */
    toppled?: readonly ToppledView[];
}

/** Something that stood around until somebody knocked it over, see `PropDef.topples`. */
export interface ToppledView {
    /** Which of the rift's props, by its place in the list. */
    prop: number;
    /** Where it stood. */
    position: Readonly<Vec2>;
    /** Which way it falls, in radians. */
    heading: number;
    /** How hard it was pushed, in metres per second. */
    speed: number;
    /** When, in ticks. */
    since: number;
    /** After how many seconds it hits the ground and breaks. */
    lands: number;
}

export interface ViewCamera {
    /** Where it is, from the focus, in world units. The second is its height. */
    from: readonly [x: number, height: number, y: number];
    /** How high above the focus it looks. */
    height: number;
}

/** A mark on the ground under the opponent our aim is locked on to. */
export interface LockOnView {
    position: Vec2;
    /** Of the one locked on to, in world units. */
    radius: number;
    /** Seconds since the lock began, in the same time as `View.time`. */
    age: number;
    /** Once the lock has ended, how far the mark has shrunk and faded, from 0 to 1. */
    fade?: number;
    /** Tells a friend from an enemy. */
    color: number;
}

/** How far the ring of a shatter reaches, in its radius. */
export const SHATTER_REACH = 3.2;

/** Every effect that several things share, and how many seconds it takes. 0 if it lasts as long as what causes it. */
export const EFFECT_SECONDS = {
    /** Gathering power during a wind-up. */
    charge: 0,
    // Skills taking effect.
    slash: 0.3,
    claw: 0.45,
    throw: 0.2,
    nova: 1.7,
    thrust: 0.2,
    lunge: 0.34,
    /** Flies for the first 0.35 s. */
    spear: 0.44,
    /** From the muzzle or the tip of a weapon to the end of its range. */
    thorn: 0.35,
    /** The same, as the standard projectile of what it is made of. */
    shot: 0.35,
    /** The same for each of many small ones. */
    pellets: 0.35,
    /** What all of those leave the weapon with. */
    muzzle: 0.4,
    /** Both hooves at once, over a circle whose middle is half its radius ahead. */
    kick: 0.4,
    shove: 0.4,
    /** A fan of spines. As long as `quillVolley`'s fly to the end of their range, which a test checks. */
    quills: 0.8,
    /** One spine after another. As long as `quillShot`'s fly, the same. */
    quillShot: 1.6,
    /** A ribbon that is swung. */
    lash: 0.5,
    needle: 0.32,
    glissade: 0.5,
    /** A whole dress falling open over the ground. */
    curtain: 1.3,
    /** One ribbon of it, gone in a ring. */
    unravel: 0.4,
    /** A small cut. */
    snip: 0.25,
    /** A ribbon flying from `origin` back into a dress. */
    homecoming: 0.45,
    /** The same, pulled so hard that it cuts. */
    ribbonSnap: 0.4,
    // Explosions.
    fire: 0.9,
    void: 0.7,
    // Smaller ones, for when there are many.
    burst: 0.7,
    /** Smaller still. */
    pop: 0.35,
    curse: 0.8,
    moonburst: 0.6,
    lightning: 0.9,
    /** Heals rather than hurts. */
    bloom: 1.2,
    starburst: 0.7,
    /** The same, all at once and from above. */
    sapStrike: 2.4,
    /** Around someone whom a hit healed instead. */
    mend: 0.7,
    /** Something flying from `origin` to `position`, where it lands when the effect ends. */
    orb: 0,
    /** The same along the ground: it drops out, bounces and rolls. */
    tin: 0,
    /** The same through the air. */
    tossedTin: 0,
    /** The same, but it lands early and waits there. */
    card: 0,
    /** One card from her hand to the end of its range, which has to last as long as those skills say. */
    thrownCard: 0.35,
    /** On the ground, until its owner picks it up. */
    lyingCard: 0,
    /** From `origin` back into her hand. */
    cardHome: 0.35,
    /** A fence of thorns around `position`, for as long as it stands. */
    brambles: 0,
    /** Life flowing from `position` to `origin`. */
    leech: 0,
    // Someone being hit, or dying. `facing` points away from the attacker.
    impact: 0.25,
    /** The same with a flash. */
    blow: 0.25,
    death: 0.6,
    /** As the Bloom leaves what it lived on. */
    spores: 1.2,
    /** A heavy blow on the ground, all around. */
    slam: 2.1,
    /** Something that goes off in the air, all around. */
    airburst: 2.1,
    /** Water that shoots up out of the ground. */
    geyser: 1.8,
    /** Sound that rolls out across its arc. */
    blare: 1,
    /** Thorny roots that burst out of the ground, and wither. */
    roots: 1.5,
    /** Someone vanishing, or appearing out of nowhere. */
    warp: 1.6,
    hearts: 1.8,
    /** A big heart that beats, and bursts into many. */
    heartBurst: 4,
    /** Something valuable that has just landed on the ground. */
    windfall: 0.9,
    /** Something nobody had seen before, revealed in someone's hands. */
    reveal: 1.8,
    /** A player reached a new level. */
    levelUp: 2.1,
    /** A resistance that took all of every hit breaks. */
    /** Its radius is the body that breaks, and its ring reaches `SHATTER_REACH` times as far. */
    shatter: 0.7,
    /** A hit slides off someone, all of it or a part. `facing` points away from the attacker. */
    evade: 0.55,
    /** Left behind by someone moving fast. `position` moves along with them for a while. */
    afterimage: 0.65,
    hooves: 0.55,
    /** Many hits at once, for as long as it is shown. */
    boxing: 0,
    /** A ribbon between `origin` and `position`, whose height is `height`. */
    ribbon: 0,
    /** An empty suit, dancing. */
    partner: 0,
    /** Between two who share hits, from `origin` to `position`, see `sharingNets.ts`. */
    netLine: 0,
    /** A hit that runs along one of those. */
    netPulse: 0.3,
    // On whoever has a buff. They stay at the same progress.
    wisps: 0,
    verdict: 0,
    moons: 0,
    pin: 0,
    spears: 0,
    drops: 0,
    sprouts: 0,
    regrowth: 0,
    stars: 0,
    spiral: 0,
    embers: 0,
    fumes: 0,
    twins: 0,
    static: 0,
    netStar: 0,
    halo: 0,
    stones: 0,
    bubble: 0,
    frost: 0,
    ice: 0,
    flames: 0,
    partyHat: 0,
    cardRing: 0,
    stuckCards: 0,
    glare: 0,
    lostAir: 0,
    // On whoever wears something that has it.
    lantern: 0,
    starSteps: 0,
    orbitingStar: 0,
};

export type SharedStyle = keyof typeof EFFECT_SECONDS;
/** Of a skill with an effect of its own, by its name. */
export type CustomStyle = `custom ${string}`;
export type EffectStyle = SharedStyle | CustomStyle;

export const getCustomStyle = (skill: string): CustomStyle => `custom ${skill}`;

/** As many as `quillVolley` shoots. */
export const QUILL_SPINES = 5;

/** As many as `quillShot` shoots, one after another. */
export const QUILL_SHOTS = 5;

/** How something flies: straight from where it is used to the end of its radius, unless a wall stops it before. */
export interface Flight {
    /** The part of its time that it takes to get there. */
    takes: number;
    /** How many fly side by side, over its arc. */
    abreast?: number;
    /** The parts of its time at which one sets off. */
    starts?: readonly number[];
    /** One of many pellets: all of a shot leave the weapon in one blast, and each is seen by itself where it hits. */
    isSmall?: boolean;
}

const SPINE_TAKES = EFFECT_SECONDS.quills / EFFECT_SECONDS.quillShot;

/**
 * The effects that fly. Those that are there at once only get shorter at a wall, and have all of their time to fade.
 * Those that are thrown fly from `origin` to `position`, over everything. All others end softly, see `FlightView`.
 */
export const EFFECT_FLIGHTS = {
    shot: { takes: 1 },
    pellets: { takes: 1, isSmall: true },
    thorn: { takes: 1 },
    thrownCard: { takes: 1 },
    spear: { takes: 0.8 },
    needle: 'atOnce',
    quills: { takes: 1, abreast: QUILL_SPINES },
    quillShot: {
        takes: SPINE_TAKES,
        starts: Array.from(
            { length: QUILL_SHOTS },
            (_, index) => (index / (QUILL_SHOTS - 1)) * (1 - SPINE_TAKES),
        ),
    },
    orb: 'thrown',
    card: 'thrown',
} as const satisfies Partial<Record<SharedStyle, Flight | 'atOnce' | 'thrown'>>;

type Flights = typeof EFFECT_FLIGHTS;
/** What has to show how it ends, rather than vanish. */
export type FlyingStyle = {
    [Style in keyof Flights]: Flights[Style] extends 'atOnce' ? never : Style;
}[keyof Flights];

export const isFlyingStyle = (style: EffectStyle): style is FlyingStyle =>
    style in EFFECT_FLIGHTS && EFFECT_FLIGHTS[style as keyof Flights] !== 'atOnce';

/** Whether it is one of many pellets, see `Flight.isSmall`. */
export const isSmallFlight = (style: string): boolean => {
    const flight = (EFFECT_FLIGHTS as Partial<Record<string, Flight | 'atOnce' | 'thrown'>>)[style];
    return typeof flight === 'object' && flight.isSmall === true;
};

/**
 * Seconds that what lasts as long as a buff or a skill takes to go once that is over, such as for flames to go out. All
 * others are gone at once.
 */
export const LEAVE_SECONDS: { readonly [Style in EffectStyle]?: number } = {
    flames: 0.7,
    frost: 0.6,
    ice: 0.9,
    static: 0.5,
    drops: 0.6,
    wisps: 0.8,
    regrowth: 0.7,
    stars: 0.35,
    spiral: 0.35,
    pin: 0.35,
    spears: 0.35,
    boxing: 0.25,
    embers: 0.5,
    fumes: 0.4,
    twins: 0.6,
    netStar: 0.6,
    netLine: 0.5,
    halo: 0.5,
    stones: 0.4,
    bubble: 0.35,
    glare: 0.6,
    lostAir: 0.5,
    lantern: 0.8,
    orbitingStar: 0.35,
};

/** Seconds that what flew is still there once it has ended, so that what it left behind can live out its time. */
export const END_SECONDS = 1.3;
/** Seconds that a body takes to go out that hit nobody. */
export const SPENT_SECONDS = 0.32;

/** One of those that fly in an effect. */
export interface FlightView {
    /** Tells them apart. The same from frame to frame. */
    index: number;
    /** In radians. */
    heading: number;
    /** How far it is along its way, from 0 to 1. */
    part: number;
    ended?: FlightEnd;
}

export interface FlightEnd {
    /** For how long. What is spent begins to go out on its way, so that it is gone at the end of it. */
    seconds: number;
    /** `spent` at the end of its range or if it was called off, and `landed` in whoever or whatever it hit. */
    how: 'spent' | 'landed';
    /**
     * Where, as a part of its way. That may be a little behind where it was last seen, as news of what it hit takes a
     * while.
     */
    part: number;
}

/** Something that happens over a moment. How it looks is up to the renderer. */
/** Both point away from whoever hit it. */
export interface RecoilView {
    /** How far from where it stands it is, in metres. */
    give: Vec2;
    /** How far it is thrown out of its pose, where 1 is a lot. */
    flinch: Vec2;
    /** How far its chest is bent away from a blow, where 1 is a lot, with its head and its arms coming after it. */
    fold?: Vec2;
    /** How far it is from its place as it trembles, in metres, as seen from the usual height. */
    tremble?: Vec2;
}

/** Whom an attack meets, by id, and how far from where it comes from they are, in metres. */
export interface Aim {
    at: number;
    away: number;
}

export interface EffectView {
    /** The same from frame to frame, and never reused. */
    id: number;
    style: EffectStyle;
    theme: Theme;
    /** Of the damage type it is made of. Without one, only the theme tells types apart. */
    look?: LookName;
    /** What it is really made of, if something else gives it its colours. What it leaves on the ground goes by that. */
    madeOf?: { look: LookName; theme: Theme };
    /** Something that flies or swings as part of a heavy attack, a hit of one, or the blast that its pellets leave the weapon with. */
    isHeavy?: boolean;
    /** The hit of a weapon itself, rather than of something that flew from it. */
    isMelee?: boolean;
    /** How strong the attack is that it shows, see `getAttackStrength`. As usual if missing. */
    strength?: number;
    position: Vec2;
    origin?: Vec2;
    facing: number;
    radius: number;
    /** Of whoever it is on, if anyone. */
    height?: number;
    /** How high up it begins, for what goes from `origin` to `position` in the air. As `height`, if missing. */
    originHeight?: number;
    /** Who does it, by id, if anyone. */
    user?: number;
    /** The slot of what it comes from, if something worn leaves it, see `Foot.slot`. */
    slot?: string;
    /** Whom it is on its way to, so that it comes to where their body is. */
    aim?: Aim;
    /** Whom it hit, by id, for what shows a hit. It is then where the attack met their body, and stays there. */
    struck?: number;
    /** How much of a hit shows, below 1 for one that hardly hurt a player, see `weighHit`. All of it if missing. */
    felt?: number;
    /** How many pellets it is the hit of. Without it, it is a whole hit. */
    pellets?: number;
    /** They do it with their left hand. */
    isLeft?: boolean;
    /** Whom it moves along with, by id, for what comes from the weapon in their hand. */
    follows?: number;
    /** The full angle, in radians. 0 for what goes straight ahead. */
    arc: number;
    /** How wide its lane is, in metres, if it hits all of one. Its arc is 0 then. */
    width?: number;
    /** For one of a bunch: how far to the right of its user its way is as it sets off, in metres. */
    aside?: number;
    /** What flies in it, for those that do, see `FlyingStyle`. Those that have been gone for a while are left out. */
    flights?: readonly FlightView[];
    /** The part of its radius from which on it is at its strongest, if any is. */
    edge?: number;
    /** From 0 to 1. */
    progress: number;
    /** How much is left of it once its cause is gone, from 1 to 0, see `LEAVE_SECONDS`. Undefined until then. */
    left?: number;
}

/** What lies on a body, how much of it there is, from 0 to 1, and in which colours. */
export interface CoatView {
    strength: number;
    theme: Theme;
}

/** An entity that isn't an actor. */
export interface EntityView {
    id: number;
    kind: string;
    position: Vec2;
    /** See `Prop.turn`. */
    turn?: number;
    model: StillModel;
    /** The pointer is on it, so it has an outline. */
    isPointedAt?: boolean;
    /** Where it looks, whatever else there is to see, if it can. */
    looksAt?: Vec2;
    /** What it wears instead of its own clothes, if it can. */
    worn?: readonly WornView[];
}

/** From a glint now and then to the tallest light. */
export type DropShine = 0 | 1 | 2 | 3;

export interface DropView {
    id: number;
    position: Vec2;
    /** Where it flew from, while `age` is below `DROP_SECONDS`. */
    from: Vec2;
    /** Seconds since it dropped. */
    age: number;
    /** Its rarity's. */
    color: number;
    /** How much light in its colour stands over it once it lands. */
    shine: DropShine;
    /** The pointer is on it, so it lights up. */
    isPointedAt?: boolean;
}

/** How long something takes to land when it drops. */
export const DROP_SECONDS = 0.55;

export interface DressView {
    /** How much of it is still worn, from 0 to 1. */
    worn: number;
    /** Whether it is the other one of the two that it can be. */
    isChanged: boolean;
}

export interface ActorView {
    /** For a dress that parts of can go. */
    dress?: DressView;
    /** What has become of its body, if anything has. */
    state?: BodyState;
    id: number;
    kind: string;
    model: ActorModel;
    /** Of the ground it covers, before `size`, in world units. 0 if missing. */
    radius?: number;
    position: Vec2;
    facing: number;
    /** From 0 (dead) to 1. */
    health?: number;
    /** Follows the health slowly, to show what changed. The same as the health by default. */
    healthGhost?: number;
    /** Its barrier, for those that have one, where 1 is where it settles. */
    barrier?: number;
    /** The part of a full health bar that is poisoned, and so kills a monster once its health is no more than that. */
    claimed?: number;
    /** A buff that fills up, such as static buildup, as a thin line under the health bar. */
    meter?: { value: number; color: number };
    /**
     * How much is left of what its class spends, such as sap, as another line there. It shows only along
     * with the other bars.
     */
    resource?: { value: number; color: number };
    /** How visible all of these are, from 0 to 1. Without it, they show whenever there is something to tell. */
    barsShown?: number;
    /** How strongly it is lit up by a hit, from 0 to 1. */
    flash?: number;
    /**
     * What its body does. `progress` goes from -1 to 0 before it takes effect, then to 1. `isLeft` is
     * set if it is the left hand's turn, for what either hand can do. `heading` is which way a dodge
     * goes, if that isn't where the body faces. `lasts` is how many seconds it takes before and after it
     * takes effect, for moves, which are smooth in time. `left` is what the left hand does at the same moment, if
     * both do something, and `name` is then the right one's.
     */
    pose?: {
        name: Pose;
        progress: number;
        isLeft?: boolean;
        left?: Pose;
        heading?: number;
        /** Whom it is meant for, by id, so that arms and weapons go where the body is. */
        aimsAt?: number;
        lasts?: { windup: number; recovery: number };
    };
    /** How a hit has just knocked it, only for the eye. */
    recoil?: RecoilView;
    /** How high it is above the ground, in world units. */
    lift?: number;
    /** Whose back it sits on, by id. */
    ridesOn?: number;
    /** Compared with others of its kind. */
    size?: number;
    /** A colour that sets it apart from others of its kind. */
    tint?: number;
    /** The colour of their health bar, where that isn't the one of their body or their `tint`. */
    barColor?: number;
    /** A colour that it glows with for now, such as when it burns, and how strongly, up to 1. */
    glow?: { color: number; strength: number };
    /** What its buffs have left on its body, see `BuffVfx.coat`. */
    coats?: Partial<Record<BodyCoat, CoatView>>;
    /** Holds its body as it is, such as when frozen. */
    still?: boolean;
    /** How much of it is gone, from above 0 to 1, for whoever isn't there any more and comes apart. */
    gone?: number;
    /** The colour of the ghosts of its body that it leaves behind, while it does. */
    ghost?: number;
    /** The colour of its outline, while the pointer is on it or the aim is locked on to it. */
    outline?: number;
    /** What it wears, drawn on its body. */
    worn?: readonly WornView[];
    /** What it shines with instead of the light of its model, see `WornVfx.light`. */
    light?: ModelLight;
}

/** Around whom the picture takes on a colour, see `WornVfx.aura`. */
export interface AuraView {
    /** Of whoever has it. */
    id: number;
    position: Vec2;
    radius: number;
    color: number;
}

/** Something worn, and the name of the slot it is in, or the first of them. */
export interface WornView extends WornModel {
    slot: string;
}

/** Ground that glows, in the shapes that areas have. */
export type AreaView = {
    position: Vec2;
    facing: number;
    /** How far it reaches. */
    radius: number;
    color: number;
    opacity: number;
} & AreaOutline;

/** The full angle of a slice of a circle, in radians, or how wide a lane is. */
export type AreaOutline = { arc: number; width?: undefined } | { width: number; arc?: undefined };
