import type { Content } from '../../sim/content.ts';
import { findActorDefOfKind, getActorDef, getSkillDef } from '../../sim/content.ts';
import type { EntityDef } from '../../sim/entities.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import type { ItemDrop } from '../../sim/loot.ts';
import type { Rift } from '../../sim/rift.ts';
import { getSkillOfHand, getWindupProgress, listHandAttacks } from '../../sim/skills.ts';
import type { WeaponTurn } from '../../sim/weaponTurns.ts';
import { getTurn } from '../../sim/weaponTurns.ts';
import { getHeldInTurn, usesWeapons } from '../../sim/stats.ts';
import type { StrikeMaterial } from '../../sim/strikes.ts';
import { createSurfaceFinder } from '../../sim/surfaces.ts';
import type { BuffVfx, SkillVfx } from '../../sim/vfx.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';
import type { DropView, ToppledView } from '../render/renderer.ts';
import { DROP_SECONDS } from '../render/renderer.ts';
import { getCustomEffect } from '../view/customEffects.ts';
import { getSkillVfx, listShownTypes } from '../view/skillVfx.ts';
import { shownElement } from '../shownElement.ts';
import { TICK_RATE } from '../../sim/config.ts';
import { getSkillSpeed } from '../../sim/actorStats.ts';
import type { CueName, Cues, Importance } from './cues.ts';
import type { MementoDef } from '../../sim/crafting.ts';
import { CUES } from './cues.ts';
import {
    ELEMENT_SOUNDS,
    getElementSound,
    HEAVY_TONE,
    hitUnderElement,
    SECOND_ELEMENT,
    underElement,
} from './elementSounds.ts';
import { createFootfalls, getFootfallCue } from './footfalls.ts';
import { getFrogNote } from './frogNote.ts';
import { findStrikeCue, listLandingCues } from './strikeCells.ts';
import { weighStrike } from './strikeWeights.ts';

/** The casts of skills that are heard to swing. Others are silent, or heard by what they hit. */
const SWUNG: ReadonlySet<SkillVfx['cast']> = new Set([
    ...(['slash', 'claw', 'throw', 'slam', 'thrust', 'lunge', 'spear'] as const),
    ...(['kick', 'shove', 'needle'] as const),
]);
/** Swings of the body alone, whose skills show no cast. */
const SWUNG_POSES: ReadonlySet<SkillVfx['pose']> = new Set(['overhead'] as const);
type Cast = NonNullable<SkillVfx['cast']>;
/** What casts that aren't swung sound like. Others are silent, such as the quills of a rat. */
const CAST_SOUNDS: Readonly<Partial<Record<Cast, CueName>>> = {
    ...{ thrownCard: 'cardThrow', nova: 'conjure' },
};
/** What goes off sounds like this, unless it is a monster's, which is heard as it was warned of. */
const EXPLOSION_SOUNDS: Readonly<
    Record<NonNullable<SkillVfx['explosion']>, { cue: CueName; tone?: CueTone } | undefined>
> = {
    ...{ slam: { cue: 'slam' }, roots: { cue: 'earthBurst' } },
    ...{ fire: { cue: 'blast' }, void: { cue: 'blast' }, burst: { cue: 'blast' } },
    ...{ curtain: { cue: 'blast' }, airburst: { cue: 'blast' } },
    geyser: { cue: 'blast', tone: { note: 7, softer: 6 } },
    blare: { cue: 'blast' },
    pop: { cue: 'blast', tone: { note: 5, softer: 9 } },
    curse: { cue: 'blast', tone: { note: 4, softer: 5 } },
    moonburst: { cue: 'blast', tone: { note: 6, softer: 5 } },
    bloom: { cue: 'blast', tone: { note: 8, softer: 8 } },
    starburst: { cue: 'astralHit', tone: { note: 3, softer: 9 } },
    // Warm, and with weight. What heals two at once is heard once, see `CueDef.spacing`.
    sapStrike: { cue: 'lifeHitHeavy' },
    // Heard by their hits alone.
    ...{ lightning: undefined, shatter: undefined, unravel: undefined, snip: undefined },
};
/** The casts that fire whatever weapon is in hand. */
const FIRING: ReadonlySet<SkillVfx['cast']> = new Set(['thorn', 'shot', 'pellets'] as const);
/** Weapons of these go off rather than swing, so they are heard as they do, and only if they are fired. */
const FIRED: ReadonlySet<StrikeMaterial | undefined> = new Set(['shot', 'magic'] as const);

/** How long before it lands a swing is heard, in seconds. The recordings are loudest until about then. */
export const SWING_LEAD = 0.09;

/** How much quieter evading a part of a hit is, in dB, as the hit is heard too. */
const SOFTER_IN_PART = 4;
/** Shorter warnings than this come too often to be heard, as the claws of a crowd do. */
const SHORTEST_WARNING = 0.6;
/** A warning this close to its area is meant for us, in world units. */
const DANGER_MARGIN = 2.5;
/** A wind-up that goes back by more than this from one frame to the next is another one. What a hit sets back is shown to go back slower. */
const REWOUND_TICKS = 20;
/** How close one has to stand to hear what others win, in world units, and how much quieter it is then, in dB. */
const ONLOOKERS = { reach: 10, softer: 6 };
/** What a drop sounds like as it lands, by its shine: from 2 on, it is worth looking up for. */
const DROP_CUES: Readonly<Record<DropView['shine'], CueName>> = {
    ...{ 0: 'loot', 1: 'magic', 2: 'rare', 3: 'legendary' },
};

const MEMENTO_CUES: Readonly<Record<MementoDef['sound'], CueName>> = {
    wind: 'keyWind',
    gain: 'mementoGain',
    shake: 'mementoShake',
};
/** What is heard as something is used. */
const ENTITY_CUES: Readonly<Record<NonNullable<EntityDef['sound']>, CueName>> = {
    chest: 'chest',
    tin: 'tin',
};
/** What is heard as someone gets a buff that they didn't have. */
const BUFF_CUES: Readonly<Record<NonNullable<BuffVfx['sound']>, CueName>> = { ignites: 'ignite' };
/** What is heard along with the dice when a bet turns out well. */
const BET_CUES: Readonly<Partial<Record<EventOf<'betWon'>['rarity'], CueName>>> = {
    ...{ rare: 'rare', legendary: 'legendary', unique: 'legendary' },
};

const isWithin = (reach: number, { x, y }: Vec2, { position }: Pick<Actor, 'position'>) =>
    Math.hypot(x - position.x, y - position.y) <= reach;

/** Everything that was shown in a frame, as the renderer gets it. */
export interface HeardFrame {
    events: readonly SimEvent[];
    actors: readonly Actor[];
    drops: readonly DropView[];
    items: readonly ItemDrop[];
    /** The one that is open, whose ground sounds different from the town's. */
    rift: Rift | null;
    /** See `World.riftsClosed`. */
    riftsClosed: number;
    /** Of the view, in ticks. */
    time: number;
    /** Our own player. */
    self: number;
    /** See `View.toppled`. */
    toppled?: readonly ToppledView[];
    /** See `Renderer.getFeetDown`. Without it, footfalls go by how far someone gets. */
    getFeetDown?: ((actor: number) => readonly boolean[] | undefined) | undefined;
}

/** How a cue differs from how it usually sounds. */
export interface CueTone {
    /** How much higher it is, in semitones. */
    note?: number | undefined;
    /** How much quieter it is, in dB. */
    softer?: number;
    /** How much louder its highs are, in dB. */
    highs?: number;
    /** See `CueCall.lasts`. */
    lasts?: number;
    /** See `CueCall.about`. */
    about?: string;
}

/** Told what can be heard, how much it matters to us, and where it is. */
export type OnCue = (cue: CueName, importance: Importance, position: Vec2, tone?: CueTone) => void;

/** What the warning of a wind-up is about, and that of an area. */
const nameWindup = (actor: number) => `windup ${actor}`;
const nameArea = ({ source, ability }: Pick<EventOf<'telegraph'>, 'source' | 'ability'>) =>
    `area ${source} ${ability}`;

/**
 * Finds what can be heard in what is shown, so that sound and picture come together. The simulation and
 * the content know nothing of it.
 */
export function createSoundTriggers(
    content: Content,
    onCue: OnCue,
    cues: Cues = CUES,
    /** Told that what a warning was about doesn't come any more, see `CueTone.about`. */
    onHush: (about: string) => void = () => {},
) {
    const footfalls = createFootfalls(content);
    const findSurface = createSurfaceFinder(content);
    /** As last shown. Events about someone may come after they are gone. */
    let before: readonly Actor[] = [];
    /** Drops that are still in the air. */
    /** How long what is in the air has been there. */
    const flying = new Map<number, number>();
    /** How far monsters were with their skills when last seen, to tell when one begins. */
    const windups = new Map<
        number,
        { skill: string; elapsed: number; executed: boolean; isWarned: boolean }
    >();
    /** Areas that monsters are about to hit, and when. */
    let coming: { event: EventOf<'telegraph'>; at: number }[] = [];

    /** What has hit the ground already, as time may go back a little and get there twice. */
    const broken = new WeakSet<ToppledView>();
    /** What lies there from before we listened isn't heard. */
    let hasHeardFalls = false;

    /** Whether a rift was open when last seen. Unknown at first, so that one that is open already is not heard. */
    let wasOpen: boolean | undefined;

    /** Who has been heard to swing for the skill that they are about to use. */
    const swung = new Map<number, number>();
    /** How many swings of a flurry have been heard, by who is at it. */
    const drummed = new Map<number, number>();

    const isMonster = (kind: string) => findActorDefOfKind(content, kind)?.team === 'monsters';

    /** How much it matters what someone does. */
    const getImportance = (actor: number, kind: string | undefined, self: number): Importance => {
        if (actor === self) return 'own';
        return kind !== undefined && !isMonster(kind) ? 'friend' : 'rest';
    };

    const hearHit = (
        { source, target, critical, damageType, cause, hand, attack, from }: EventOf<'hit'>,
        self: number,
        find: (id: number) => Actor | undefined,
    ) => {
        const position = find(target)?.position;
        if (!position) return;
        const importance =
            target === self ? 'danger' : getImportance(source, find(source)?.kind, self);
        const hitter = find(source);
        const isPlayers = hitter !== undefined && !isMonster(hitter.kind);
        const element = isPlayers ? shownElement.apply(damageType) : damageType;
        const used = hitter?.action?.skill;
        const skill = hitter && used && getSkillOfHand(content, hitter, used, hand);
        const { strike } =
            hitter && skill !== undefined ? getSkillVfx(content, skill, hitter.kind) : {};
        const landing = {
            lands: strike?.lands ?? 'hit',
            material: skill === undefined ? undefined : getMaterial(skill, hitter, hand),
        };
        const moment = cause === 'strike' ? 'strike' : 'hit';
        const hit = getElementSound(element, moment, attack, landing.material);
        if (hit) onCue(hit.cue, importance, position, hit.tone);
        // Lightning that strikes by itself is all there is to hear, and nothing lands on whoever only shares a hit.
        if (cause === 'strike' || from !== undefined) return;
        for (const heard of listLandingCues(cues, landing, critical === true)) {
            const { cue, tone } = weighStrike(heard, attack);
            const softer = tone.softer + (hit ? hitUnderElement.value : 0);
            onCue(cue, importance, position, { ...tone, softer });
        }
    };

    /** Wind, instead of the hit or along with it. */
    const hearEvasion = (
        { target }: Pick<EventOf<'evade'>, 'target'>,
        self: number,
        find: (id: number) => Actor | undefined,
        softer = 0,
    ) => {
        const evader = find(target);
        if (!evader) return;
        const importance = getImportance(target, evader.kind, self);
        onCue('evaded', importance, evader.position, { note: 5, softer });
    };

    const hearSkill = (
        { actor, kind, skill, position, hand }: EventOf<'skill'>,
        self: number,
        find: (id: number) => Actor | undefined,
    ) => {
        const importance = getImportance(actor, kind, self);
        if (getSkillDef(content, skill).dodges !== undefined) {
            onCue('dodge', importance, position);
            return;
        }
        const { sound } = getSkillVfx(content, skill, kind);
        if (sound) onCue(sound, importance, position);
        const user = find(actor);
        const swing = getSwing(skill, kind, user, hand);
        if (!swing) return;
        for (const [index, { cue, tone }] of listCasts(skill, user, hand).entries())
            onCue(cue, importance, position, {
                ...tone,
                softer: (tone.softer ?? 0) + index * SECOND_ELEMENT,
            });
        const early = swung.get(actor) ?? 0;
        if (swing.isEarly && early > 0) {
            swung.set(actor, early - 1);
            return;
        }
        if (swing.cue) onCue(swing.cue, importance, position, swing.tone);
    };

    const isFired = (skill: string, kind: string) =>
        FIRING.has(getSkillVfx(content, skill, kind).cast);

    /** What the elements that a skill is made of sound like as they are let go. */
    const listCasts = (skill: string, user: Actor | undefined, hand?: WeaponTurn) =>
        user
            ? listShownTypes(content, skill, user, hand).flatMap(
                  (type) =>
                      getElementSound(
                          type,
                          isFired(skill, user.kind) ? 'shot' : 'cast',
                          getSkillDef(content, skill).attack,
                          // A gun that is swung makes no bang.
                          isFired(skill, user.kind) ? getMaterial(skill, user, hand) : undefined,
                      ) ?? [],
              )
            : [];

    /** What a skill strikes with: what it says, or else the weapon whose turn it is, if it uses that. */
    const getMaterial = (
        skill: string,
        user: Actor | undefined,
        hand?: WeaponTurn,
    ): StrikeMaterial | undefined => {
        if (!user) return undefined;
        const { strike, cast } = getSkillVfx(content, skill, user.kind);
        if (strike && 'material' in strike) return strike.material;
        if (!FIRING.has(cast) && !usesWeapons(content, skill)) return undefined;
        // Both as one sound like the main hand's.
        const turn = hand === 'both' ? 0 : (hand ?? getTurn(user));
        const kind = getHeldInTurn(content, user, skill, turn)?.weapon.kind;
        return content.weaponKinds?.[kind ?? '']?.strikes;
    };

    /** What is heard of a skill of players that is neither swung nor fired. */
    const getCastSound = (skill: string, kind: string): CueName | undefined => {
        if (isMonster(kind)) return undefined;
        const { cast, flight, sound } = getSkillVfx(content, skill, kind);
        if (sound) return undefined;
        if (cast === 'custom')
            return getCustomEffect(content, skill).kind === 'spell' ? 'conjure' : undefined;
        if (cast && cast !== 'throw') return CAST_SOUNDS[cast];
        if (flight === 'card') return 'cardThrow';
        // Only what someone chose to use, rather than what a buff sets off.
        return getSkillDef(content, skill).category !== undefined ? 'conjure' : undefined;
    };

    /** What is heard of a skill whether it hits or not, and whether that leads up to it. */
    const getSwing = (skill: string, kind: string, user: Actor | undefined, hand?: WeaponTurn) => {
        const { cast, pose, flight } = getSkillVfx(content, skill, kind);
        const isFiring = FIRING.has(cast);
        // Of a card that is thrown, one hears the card rather than the arm.
        const isCard = cast === 'throw' && flight === 'card';
        const isSwung =
            cast === 'custom'
                ? getCustomEffect(content, skill).kind === 'strike'
                : (SWUNG.has(cast) && !isCard) || (cast === undefined && SWUNG_POSES.has(pose));
        // The element is heard above the weapon, and there is nothing else to a spell.
        const hasElement = listCasts(skill, user, hand).length > 0;
        const { attack } = getSkillDef(content, skill);
        const under = hasElement ? underElement.value : 0;
        if (!isFiring && !isSwung) {
            const cue = getCastSound(skill, kind);
            const weight = attack === 'heavy' ? HEAVY_TONE : { note: 0, softer: 0 };
            const tone = { ...weight, softer: weight.softer + under };
            return (
                cue && {
                    cue: hasElement && cue === 'conjure' ? undefined : cue,
                    tone,
                    isEarly: false,
                }
            );
        }
        const strikes = getMaterial(skill, user, hand);
        // A gun that is swung makes no bang.
        const material = !isFiring && FIRED.has(strikes) ? undefined : strikes;
        const { cue, tone: weight } = weighStrike(
            findStrikeCue(cues, { moment: 'swing', material }),
            attack,
        );
        const tone = { ...weight, softer: weight.softer + under };
        const isAllElement = hasElement && material === 'magic';
        return { cue: isAllElement ? undefined : cue, tone, isEarly: !FIRED.has(material) };
    };

    /** A swing is heard just before it lands, so that the hit is heard by itself, right as it does its damage. */
    const hearSwing = (actor: Actor, self: number) => {
        const { id, action, kind, position } = actor;
        if (!action || action.executed) {
            swung.delete(id);
            return;
        }
        const { skill, elapsed } = action;
        const { windup, dodges } = getSkillDef(content, skill);
        const left = (windup - elapsed / TICK_RATE) / getSkillSpeed(content, actor, 'heard', skill);
        if (left > SWING_LEAD || dodges !== undefined || swung.has(id)) return;
        const swings = listHandAttacks(content, actor, skill, getTurn(actor)).flatMap(
            (attack) => getSwing(attack.skill, kind, actor, attack.turn) ?? [],
        );
        const early = swings.filter(({ isEarly }) => isEarly);
        if (early.length === 0) return;
        swung.set(id, early.length);
        for (const { cue, tone } of early)
            if (cue) onCue(cue, getImportance(id, kind, self), position, tone);
    };

    /** How much an area matters that a monster hits, by how close to us it is. */
    const getDanger = (position: Vec2, radius: number, player: Actor | undefined): Importance => {
        const isNear = player !== undefined && isWithin(radius + DANGER_MARGIN, position, player);
        return isNear ? 'danger' : 'rest';
    };

    const hearEvent = (
        event: SimEvent,
        self: number,
        player: Actor | undefined,
        find: (id: number) => Actor | undefined,
        riftsClosed: number,
        time: number,
    ) => {
        if (event.type === 'hit') {
            hearHit(event, self, find);
            if (event.evaded) hearEvasion(event, self, find, SOFTER_IN_PART);
        } else if (event.type === 'evade') hearEvasion(event, self, find);
        else if (event.type === 'skill') hearSkill(event, self, find);
        else if (event.type === 'explosion') {
            // Heard also where nobody stands.
            const { source, kind, skill, position, variant } = event;
            const vfx = getSkillVfx(content, skill, kind, variant);
            // What a variant sounds like is said by its skill, whoever uses it.
            if (variant !== undefined && vfx.sound) {
                onCue(vfx.sound, getImportance(source, kind, self), position);
                return;
            }
            const look = event.vfx ?? vfx.explosion;
            const sound = look && EXPLOSION_SOUNDS[look];
            if (sound && !isMonster(kind)) {
                const user = find(source);
                const [type] =
                    user && skill ? listShownTypes(content, skill, user, event.hand) : [];
                // Its element says what goes off, if it has one.
                const cue = sound.cue === 'blast' && type ? ELEMENT_SOUNDS[type].burst : sound.cue;
                onCue(cue, getImportance(source, kind, self), position, sound.tone);
            }
        } else if (event.type === 'death') {
            const { model } = findActorDefOfKind(content, event.kind) ?? {};
            // Nobody knows whose it was, and in a small group it is worth hearing.
            if (model?.name === 'rat') onCue('ratDeath', 'friend', event.position);
        } else if (event.type === 'telegraph') {
            const { position, radius, seconds } = event;
            if (event.replaces)
                coming = coming.filter(
                    ({ event: { source, ability } }) =>
                        source !== event.source || ability !== event.ability,
                );
            if (!isMonster(event.kind) || seconds < SHORTEST_WARNING) return;
            if (getSkillVfx(content, event.skill, event.kind, event.variant).isSudden) return;
            onCue('warning', getDanger(position, radius, player), position, {
                lasts: seconds,
                about: nameArea(event),
            });
            coming.push({ event, at: time + seconds * TICK_RATE });
        } else if (event.type === 'cancel') {
            onHush(nameArea(event));
            coming = coming.filter(
                ({ event: { source, ability } }) =>
                    source !== event.source || ability !== event.ability,
            );
        } else if (event.type === 'travel') {
            // We hear ourselves arrive, and others wherever is closer to us.
            const at = player?.position ?? event.to;
            const distanceTo = ({ x, y }: Vec2) => Math.hypot(x - at.x, y - at.y);
            const isOwn = event.actor === self;
            const isLeaving = !isOwn && distanceTo(event.from) < distanceTo(event.to);
            onCue('portal', isOwn ? 'own' : 'friend', isLeaving ? event.from : event.to);
        } else if (event.type === 'betWon') {
            const { actor, position, rarity } = event;
            const cue = BET_CUES[rarity];
            if (actor === self) {
                onCue('dice', 'own', position);
                if (cue) onCue(cue, 'own', position);
            } else if (cue && player && isWithin(ONLOOKERS.reach, position, player))
                onCue(cue, 'friend', position, { softer: ONLOOKERS.softer });
        } else if (event.type === 'grab') {
            onCue('pickUp', event.actor === self ? 'own' : 'friend', event.position);
        } else if (event.type === 'craft') {
            const sound = content.items?.[event.memento]?.memento?.sound;
            const importance = event.actor === self ? 'own' : 'friend';
            if (sound) onCue(MEMENTO_CUES[sound], importance, event.position);
        } else if (event.type === 'use') {
            const { model, sound } = content.entities?.[event.kind] ?? {};
            const importance = event.actor === self ? 'own' : 'friend';
            if (sound) onCue(ENTITY_CUES[sound], importance, event.position);
            if (model?.name === 'frog') {
                const note = getFrogNote(model, riftsClosed, find(event.actor)?.velocity);
                onCue('frogNote', importance, event.position, { note });
            }
        } else if (event.type === 'outfitFinished') {
            onCue('legendary', event.actor === self ? 'own' : 'friend', event.position);
        } else if (event.type === 'levelUp') {
            const { actor, position } = event;
            onCue('levelUp', actor === self ? 'own' : 'friend', find(actor)?.position ?? position);
        }
    };

    /** Nothing of those who just came into sight, as they may have had theirs for long. */
    const hearBuffs = (actor: Actor, earlier: Actor | undefined, self: number) => {
        if (!earlier || earlier.buffs === actor.buffs) return;
        for (const name of Object.keys(actor.buffs)) {
            if (earlier.buffs[name]) continue;
            const sound = content.buffs?.[name]?.vfx?.sound;
            if (!sound) continue;
            const importance = actor.id === self ? 'danger' : 'friend';
            onCue(BUFF_CUES[sound], importance, actor.position);
        }
    };

    /** The areas that were warned of, as they are hit. */
    const hearComing = (time: number, player: Actor | undefined) => {
        if (coming.length === 0) return;
        for (const { event, at } of coming)
            if (at <= time) {
                const { skill, kind, position, radius } = event;
                const { explosion } = getSkillVfx(content, skill, kind);
                const cue = explosion === 'lightning' ? 'thunder' : 'struck';
                onCue(cue, getDanger(position, radius, player), position);
            }
        coming = coming.filter(({ at }) => at > time);
    };

    /** The area on the ground that a monster is about to hit, see `createWarnings`. */
    const hearWindup = (actor: Actor, player: Actor | undefined) => {
        const { id, action, kind, position } = actor;
        const last = windups.get(id);
        if (!action) {
            if (last?.isWarned) onHush(nameWindup(id));
            windups.delete(id);
            return;
        }
        const { skill, elapsed } = action;
        const { executed } = action;
        const isNew =
            last?.skill !== skill ||
            (last.executed && !executed) ||
            elapsed < last.elapsed - REWOUND_TICKS;
        if (isNew && last?.isWarned) onHush(nameWindup(id));
        const now = { skill, elapsed, executed, isWarned: !isNew && last.isWarned };
        windups.set(id, now);
        const { windup, area } = getSkillDef(content, skill);
        if (now.isWarned && action.executed) {
            now.isWarned = false;
            onCue('struck', getDanger(position, area.range, player), position);
        }
        if (!isNew || getWindupProgress(actor, content) === undefined) return;
        if (windup < SHORTEST_WARNING || !getSkillVfx(content, skill, kind).windup) return;
        now.isWarned = true;
        const lasts =
            (windup - elapsed / TICK_RATE) / getSkillSpeed(content, actor, 'heard', skill);
        onCue('warning', getDanger(position, area.range, player), position, {
            lasts,
            about: nameWindup(id),
        });
    };

    /** Each strike of a skill that goes on striking swings before it lands, also the first. */
    const hearFlurry = (actor: Actor, self: number) => {
        const { id, action, kind, position } = actor;
        const { beat } = action ? getSkillVfx(content, action.skill, kind) : {};
        if (!action || beat === undefined) {
            drummed.delete(id);
            return;
        }
        const { windup } = getSkillDef(content, action.skill);
        const count = Math.floor((action.elapsed / TICK_RATE - windup + SWING_LEAD) / beat);
        if (count > (drummed.get(id) ?? -1)) {
            const swing = { moment: 'swing', material: getMaterial(action.skill, actor) } as const;
            onCue(findStrikeCue(cues, swing), getImportance(id, kind, self), position);
        }
        drummed.set(id, count);
    };

    const hearLanding = (drops: readonly DropView[], items: readonly ItemDrop[], self: number) => {
        // Those picked up in the air never land.
        if (flying.size > drops.length) {
            const there = new Set(drops.map(({ id }) => id));
            for (const id of flying.keys()) if (!there.has(id)) flying.delete(id);
        }
        for (const { id, age, shine, position } of drops) {
            const isFlying = age < DROP_SECONDS;
            const before = flying.get(id);
            if (isFlying) flying.set(id, age);
            else flying.delete(id);
            // Thrown up again before it landed, it is heard again.
            const hasDropped = isFlying && (before === undefined || age < before);
            const hasLanded = !isFlying && before !== undefined;
            if (!hasDropped && !hasLanded) continue;
            const drop = items.find((item) => item.id === id);
            const isOurs = drop?.owner === undefined || drop.owner === self;
            const isMemento = content.items?.[drop?.item.kind ?? '']?.memento !== undefined;
            const landing = isMemento ? 'memento' : DROP_CUES[shine];
            onCue(isFlying ? 'drop' : landing, isOurs ? 'own' : 'friend', position);
        }
    };

    /** A rift opens and closes in its gate, wherever we are. */
    const hearGate = (isOpen: boolean) => {
        const gate = content.rift?.portal.position;
        if (gate && wasOpen !== undefined && isOpen !== wasOpen)
            onCue(isOpen ? 'riftOpen' : 'riftClose', 'friend', gate);
        wasOpen = isOpen;
    };

    /** What was knocked over breaks as it hits the ground. */
    const hearFalls = (toppled: readonly ToppledView[], time: number) => {
        for (const one of toppled) {
            if (one.since + one.lands * TICK_RATE > time || broken.has(one)) continue;
            broken.add(one);
            if (hasHeardFalls) onCue('shattered', 'rest', one.position);
        }
        hasHeardFalls = true;
    };

    return {
        /** Call once for every frame that is shown. */
        update(frame: HeardFrame): void {
            const { events, actors, drops, items, rift, riftsClosed, time, self } = frame;
            const player = actors.find(({ id }) => id === self);
            const find = (id: number) =>
                actors.find((actor) => actor.id === id) ?? before.find((actor) => actor.id === id);
            for (const event of events) hearEvent(event, self, player, find, riftsClosed, time);
            hearComing(time, player);
            const earlier = new Map(before.map((actor) => [actor.id, actor]));
            for (const actor of actors) {
                hearBuffs(actor, earlier.get(actor.id), self);
                hearSwing(actor, self);
                if (getActorDef(content, actor).team === 'monsters') hearWindup(actor, player);
                else {
                    hearFlurry(actor, self);
                    const { id, kind, position } = actor;
                    footfalls.update(actor, time, frame.getFeetDown?.(id), (feet, softer) =>
                        onCue(
                            getFootfallCue(feet, findSurface(rift, position)),
                            getImportance(id, kind, self),
                            position,
                            { softer },
                        ),
                    );
                }
            }
            if (windups.size > 0) {
                const present = new Set(actors.map(({ id }) => id));
                for (const [id, { isWarned }] of windups) {
                    if (present.has(id)) continue;
                    // They died before it landed.
                    if (isWarned) onHush(nameWindup(id));
                    windups.delete(id);
                }
            }
            hearLanding(drops, items, self);
            hearFalls(frame.toppled ?? [], time);
            hearGate(rift !== null);
            before = actors;
        },
    };
}
