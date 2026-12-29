import { getRadius, getSize } from '../../sim/actorStats.ts';
import { getSkillOfHand, getUsedArea } from '../../sim/skills.ts';
import { usesBoth } from '../../sim/stats.ts';
import { placeOnWay, spreadFan } from '../../sim/area.ts';
import { findAim } from './aims.ts';
import { toTicks } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getItemDef } from '../../sim/items.ts';
import { findActorDefOfKind, getActorDef, getSkillDef } from '../../sim/content.ts';
import { getEntityDef } from '../../sim/entities.ts';
import { getTieDef } from '../../sim/ties.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import type { EffectStyle, EffectView } from '../render/renderer.ts';
import { EFFECT_SECONDS, isSmallFlight, SHATTER_REACH } from '../render/renderer.ts';
import type { SkillVfx } from '../../sim/vfx.ts';
import type { Vec2 } from '../../sim/world.ts';
import { nameStyle } from './customEffects.ts';
import type { ActorsById } from './actorsById.ts';
import { findSharedWay, findSharingNets, getNetHeight } from './sharingNets.ts';
import { getRarityTheme, UNIQUE_THEME } from './dropViews.ts';
import type { RecentHits } from './recentHits.ts';
import type { Dressed } from './skillVfx.ts';
import {
    colorOver,
    createPlainTheme,
    FULL_CIRCLE,
    getActorColor,
    getFanDress,
    getSkillVfx,
    getTypeDress,
} from './skillVfx.ts';

const HIT_THEME = { hot: 0xffffff, main: 0xffc27a, deep: 0xff5a1c };
/** The colours of evasion, wherever something shows them. Plain in content that has none. */
export const getEvasionTheme = (content: Content) => content.glossary?.evasion?.theme ?? HIT_THEME;
const LEVEL_THEME = { hot: 0xfffbe6, main: 0xffd878, deep: 0x8a5a10 };
/** How far the burst goes when a bet turns out to be of a rarity. */
const BET_RADIUS = { common: 0.6, magic: 0.8, rare: 1.2, legendary: 1.8, unique: 2.4 };
/** Whoever is this close to a card on the ground when it goes has picked it up. */
const PICK_UP_REACH = 2;
/** How far from the middle something starts that both hands do at once, in metres. */
const HAND_ASIDE = 0.25;
/** Of the marks on what is still missing. */
const OUTFIT_THEME = { hot: 0xf4eeff, main: 0xb9a9d6, deep: 0x4a3a7a };
/** Whoever is this close to the middle of an explosion was what set it off. */
const IN_REACH = { range: 0.5, arc: FULL_CIRCLE };
const TRAVEL_THEME = { hot: 0xeafcff, main: 0x58b4ff, deep: 0x2038c0 };

/** An effect that an event sets off. Without an arc it goes all around. */
export interface NewEffect extends Pick<
    EffectView,
    | 'theme'
    | 'look'
    | 'madeOf'
    | 'isHeavy'
    | 'isMelee'
    | 'strength'
    | 'position'
    | 'radius'
    | 'aim'
    | 'struck'
    | 'pellets'
    | 'felt'
> {
    style: EffectStyle;
    facing?: number;
    arc?: number;
    /** See `EffectView`. */
    width?: number;
    /** See `SkillVfx.castEdge`. */
    edge?: number;
    /** An actor to move along with, for how many ticks, and how far from their middle, if not there. */
    follow?: { actor: number; ticks: number; offset?: Vec2 };
    /** Who does it, by id. */
    user?: number;
    /** See `EffectView`. */
    isLeft?: boolean;
    /** Of whoever does it. */
    height?: number;
    /** Whose it is, if it flies ahead and ends early in the first one they hit. */
    landsFor?: number;
    /** Where it comes from, if it flies, and from how high up. */
    origin?: EffectView['position'];
    originHeight?: number;
}

/** What flew into someone. */
type Landed = Dressed & Pick<NewEffect, 'style'>;

/** What every kind of event looks like. `landed` is what flew into whoever a hit is about, if anything did. */
export function describeEventEffects(
    content: Content,
    event: SimEvent,
    actors: ActorsById,
    hits: RecentHits,
    landed?: Landed,
): NewEffect[] {
    switch (event.type) {
        case 'skill':
            return describeSkill(content, event, actors);
        case 'hit':
            return [
                ...describeHit(content, event, actors, hits, landed),
                ...((event.evaded ?? 0) > 0 ? describeEvasion(content, event, actors, false) : []),
            ];
        case 'evade':
            return describeEvasion(content, event, actors, true);
        case 'heal': {
            const target = actors.get(event.target);
            const dress = target && getTypeDress(content, event.damageType, target.kind);
            if (!dress) return [];
            const follow = { actor: target.id, ticks: toTicks(EFFECT_SECONDS.mend) };
            const radius = getRadius(content, target) + 0.35;
            return [{ style: 'mend', ...dress, position: target.position, radius, follow }];
        }
        case 'explosion':
            return describeExplosion(content, event, actors);
        case 'death':
            return describeDeath(content, event, actors, hits);
        case 'use': {
            const use = getEntityDef(content, event.kind).vfx?.use;
            return use ? [{ ...use, position: event.position }] : [];
        }
        case 'shatter': {
            const actor = actors.get(event.actor);
            const theme = content.damageTypes?.[event.damageType].theme;
            if (!actor || !theme) return [];
            const radius = getRadius(content, actor);
            const follow = { actor: actor.id, ticks: 30 };
            return [{ style: 'shatter', theme, position: actor.position, radius, follow }];
        }
        // A unique is revealed, at whoever found it.
        case 'discovery': {
            const follow = { actor: event.actor, ticks: 60 };
            const at = actors.get(event.actor)?.position ?? event.position;
            return [{ style: 'reveal', theme: UNIQUE_THEME, position: at, radius: 1.6, follow }];
        }
        // The better it is, the larger, for everyone to see.
        case 'betWon': {
            const follow = { actor: event.actor, ticks: 60 };
            const at = actors.get(event.actor)?.position ?? event.position;
            const [theme, radius] = [getRarityTheme(event.rarity), BET_RADIUS[event.rarity]];
            return [{ style: 'reveal', theme, position: at, radius, follow }];
        }
        // They turn their head.
        case 'stare':
        // It is seen flying there, and heard.
        case 'grab':
        // Only whoever does it sees it, in the bag.
        case 'craft':
            return [];
        case 'levelUp': {
            const follow = { actor: event.actor, ticks: toTicks(EFFECT_SECONDS.levelUp) };
            const at = actors.get(event.actor)?.position ?? event.position;
            return [{ style: 'levelUp', theme: LEVEL_THEME, position: at, radius: 2.4, follow }];
        }
        case 'outfitFinished': {
            const follow = { actor: event.actor, ticks: toTicks(EFFECT_SECONDS.levelUp) };
            const at = actors.get(event.actor)?.position ?? event.position;
            return [{ style: 'levelUp', theme: OUTFIT_THEME, position: at, radius: 2, follow }];
        }
        case 'travel':
            return [event.from, event.to].map((position) => ({
                style: 'warp',
                theme: TRAVEL_THEME,
                position,
                radius: 0.9,
            }));
        // It hides them for a moment, so that they are something else when it is gone.
        case 'transform':
            return [{ style: 'warp', theme: TRAVEL_THEME, position: event.position, radius: 1.3 }];
        case 'untie': {
            const { theme, vfx } = getTieDef(content, event.kind);
            const home = actors.get(event.actor)?.position;
            if (vfx.style === 'lyingCard') {
                // It only comes along if they are there to pick it up. Otherwise its time was up.
                const isTaken = ({ x, y }: Vec2) =>
                    home && Math.hypot(home.x - x, home.y - y) < PICK_UP_REACH;
                const follow = { actor: event.actor, ticks: 60 };
                return event.ends.flatMap((origin) =>
                    home && isTaken(origin)
                        ? [{ style: 'cardHome', theme, position: home, origin, radius: 1, follow }]
                        : [],
                );
            }
            const follow = { actor: event.actor, ticks: 60 };
            const style = event.snaps ? 'ribbonSnap' : 'homecoming';
            return event.ends.flatMap((origin) =>
                home ? [{ style, theme, position: home, origin, radius: 1, follow }] : [],
            );
        }
        // Those two are warnings, see `warnings.ts`.
        case 'telegraph':
        case 'cancel':
        // This one only asks our player where they are.
        case 'incoming':
            return [];
    }
}

/** A shot that bursts is a heavy one, unless that is only a small burst that comes with every shot. */
const isHeavyShot = ({ castLands = false, explosion }: SkillVfx): boolean =>
    castLands && explosion !== undefined && explosion !== 'pop';

function describeSkill(content: Content, event: EventOf<'skill'>, actors: ActorsById): NewEffect[] {
    const { actor, kind, skill, facing, fan, healsWith, hand, strength } = event;
    const { recovery, dodges, channel, attack } = getSkillDef(content, skill);
    const area = getUsedArea(content, event);
    const { range: radius, arc = 0, width } = area;
    const user = actors.get(actor);
    const usual = getSkillVfx(content, skill, kind, '', user, hand);
    const isLeft = hand === 1;
    // With both hands at once, each has its own on its side. Two blades that swing go around the same middle, and cross.
    const isBeside = usual.cast !== 'slash' && hand !== 'both';
    const aside = user && isBeside && usesBoth(content, user, skill) ? HAND_ASIDE : 0;
    const right = isLeft ? -aside : aside;
    const offset = { x: -Math.sin(facing) * right, y: Math.cos(facing) * right };
    const position = { x: event.position.x + offset.x, y: event.position.y + offset.y };
    const buffs = user?.buffs ?? {};
    // In the order of the skill, as on its tile.
    const changedBy = Object.keys(usual.withBuff ?? {}).find((buff) => buff in buffs) ?? '';
    const changed = usual.withBuff?.[changedBy];
    const vfx = { ...usual, ...changed };

    // What a shot at an ally does to them, or a card that comes next, says what it looks like, whatever else it is
    // made of.
    const own: Dressed | undefined =
        (healsWith && getTypeDress(content, healsWith, kind)) ||
        (changed?.theme && colorOver(usual, changed.theme));
    const { theme, look, madeOf } = own ?? usual;
    const dress: Dressed = { theme, ...(look && { look }), ...(madeOf && { madeOf }) };
    // Whatever goes along a lane goes straight ahead, without an arc.
    const shape = { position, facing, radius, arc, ...(width !== undefined && { width }) };
    const effects: NewEffect[] = [];
    if (vfx.cast) {
        const follow = { actor, ticks: toTicks(recovery), ...(aside > 0 && { offset }) };
        const height = user && getActorDef(content, user).model?.height;
        const cast = {
            ...shape,
            style: nameStyle(content, skill, vfx.cast),
            user: actor,
            ...(isLeft && { isLeft }),
            ...((isHeavyShot(vfx) || vfx.castWeight === 'heavy') && { isHeavy: true }),
            ...(strength !== undefined && { strength }),
            ...(vfx.castEdge !== undefined && { edge: vfx.castEdge }),
            ...(vfx.castFollows && { follow }),
            ...(vfx.castLands && { landsFor: actor, ...(height !== undefined && { height }) }),
        };
        const { castFan } = vfx;
        if (isSmallFlight(vfx.cast))
            effects.push({
                ...{ ...shape, ...dress, style: 'muzzle', user: actor, arc: fan?.arc ?? arc },
                ...(isLeft && { isLeft }),
                ...(height !== undefined && { height }),
                ...(attack === 'heavy' && { isHeavy: true }),
            });
        const shots = spreadFan(facing, fan ?? { shots: castFan?.length ?? 1, arc });
        const dresses =
            castFan?.map((one) => colorOver(usual, one)) ??
            (own ? [] : getFanDress(content, skill, kind, user, shots.length, hand));
        for (const [index, shot] of shots.entries()) {
            const { heading } = shot;
            const from = placeOnWay(position, shot, 0);
            // Each of a fan goes its own way, and a blade goes through all of its area.
            const way = shots.length > 1 ? { range: radius, arc: 0 } : area;
            const aim =
                user && findAim(content, actors, user, { position: from, facing: heading }, way);
            effects.push({
                ...{ ...cast, ...(dresses[index] ?? dress), position: from, facing: heading },
                ...(shot.aside !== 0 && { aside: shot.aside }),
                ...(aim && { aim }),
            });
        }
    }
    // That of a channel lasts for as long as it does, see `lastingEffects.ts`.
    if (vfx.trail && !channel) {
        const follow = { actor, ticks: toTicks(dodges ?? recovery) };
        effects.push({ ...shape, ...dress, style: nameStyle(content, skill, vfx.trail), follow });
    }
    return effects;
}

/** A hit slides off someone, further away from them if it never touched them. */
function describeEvasion(
    content: Content,
    { source, target }: Pick<EventOf<'evade'>, 'source' | 'target'>,
    actors: ActorsById,
    isAll: boolean,
): NewEffect[] {
    const evader = actors.get(target);
    if (!evader) return [];
    const { position } = evader;
    const from = actors.get(source)?.position ?? position;
    const facing = Math.atan2(position.y - from.y, position.x - from.x);
    const radius = getRadius(content, evader) * (isAll ? 1.7 : 1.15);
    const tall = getActorDef(content, evader).model?.height;
    const height = tall === undefined ? undefined : tall * getSize(content, evader);
    const follow = { actor: target, ticks: toTicks(EFFECT_SECONDS.evade) };
    const theme = getEvasionTheme(content);
    const look = { theme, position, facing, radius, ...(height !== undefined && { height }) };
    return [{ style: 'evade', ...look, follow }];
}

/** Casts of a weapon that stays in the hand. */
const WEAPON_CASTS: ReadonlySet<string | undefined> = new Set(['slash', 'thrust', 'lunge']);
/** Whether a weapon itself hits with it. One that slams the ground has no cast. */
const isMeleeSkill = ({ cast, explosion }: SkillVfx): boolean =>
    WEAPON_CASTS.has(cast) || (cast === undefined && explosion === 'slam');

function describeHit(
    content: Content,
    event: EventOf<'hit'>,
    actors: ActorsById,
    hits: RecentHits,
    landed?: Landed,
): NewEffect[] {
    const { source, target, critical, cause, hand, shots = 1 } = event;
    const position = actors.get(target)?.position;
    if (!position) return [];
    if (event.from !== undefined) return describeSharedHit(content, event.from, target, actors);
    const radius = critical ? 0.9 : 0.5;
    const facing = hits.directionOf(target) ?? 0;
    const at = {
        ...{ position, facing, radius, struck: target },
        ...(source !== target && { user: source }),
        ...(hits.kindOf(target) === 'heavy' && { isHeavy: true }),
        ...(hits.weightOf(target) < 1 && { felt: hits.weightOf(target) }),
    };
    const hitter = actors.get(source);
    // What strikes by itself doesn't look like what they are doing meanwhile.
    const skill = cause === undefined ? hitter?.action?.skill : undefined;
    const vfx =
        hitter && skill !== undefined
            ? getSkillVfx(
                  content,
                  getSkillOfHand(content, hitter, skill, hand),
                  hitter.kind,
                  '',
                  hitter,
                  hand,
              )
            : undefined;
    // Of a fan of several types, each hit looks like the shot that it was.
    const plain: Dressed = { theme: HIT_THEME };
    // What an item deals by itself has no skill to look like, only its type.
    const ofItem =
        cause === 'item' && hitter
            ? getTypeDress(content, event.damageType, hitter.kind)
            : undefined;
    const { theme, look, madeOf } = landed ?? vfx ?? ofItem ?? plain;
    const flown = landed?.style ?? vfx?.cast;
    const pellets = flown !== undefined && isSmallFlight(flown) && { pellets: shots };
    const style = vfx?.impact ?? 'impact';
    const isMelee = !landed && vfx !== undefined && isMeleeSkill(vfx);
    if (look) return [{ ...at, ...pellets, ...(isMelee && { isMelee }), style, theme, look }];
    return [
        {
            ...{ ...at, ...pellets, style, theme: vfx?.impact ? theme : HIT_THEME },
            ...(madeOf && { madeOf }),
        },
    ];
}

/** A hit that runs to someone from whoever it was on, along the last line on its way. */
function describeSharedHit(
    content: Content,
    from: number,
    target: number,
    actors: ActorsById,
): NewEffect[] {
    const struck = actors.get(target);
    const nets = findSharingNets(content, actors.values());
    const { theme = HIT_THEME, last } = findSharedWay(nets, actors.get(from), target) ?? {};
    if (!struck) return [];
    return [
        {
            style: 'netPulse',
            theme,
            position: struck.position,
            radius: getRadius(content, struck),
            height: getNetHeight(content, struck),
            ...(last && {
                origin: last.position,
                originHeight: getNetHeight(content, last),
            }),
        },
    ];
}

function describeExplosion(
    content: Content,
    event: EventOf<'explosion'>,
    actors: ActorsById,
): NewEffect[] {
    const { source, skill, kind, variant, damageType, item, vfx, position, radius, slice } = event;
    const { hand, strength } = event;
    const typeDef = damageType && content.damageTypes?.[damageType];
    // What a damage type or an item sets off looks like them, and the rest like their skill.
    const dress = damageType && getTypeDress(content, damageType, kind);
    const { theme, look, madeOf, explosion } = typeDef
        ? {
              theme:
                  (item !== undefined && getItemDef(content, item).theme) ||
                  (dress ?? typeDef).theme,
              look: dress?.look,
              madeOf: undefined,
              explosion: vfx ?? typeDef.vfx?.explosion ?? 'burst',
          }
        : getSkillVfx(content, skill, kind, variant, actors.get(source), hand);
    if (!explosion) return [];
    // What goes off in the air does so where the body is that it hit.
    const by = actors.get(source);
    const aim = by && findAim(content, actors, by, { position, facing: 0 }, IN_REACH);
    // A shatter is sized by what breaks, so that its ring covers what it hits.
    const size = explosion === 'shatter' ? radius / SHATTER_REACH : radius;
    const made = { ...(look && { look }), ...(madeOf && { madeOf }) };
    return [
        {
            style: explosion,
            theme,
            position,
            radius: size,
            ...slice,
            ...made,
            user: source,
            ...(aim && { aim }),
            ...(strength !== undefined && { strength }),
        },
    ];
}

function describeDeath(
    content: Content,
    { actor, kind, position }: EventOf<'death'>,
    actors: ActorsById,
    hits: RecentHits,
): NewEffect[] {
    const falling: NewEffect = {
        style: 'death',
        theme: createPlainTheme(getActorColor(content, kind)),
        position,
        facing: hits.directionOf(actor) ?? 0,
        radius: getRadius(content, actors.get(actor) ?? { kind, buffs: {} }),
    };
    const special = findActorDefOfKind(content, kind)?.vfx?.death;
    return special ? [{ ...special, position }, falling] : [falling];
}
