import type { SkillName } from './names.ts';
import type { Rarity } from './affixes.ts';
import type { Area, Fan } from './area.ts';
import type { AttackKind } from './content.ts';
import type { Item } from './items.ts';
import type { DamageType } from './stats.ts';
import type { SkillVfx } from './vfx.ts';
import type { WeaponTurn } from './weaponTurns.ts';
import type { Vec2 } from './world.ts';

/** One type of event. */
export type EventOf<Type extends SimEvent['type']> = Extract<SimEvent, { type: Type }>;

/** A part of a circle: its middle direction, and its full angle, in radians. */
export interface Wedge {
    facing: number;
    arc: number;
}

/** Of someone with two weapons, the one that it was done with, whose types it has. */
interface ByHand {
    hand?: WeaponTurn;
}

/** Things that happened during a tick. */
export type SimEvent =
    /** A skill that uses two weapons at once is one for each, see `listHandAttacks`. */
    | (ByHand & {
          type: 'skill';
          actor: number;
          kind: string;
          skill: SkillName;
          position: Vec2;
          facing: number;
          /** How much further than usual it went, if at all, and its angle or width if that was another. See `getUsedArea`. */
          reach?: number;
          wide?: number;
          /** What it fired, if that goes by more than its definition, see `SkillDef.fanBy`. */
          fan?: Fan;
          /** Set if it was aimed at an ally: the type that heals them, whose theme it takes. */
          healsWith?: DamageType;
          /** How strong it is, see `getAttackStrength`. For whatever shows it: no rule goes by it. Left out if it is 1. */
          strength?: number;
      })
    /** An attack landed near a player, who now has to say where they were. See `Verdict`. */
    | {
          type: 'incoming';
          hitId: number;
          source: number;
          target: number;
          amount: number;
          damageType: DamageType;
          area: Area;
          /** Whoever it touches is picked up by its source, see `carrying.ts`. */
          picksUp?: true;
          /** It will do nothing to them, wherever they are, see `BuffDef.misses`. */
          missed?: true;
      }
    | (ByHand & {
          type: 'hit';
          source: number;
          target: number;
          /** What it took from barrier and health together, after armor and resistances. */
          amount: number;
          /** The type of most of it. */
          damageType: DamageType;
          /** What evasion took away before all else. All of it makes an `evade` instead. */
          evaded?: number;
          /** The part of the amount that the barrier took. */
          shielded?: number;
          /** What resistances took away before that, and so wore down. */
          resisted?: number;
          /** Already included in the amount. */
          critical?: boolean;
          /** How many shots landed as this one, if several did. */
          shots?: number;
          /** Which attack of a weapon it was, if one, also if whoever shot it does something else by now. */
          attack?: AttackKind;
          /** How far it knocks them, see `knocks.ts`. They are on their way from this tick on. */
          knock?: Vec2;
          /** How many seconds they reel from it, see `setBacks.ts`, also from this tick on. */
          reels?: number;
          /** Set if the target was asked first. */
          hitId?: number;
          /** What it came from, if not a skill. Only the server knows of these. */
          cause?: 'strike' | 'item' | 'shared';
          /** Whom the hit was on that this is a share of, for what shows how it gets from one to the other. */
          from?: number;
          /** From a skill that a buff cast, which its user's client doesn't foresee. */
          unforeseen?: true;
      })
    /** Evasion took all of a hit, or whoever attacked missed, so it never landed. */
    | {
          type: 'evade';
          source: number;
          target: number;
          /** What the hit would have dealt. */
          amount: number;
          /** It wasn't evaded: whoever attacked can't aim well, see `BuffDef.misses`. */
          missed?: true;
          /** As for a hit. */
          hitId?: number;
      }
    /** An alignment that heals reached an ally. Never a hit, so nothing reacts to it as to one. */
    | {
          type: 'heal';
          source: number;
          target: number;
          /** The health that they got back. Nothing at full health. */
          amount: number;
          damageType: DamageType;
          /** Already included in the amount. */
          critical?: boolean;
          /** As for a hit. */
          unforeseen?: true;
      }
    /** A resistance that took all of every hit wore down below 100. */
    | { type: 'shatter'; actor: number; damageType: DamageType }
    | (ByHand & {
          type: 'explosion';
          source: number;
          kind: string;
          /** The skill behind it, so each can have its own vfx. */
          skill?: SkillName;
          /** See `SkillVfx.variants`. */
          variant?: string;
          /** Set when the damage type itself explodes, such as when static strikes. */
          damageType?: DamageType;
          /** The item that set it off, whose theme it takes if it has one. */
          item?: string;
          /** What it looks like, if not what the skill or the damage type says. */
          vfx?: SkillVfx['explosion'];
          /** As for a skill, from which it has it. */
          strength?: number;
          /** As for a hit. */
          unforeseen?: true;
          position: Vec2;
          radius: number;
          /** Only this part of the circle, if not all of it. */
          slice?: Wedge;
      })
    /** Something will happen here soon, unless the ability is cancelled. */
    | (ByHand & {
          type: 'telegraph';
          source: number;
          kind: string;
          /** The skill behind it, so each can have its own vfx. */
          skill?: SkillName;
          /** See `SkillVfx.variants`. */
          variant?: string;
          /** Tells the abilities of one source apart. */
          ability: number;
          position: Vec2;
          /** An actor to move along with. */
          follow?: number;
          /** Where something flies here from. */
          from?: Vec2;
          radius: number;
          /** Only this part of the circle, if not all of it. */
          slice?: Wedge;
          /** It takes the place of all others of this ability. */
          replaces?: boolean;
          seconds: number;
      })
    /** A player used an entity, or anyone took one, see `treats.ts`. */
    | { type: 'use'; actor: number; kind: string; position: Vec2 }
    /** Something that tied its owner to others is let go, at these ends. It `snaps` if it cut its way home. */
    | { type: 'untie'; actor: number; kind: string; ends: Vec2[]; snaps?: boolean }
    /** A player went somewhere far away at once. */
    | { type: 'travel'; actor: number; from: Vec2; to: Vec2 }
    | { type: 'cancel'; source: number; ability: number }
    /** A player picked up a unique of a kind that nobody had found before, see `World.discovered`. */
    | { type: 'discovery'; actor: number; kind: string; position: Vec2 }
    /** What a player bet on turned out to be this, see `gambling.ts`. */
    | {
          type: 'betWon';
          actor: number;
          /** By its id, wherever it went. */
          item: number;
          rarity: Rarity | 'unique';
          position: Vec2;
      }
    /** Someone in town looks up at a player for so many ticks, and may say something. */
    | {
          type: 'stare';
          actor: number;
          entity: number;
          ticks: number;
          says?: string;
          position: Vec2;
      }
    /** A shopkeeper took what a player dropped, and asks this much for it, see `stickyFingers.ts`. */
    | {
          type: 'grab';
          actor: number;
          keeper: number;
          says: string;
          item: Item;
          price: number;
          position: Vec2;
      }
    /** A player used a memento of this kind on this item, by its id, and changed it. */
    | { type: 'craft'; actor: number; memento: string; item: number; position: Vec2 }
    /** A player handed in the last piece of an outfit, by its name in `CollectionDef.outfits`. */
    | { type: 'outfitFinished'; actor: number; outfit: string; position: Vec2 }
    /** Someone turned into something else, or back into themselves, see `forms.ts`. */
    | { type: 'transform'; actor: number; position: Vec2 }
    /** A player's experience reached the next level, or more than one at once. */
    | { type: 'levelUp'; actor: number; from: number; level: number; position: Vec2 }
    | { type: 'death'; actor: number; kind: string; position: Vec2 };
