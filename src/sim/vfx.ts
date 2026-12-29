// What skills, buffs and entities cause on screen, by name. The colours come from their theme. Only
// the renderer knows what it looks like. The simulation ignores it. It is here so that one definition can describe everything.

import type { ModelLight } from './models.ts';
import type { BuffName } from './names.ts';
import type { SkillStrike } from './strikes.ts';
import type { Theme } from './theme.ts';
import type { Actor, Vec2 } from './world.ts';

/**
 * What anyone with two arms can do, on any body. Each is data in a file of its own, in a folder by kind in
 * `src/client/render/three/moves`, and a name without data doesn't compile. Every melee weapon does all
 * melee moves, and every ranged one all ranged moves. `free` ones work with anything in the hands, or
 * nothing, and are for skills that don't use the weapon.
 */
export const MOVES = {
    melee: [
        'thrust',
        'slash',
        'backslash',
        'overhead',
        'cleave',
        'powerStrike',
        'jab',
        'lowJab',
        'lunge',
        'risingCut',
        'risingCutBack',
        'whirl',
        'flurry',
        'plunge',
    ],
    ranged: [
        'quickShot',
        'wideShot',
        'wideShotBack',
        'powerShot',
        'burst',
        'skyShot',
        'lowShot',
        'turningShot',
        'turningShotBack',
    ],
    free: [
        'deal',
        'flourish',
        'lash',
        'lashBack',
        'wideLash',
        'boop',
        'hoofDrum',
        'stitch',
        'pirouette',
        'curtsy',
        'invite',
        'glide',
        'toss',
        'kick',
        'leap',
        'cast',
        'castBack',
        'castOnSelf',
        'raise',
        'channel',
        'groundSlam',
        'pull',
        'lob',
        'command',
        'guard',
    ],
} as const;
export type MeleeMove = (typeof MOVES.melee)[number];
export type RangedMove = (typeof MOVES.ranged)[number];
export type FreeMove = (typeof MOVES.free)[number];
export type Move = MeleeMove | RangedMove | FreeMove;
export const ALL_MOVES: readonly Move[] = [...MOVES.melee, ...MOVES.ranged, ...MOVES.free];

/** What a body does: a move, or something that only some monsters do, or a roll. */
export type Pose =
    | 'roll'
    | 'swipe'
    | 'embrace'
    | 'erupt'
    | 'spit'
    | 'smash'
    /** Both arms out, and once around with all of its weight. */
    | 'swingRound'
    /** Up on its hind legs, and down with its teeth. */
    | 'rear'
    /** Its back turned and its spines raised, and then shaken loose. */
    | 'bristle'
    /** The same, but it keeps its back turned, and shakes for each of several. */
    | 'bristleOn'
    /** Whatever hangs from one arm, or the other, swung at someone. */
    | 'bagSwing'
    /** Both arms up, and then once around, letting go of everything. */
    | 'throwAway'
    | 'conduct'
    | 'sing'
    | 'dance'
    /** Back, and then all of its weight forwards. */
    | 'shove'
    /** Its legs folded onto its wheels, then rolling, and at the end tipped over forwards. */
    | 'freewheel'
    /** Rears up, and comes down on its front at full length, which it then folds up again. */
    | 'unfold'
    /** Its eye shuts, it shakes, and something drops inside. */
    | 'vend'
    | Move;

/** What a body does with each kind of weapon, for skills that look like whatever is in hand. */
export interface PoseByWeapon {
    melee: MeleeMove;
    /** Only for what is shot from the weapon. Without it, `otherwise`. */
    ranged?: RangedMove;
    /** With bare hands, and with weapons that are both, such as decks and needles. */
    otherwise: Pose;
}

/**
 * Damage types that change how things look, not only their colours. Each is in a file of its own in
 * `src/client/render/three/looks`, and a name without one doesn't compile.
 */
export type ElementLook =
    | 'fire'
    | 'static'
    | 'cold'
    | 'physical'
    | 'nature'
    | 'force'
    | 'spirit'
    | 'astral'
    | 'kinetic'
    | 'life'
    | 'dark';

type Themed<Vfx> = Partial<Vfx> & { theme?: Theme };

/** What using a skill causes on screen. Parts that are left out aren't shown. */
export interface SkillVfx {
    /** Outlines the skill's area on the ground while it winds up. */
    windup?: 'area';
    /** Nothing warns of it: neither its wind-up nor where it lands shows on the ground, or can be heard before. */
    isSudden?: boolean;
    charge?: 'charge';
    cast?:
        /** An effect of its own, which lies next to the skill, see `SkillEffect`. */
        | 'custom'
        | 'slash'
        | 'claw'
        | 'throw'
        | 'nova'
        | 'slam'
        | 'thrust'
        | 'lunge'
        | 'spear'
        | 'thorn'
        /** The standard projectile of whichever damage type it is made of. */
        | 'shot'
        /** One of the many small ones that a weapon fires at once. */
        | 'pellets'
        | 'kick'
        /** The weight of a whole body behind one thing, over the slice that it hits. */
        | 'shove'
        | 'quills'
        | 'quillShot'
        | 'needle'
        | 'glissade'
        | 'thrownCard';
    /** Made of cloth: it keeps its own colours as long as it deals physical or Astral damage. */
    isCloth?: boolean;
    /** Its cast flies this many times at once, across its arc from left to right, each in its own colours. */
    castFan?: readonly Theme[];
    /** The part of its reach from which on it is at its strongest, which its cast shows, along with all of its area. */
    castEdge?: number;
    /** Its cast flies to the end of the skill's range, and ends early in the first one it hits. */
    castLands?: boolean;
    /** Its cast has the whole body behind it, and shows it. Whatever goes off by itself needs no word for that. */
    castWeight?: 'heavy';
    /** Its cast moves along with the user, such as something in their hands. */
    castFollows?: boolean;
    /** Follows the user while attacks miss them, or else until the skill ends. `custom` as for `cast`. */
    trail?: 'afterimage' | 'hooves' | 'boxing' | 'custom';
    /** It strikes again after this many seconds, for as long as it goes on. */
    beat?: number;
    /** What it strikes with and how hard, for its sounds. Without it, it sounds like the weapon in use. */
    strike?: SkillStrike;
    /**
     * What is heard as it takes effect, along with anything else: things that fall everywhere,
     * something good that is handed out, something that falls over, one wide barrel or two that go off, bark that grows, or cards
     * that leave a hand. Also for a variant that is shown. What is neither swung nor fired is heard by this alone.
     */
    sound?: 'strewn' | 'treat' | 'crash' | 'barrel' | 'barrels' | 'bark' | 'cardThrow';
    /** What is seen on everyone it hits, rather than a few sparks: a flash. For what otherwise hardly shows that it hit. */
    impact?: 'blow';
    /** The user leaves ghosts of their own body behind, in the colour of the theme. */
    ghosts?: boolean;
    /** What the user's body does while it winds up and recovers. */
    pose?: Pose | PoseByWeapon;
    explosion?:
        | 'fire'
        | 'void'
        | 'burst'
        /** A small one, for what goes off all the time. */
        | 'pop'
        | 'curse'
        | 'moonburst'
        | 'bloom'
        /** Sap that strikes down into someone and heals them. */
        | 'sapStrike'
        | 'lightning'
        | 'shatter'
        | 'slam'
        /** As heavy as a slam, but in the air. */
        | 'airburst'
        /** Water that shoots up out of the ground. */
        | 'geyser'
        /** Sound, loud enough to see, across a part of a circle. */
        | 'blare'
        | 'curtain'
        | 'unravel'
        | 'snip'
        /** A small star that opens into moonlight, for what goes off all the time. */
        | 'starburst'
        | 'roots';
    /** Changes for parts of a skill with other vfx, by the name its code gives them. */
    variants?: Readonly<Record<string, Themed<SkillVfx>>>;
    /** Changes to its cast while the user has a buff, by the name of the buff. */
    withBuff?: Readonly<Record<string, Themed<SkillVfx>>>;
    /** Shown until a warned spot is hit. */
    flight?: 'orb' | 'card' | 'brambles' | 'tin' | 'tossedTin';
    /** Shown while a warning follows someone. */
    link?: 'leech';
}

/** What a damage type makes of the effects of players. */
export interface DamageTypeVfx extends Pick<SkillVfx, 'explosion'> {
    /** Without it, what is made of this type only takes its colours. */
    look?: ElementLook;
    /** In effects, for a type whose words, numbers and bars have colours that read better. */
    theme?: Theme;
}

/** What a class keeps what it spends in, beside its skills. */
export type VesselStyle = 'hand' | 'sap' | 'silk';

/** The vessel of what a class spends. */
export interface VesselDef {
    style: VesselStyle;
    /** The buffs that are in it. For a hand of cards, one for each kind the style draws, in its order. */
    buffs: readonly BuffName[];
    /** How many stacks of them fill it. */
    full: number;
}

/** What has become of a body, which its model shows in its own way, if it knows how. */
export type BodyState =
    /** It has nothing left of what it carried. */
    | 'emptied'
    | 'dancing'
    /** It has fallen over. */
    | 'toppled';

/** What can lie on a body: glowing embers in charred skin, frost, veins that something spreads through, and blood. */
export type BodyCoat = 'embers' | 'frost' | 'veins' | 'blood';

/** What a buff causes on screen, on whoever has it. */
export interface BuffVfx {
    /** What is heard as someone gets it who didn't have it. */
    sound?: 'ignites';
    /** Shown on actors for as long as they have it. */
    mark?:
        | 'wisps'
        | 'verdict'
        | 'moons'
        | 'pin'
        | 'spears'
        | 'drops'
        | 'sprouts'
        | 'regrowth'
        | 'stars'
        | 'spiral'
        | 'embers'
        | 'fumes'
        | 'twins'
        | 'static'
        | 'halo'
        | 'stones'
        | 'bubble'
        | 'frost'
        | 'ice'
        | 'flames'
        | 'partyHat'
        | 'cardRing'
        | 'stuckCards'
        | 'glare'
        | 'lostAir';
    /** Stars above all who have it, joined by lines along which the hits run that they share, see `BuffDef.sharesHits`. */
    net?: 'stars';
    /** Colours the health bar of whoever has it, and makes them glow a little. */
    tints?: boolean;
    /** Lights the body up in the buff's colour, the more the more stacks it has, see `full`. */
    glows?: boolean;
    /** Covers the body with this, the more the more stacks it has, see `full`. */
    coat?: BodyCoat;
    /**
     * Fills a thin line under the health bar of whoever has it, and in the target frame, full at its
     * `maxStacks`. The first such buff shows.
     */
    meter?: boolean;
    /** The stacks at which the mark and glow are at their strongest. Without it, one is enough. */
    full?: number;
    /** The health that every stack lays claim to, which our own orb of health shows. */
    claims?: number;
    /** Whoever has it stops moving altogether, even to breathe. */
    stills?: boolean;
    /** Whoever has it flies up, and lands when it ends. */
    lifts?: boolean;
    /** Throws whoever has it up a little each time that it grows. */
    jolts?: boolean;
    /** Its stacks are parts of a dress that whoever has it still wears, all of them at `maxStacks`. */
    dresses?: boolean;
    /** Whether a dress is the other one of the two that it can be. Only for the eye. */
    changesDress?: boolean;
    /** What has become of the body of whoever has it. */
    body?: BodyState;
    /** Whoever has it hops to a beat, the same for everyone. */
    hops?: boolean;
    /** Takes the light of the whole rift away, but for this share of it. */
    dims?: number;
}

/** Looks of the whole picture that something worn can bring, see `WornVfx.look`. */
export type WornLook = 'underwater';

/** Something that circles whoever wears what brings it. */
export interface OrbitSpot {
    /** The same from moment to moment. */
    index: number;
    position: Vec2;
    height: number;
}

/** What something worn shows for as long as it does anything, on whoever wears it. Everyone sees it, unless it says otherwise. */
export interface WornVfx {
    /** They shine with this instead of what their body has, from beside the right hip, where it hangs. It comes and goes softly. */
    light?: ModelLight;
    /** Around them, as far as this, the picture itself takes on this colour and is brighter. It comes and goes softly. */
    aura?: { color: number; radius: number };
    /** What the whole picture looks like for its wearer, and nobody else. It comes and goes softly, and a look they chose goes before it. */
    look?: WornLook;
    /**
     * What circles them now, in seconds since the world began. Each comes and goes softly by itself. It may go only by what everyone
     * knows of them.
     */
    orbit?: {
        style: 'orbitingStar';
        theme: Theme;
        list(
            wearer: Readonly<Pick<Actor, 'id' | 'position' | 'buffs'>>,
            seconds: number,
        ): readonly OrbitSpot[];
    };
    /**
     * Shown on them, as the marks of buffs are. `starSteps` are stars where the feet come down that wear it, and so the only one that
     * knows what it is on.
     */
    mark?: { style: 'lantern' | 'starSteps'; theme: Theme };
}

/** What a tie looks like, from one end to the other. */
export type TieVfx =
    | {
          style: 'ribbon';
          /** Someone who isn't there dances at its end on the ground. */
          partner?: boolean;
      }
    /** Only its end on the ground shows: a card that its owner can pick up. */
    | { style: 'lyingCard' };

/** An effect that something sets off once. */
export interface OneOffVfx {
    style: 'nova' | 'hearts' | 'heartBurst' | 'spores';
    theme: Theme;
    radius: number;
}

export interface EntityVfx {
    /** Shown when a player uses it. */
    use?: OneOffVfx;
}

export interface ActorVfx extends EntityVfx {
    /** What else is seen when it dies, for someone who deserves more than falling to pieces. */
    death?: OneOffVfx;
}
