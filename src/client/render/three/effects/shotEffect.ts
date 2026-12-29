import type { Vec2 } from '../../../../sim/world.ts';
import type { EffectView } from '../../renderer.ts';
import type { DrawFlight, FlightStart, FlyingEffect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Flying, Look } from '../looks/elementLook.ts';
import { FADE_IN, getPointAlong, getPower } from '../looks/elementLook.ts';
import { getBodyLeft, getBurst, getEmission, getLightLeft } from '../flightEnds.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import { touchGround } from '../looks/groundLook.ts';
import type { Stage } from '../stage.ts';
import { ENDLESS } from '../trailRibbons.ts';
import { between } from '../stage.ts';
import { WEIGHTS } from '../strikeWeights.ts';

/** Where something leaves a weapon: how far ahead of its user, how high, and how far from its way that is on the ground. */
interface Muzzle {
    ahead: number;
    high: number;
    aside: Vec2;
}
/** That of any weapon that is held out ahead. */
const guessMuzzle = ({ height = 1.8 }: EffectView): Muzzle => ({
    ahead: height * 0.5,
    high: height * 0.7,
    aside: { x: 0, y: 0 },
});

/** An attack over a wider angle than this goes to all sides, rather than where the weapon points. */
const ALL_AROUND = Math.PI;
export const isAllAround = ({ arc }: EffectView): boolean => arc > ALL_AROUND;
/** The furthest that a weapon may end from the way of what it shoots, in metres. Else its user is doing something else with it. */
const FURTHEST_ASIDE = 1.8;
/** One of several that fly as one and wind around each other. */
interface Strand {
    /** See `PartStart.size`. */
    size: number;
    /** How far it is from their middle, in metres, and where around that it begins, in radians. */
    wide: number;
    phase: number;
    /** How far it flies behind the first, in metres. */
    behind: number;
}
const ALONE: readonly Strand[] = [{ size: 1, wide: 0, phase: 0, behind: 0 }];
/**
 * A heavy shot is more of the same rather than a larger one, whose details would only be coarser: one down the middle, and
 * finer ones around it.
 */
const BUNDLE: readonly Strand[] = [
    { size: 1.25, wide: 0.04, phase: 0, behind: 0 },
    { size: 0.9, wide: 0.2, phase: 1.6, behind: 0.45 },
    { size: 0.75, wide: 0.27, phase: 4.4, behind: 0.85 },
];
/** The share of each shot from which on they are few enough at once for that, up to three. */
const FEW = 0.55;
/** How far they fly for each radian that they wind, and until they are as far apart as they get, in metres. */
const WINDS = { every: 0.85, opens: 1.8 };
/** Metres in which those of a bunch get as far apart as they fly, and how much closer together they leave the weapon. */
const OPENS = { within: 1.6, closer: 0.6 };

/** Where the weapon in their hand ends, or any that is held out ahead. */
export function findMuzzle(stage: Stage, effect: EffectView): Muzzle {
    const { user, facing, position, isLeft } = effect;
    const usual = guessMuzzle(effect);
    const find = stage.watchWeaponEnd(isLeft ? 'offHand' : undefined);
    const tip = user === undefined ? undefined : find({ follows: user, facing })?.tip;
    if (!tip) return usual;
    // Not behind their body, wherever they swing it.
    const away = Math.hypot(tip.x - position.x, tip.z - position.y);
    const found = { ahead: Math.max(usual.ahead * 0.8, away), high: Math.max(0.4, tip.y) };
    const from = placeAhead(effect, found.ahead);
    const aside = { x: tip.x - from.x, y: tip.z - from.y };
    const isAimed = !isAllAround(effect) && Math.hypot(aside.x, aside.y) < FURTHEST_ASIDE;
    return { ...found, aside: isAimed ? aside : usual.aside };
}

/** What is so far ahead of whoever it comes from. */
export const placeAhead = ({ position, facing }: EffectView, ahead: number) => ({
    x: position.x + Math.cos(facing) * ahead,
    y: position.y + Math.sin(facing) * ahead,
});

interface ShotLook {
    look: Look;
    muzzle: Muzzle;
    /** See `PartStart.size`. */
    size: number;
    /** How much higher it ends than it would by itself, in metres, so that those of a cloud aren't all in one plane. */
    rises: number;
    /** What flies, all of it as large as `size` says. Only one if left out. */
    strands?: readonly Strand[];
    /** How far ahead of where it is it is seen, in metres, or behind, so that those of a bunch aren't all in one line. */
    leads?: number;
}

/**
 * What flies on once it was shot, which looks like what it is made of. One with an `edge` lights up there, and flies on
 * brighter and thicker. It lights the ground on its way, and a heavy one also everyone beside it.
 */
export function flyShot(
    stage: Stage,
    looks: Looks,
    effect: EffectView,
    { seed, share, getLevel }: FlightStart,
    { look, muzzle, size, rises, leads = 0, strands = ALONE }: ShotLook,
): DrawFlight {
    const { facing, radius, theme, edge = Infinity, isHeavy = false } = effect;
    const [x, z] = [Math.cos(facing), Math.sin(facing)];
    const { ahead, high, aside } = muzzle;
    // From its place in the bunch to the middle of that, and from there to the muzzle.
    const { aside: placed = 0 } = effect;
    const inwards = { x: z * placed, y: -x * placed };
    const toMuzzle = { x: aside.x - inwards.x, y: aside.y - inwards.y };
    /** How far it is from its way after so many metres. The weapon isn't on that, so it flies straight to where that ends. */
    const getAside = (flown: number): Vec2 => {
        const left = 1 - Math.min(1, flown / (radius - ahead));
        const closer = OPENS.closer * (1 - Math.min(1, flown / OPENS.within)) ** 2;
        return {
            x: toMuzzle.x * left + inwards.x * closer,
            y: toMuzzle.y * left + inwards.y * closer,
        };
    };
    const fadeIn = FADE_IN * size;
    // A heavy one lights the ground around it, so it does so more softly, or nothing else would be seen of it.
    const lit = Math.min(1, size) * (isHeavy ? 0.75 : 1);
    const drawn = strands.map((strand, index) => {
        const start = { theme, seed: seed + index * 11.3, share, size: size * strand.size };
        const trail = look.trail({
            ...start,
            // One that bursts at the end is all there until then.
            range: isHeavy ? ENDLESS : radius - ahead,
            edge: radius * edge - ahead,
        });
        /** How far to the right of their middle it is after so many metres, and how far above. */
        const windAt = (flown: number) => {
            const wide = strand.wide * Math.min(1, flown / WINDS.opens);
            const turned = strand.phase + seed + flown / WINDS.every;
            return { right: Math.cos(turned) * wide, up: Math.sin(turned) * wide };
        };
        return {
            behind: strand.behind,
            size: start.size,
            trail,
            bodyParts: [look.body(start), look.coating(start)],
            windAt,
        };
    });
    const ground = touchGround(stage, looks, effect);
    return ({ part: progress, ended }, { position: from }, seconds) => {
        const out = Math.max(ahead, radius * progress + leads * Math.min(1, progress * 5));
        // It flares up as it charges, and settles above what it was.
        const flare = progress >= edge ? Math.max(0, 1 - (progress - edge) / 0.15) : undefined;
        const flown = out - ahead;
        // By how far it is, not by how long it has flown, or it would sink before it sets off.
        const sinks = Math.min(1, flown / (radius - ahead));
        const level = getLevel(out, high + (Math.min(high, 1.2) - high) * sinks) + rises * sinks;
        const [off, next] = [getAside(flown), getAside(flown + 0.1)];
        const turn = Math.atan2((next.y - off.y) * x - (next.x - off.x) * z, 0.1);
        const flying: Flying = {
            at: [from.x + x * out + off.x, level, from.y + z * out + off.y],
            ...{ yaw: facing + turn, pitch: 0, flown },
            shown: Math.min(1, flown / fadeIn) * getBodyLeft(ended),
            ...(flare === undefined
                ? { length: 0.9 * size, thick: 0.09 * size }
                : { length: 1.3 * size, thick: (0.15 + 0.1 * flare) * size, flare }),
            isLaying: getEmission(ended) > 0,
        };
        for (const strand of drawn) {
            const far = flown - strand.behind;
            // It leaves the weapon after the first.
            if (far < 0) continue;
            const [wind, on] = [strand.windAt(far), strand.windAt(far + 0.1)];
            const [atX, atY, atZ] = getPointAlong(flying, -strand.behind);
            const larger = strand.size / size;
            const own: Flying = {
                ...flying,
                flown: far,
                shown: Math.min(1, far / fadeIn) * getBodyLeft(ended),
                at: [atX - z * wind.right, atY + wind.up, atZ + x * wind.right],
                yaw: flying.yaw + Math.atan2(on.right - wind.right, 0.1),
                pitch: Math.atan2(on.up - wind.up, 0.1),
                ...{ length: flying.length * larger, thick: flying.thick * larger },
            };
            strand.trail(own, seconds);
            if (own.shown > 0) for (const draw of strand.bodyParts) draw(own, seconds);
        }
        const isStrong = isHeavy || flare !== undefined;
        const light =
            (isStrong ? WEIGHTS.charged : WEIGHTS.flying) *
            getPower(flying) *
            Math.min(1, flown / fadeIn) *
            lit *
            getLightLeft(ended) *
            share;
        if (isStrong) ground.shineAround(flying.at, 2.9 * lit, light);
        else ground.shine(flying.at[0], flying.at[2], 2 * Math.sqrt(size), light);
        const burst = getBurst(ended);
        if (burst > 0 && ended) {
            // Where it hit, even if it was seen further on, and on this side, so that the body it hit doesn’t hide it.
            const back = Math.max(ahead, radius * ended.part) - out;
            stage.glows.add(
                [...getPointAlong(flying, back - 0.3), (1.15 - 0.55 * burst) * size],
                rgb(theme.hot, 2 * burst * share * look.bright),
            );
        }
    };
}

/**
 * Something shot from a weapon: a flash where it leaves, and what flies on, but for the parts of its `own`. Those of a fan
 * share one flash between them.
 */
export const createShot =
    (stage: Stage, looks: Looks, own?: (look: Look) => Partial<Look>): FlyingEffect =>
    (effect, start) => {
        const { facing, theme } = effect;
        const usual = getLook(looks, effect.look);
        const look = getLook(looks, effect.look, own?.(usual));
        // One of so many, as `share` goes by the root of that.
        const part = start.share ** 2;
        const muzzle = guessMuzzle(effect);
        const { high } = muzzle;
        const at = placeAhead(effect, muzzle.ahead);
        stage.flash({ theme, position: at }, 14 * part, 0.1, 5);
        stage.burst(
            'sparks',
            Math.ceil(9 * part),
            { position: at, facing },
            {
                speed: [3, 10],
                up: [-0.6, 1.6],
                color: () => rgb(theme.hot, between(1.2, 2.6)),
                life: [0.08, 0.2],
                size: [0.02, 0.045],
                spread: 0.8,
                height: high,
                drag: 6,
                stretch: 0.05,
            },
        );
        const strands = effect.isHeavy && start.share > FEW ? BUNDLE : ALONE;
        const draw = flyShot(stage, looks, effect, start, {
            ...{ look, muzzle, size: 1, rises: 0, strands },
        });
        return (flight, now, seconds) => {
            const { part: progress, ended } = flight;
            if (progress < 0.18 && !ended) {
                const left = 1 - progress / 0.18;
                stage.glows.add([at.x, high, at.y, 0.9 * left], rgb(theme.hot, left * part));
            }
            draw(flight, now, seconds);
        };
    };
