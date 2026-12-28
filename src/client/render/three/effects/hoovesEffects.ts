import type { EffectView } from '../../renderer.ts';
import type { ReusedFour } from '../instances.ts';
import { createFour, rgb, setFour, setRgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, easeOut } from '../stage.ts';
import type { Look } from '../looks/elementLook.ts';
import { touchGround } from '../looks/groundLook.ts';
import { getAreaWeight } from '../strikeWeights.ts';
import type { SweptArea } from '../sweptAreas.ts';
import { TRACE } from '../sweptFloor.ts';

const DUST = 0x9c8a70;
/** Between two clouds of dust, in world units. */
const SPACING = 0.9;

type Place = EffectView['position'];

/** Where the hooves strike of whoever has none that can be found: this far ahead, and this far to either side, in metres. */
const HOOVES = { ahead: 1.25, aside: 0.3, height: 0.95 };
/** How far each of them is seen to go on, as a part of how far the kick reaches, and how much of its time that takes. */
const STRIKE = { goes: 0.55, takes: 0.45, thick: 0.2 };
/** The dent below each, in metres, and how heavy it is compared with all of the kick. */
const DENT = { radius: 0.95, share: 0.6 };

/** How high someone is shoved, in metres. */
const HIP = 0.76;

/** What has all the weight of a body behind it: light, a camera that feels it, and pieces that fly the way it goes. */
function strikeHard(
    stage: Stage,
    look: Look,
    effect: EffectView,
    {
        at,
        points,
        height,
        pieces,
    }: { at: Place; points: readonly Place[]; height: number; pieces: number },
): void {
    const { theme, radius, facing, arc } = effect;
    stage.flash({ theme, position: at }, 90, 0.25, 11);
    stage.shake(effect, 0.6);
    stage.wave({ position: at }, radius * 1.6);
    for (const position of points)
        stage.burst(
            (one) => look.fleck(theme, one),
            Math.ceil(pieces / points.length),
            { position, facing },
            {
                speed: [6, 16],
                up: [1, 6],
                color: () => rgb(theme.main, between(0.4, 0.9)),
                life: [0.4, 0.9],
                size: [0.06, 0.15],
                spread: arc * 0.45,
                height,
                drag: 2,
                gravity: 14,
            },
        );
}

/**
 * Both hind legs at once. Two hooves strike, and the push of them rolls on over all of the circle that it hits, whose middle
 * is half its radius ahead, the way that everyone flies.
 */
export const createKick =
    (stage: Stage, looks: Looks): Effect =>
    (effect, { seed, share }) => {
        const { theme, radius, position, facing } = effect;
        const look = getLook(looks, effect.look);
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        const place = (ahead: number, aside = 0): Place => ({
            x: position.x + x * ahead - z * aside,
            y: position.y + z * ahead + x * aside,
        });
        // From where the feet are, on every body. Someone on two legs kicks with one of them.
        const feet = stage.findKick(effect).map((foot) => {
            const [dx, dy] = [foot.x - position.x, foot.z - position.y];
            return { ahead: dx * x + dy * z, aside: dy * x - dx * z, height: foot.y };
        });
        const [one, other] = feet;
        const ahead = Math.min(radius, Math.max(0.4, one?.ahead ?? HOOVES.ahead));
        const height = one?.height ?? HOOVES.height;
        // Both sides of the line that she kicks along, or on it if there is only one.
        const apart = one && other ? Math.abs(one.aside - other.aside) / 2 : HOOVES.aside;
        const sides = one && !other ? [0] : [-apart, apart];
        const at = place(radius / 2);
        const hooves = sides.map((side) => place(ahead, side));
        strikeHard(stage, look, effect, { at, points: hooves, height, pieces: 22 });

        const strength = 0.55 + 0.45 * share;
        const pushed: SweptArea = {
            ...{ ...at, facing, radius, way: 'out', theme, seed, strength },
            source: {
                behind: radius / 2 - ahead,
                apart: sides.length > 1 ? apart : 0,
                height,
                straight: 1,
            },
        };
        look.swept.air(pushed);
        look.swept.trace(pushed);
        const ground = touchGround(stage, looks, effect);
        const weight = getAreaWeight(radius) * DENT.share * share;
        for (const [index, hoof] of hooves.entries())
            ground.leave('slam', {
                ...{ ...hoof, angle: facing, seed: seed + index * 3 },
                ...{ radius: DENT.radius, weight },
            });

        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const coats = hooves.map((_, index) => look.coating({ theme, seed: seed + index, share }));
        const drawFlare = ground.flare(at.x, at.y, radius * 1.3, weight);
        return ({ progress }, seconds) => {
            drawFlare(seconds);
            const gone = Math.min(1, progress / STRIKE.takes);
            const left = (1 - gone) ** 1.5;
            if (left <= 0.01) return;
            // Straight on from each hoof, and drawn after what is in front.
            const front = ahead + (radius * 1.5 - ahead) * STRIKE.goes * easeOut(gone);
            const back = ahead - 0.3 + (front - ahead) * 0.6 * gone;
            const length = front - back;
            for (const [index, side] of sides.entries()) {
                // They spread a little, as the legs do.
                const wide = side * (1 + 0.8 * easeOut(gone));
                const [tip, end] = [place(front, wide), place(back, side)];
                stage.lights.add(
                    [tip.x, height, tip.y, 0],
                    [end.x, height, end.y, STRIKE.thick * 1.6],
                    [2 * left * look.bright, 0.4, 0, 0],
                    ...[hot, main],
                );
                const middle = place((front + back) / 2, (wide + side) / 2);
                coats[index]?.(
                    {
                        at: [middle.x, height, middle.y],
                        ...{ yaw: Math.atan2(tip.y - end.y, tip.x - end.x), pitch: 0, length },
                        ...{ thick: STRIKE.thick * left, flown: front - ahead, shown: left },
                        isLaying: false,
                    },
                    seconds,
                );
                const blink = Math.max(0, 1 - progress * 5);
                const hoof = hooves[index];
                if (blink > 0 && hoof)
                    stage.glows.add([hoof.x, height, hoof.y, 0.75], rgb(theme.hot, 1.5 * blink));
            }
        };
    };

/** Something heavy that is pushed into whoever is in front, over the slice that it hits. */
export const createShove =
    (stage: Stage, looks: Looks): Effect =>
    (effect, { seed, share }) => {
        const { theme, radius, position, facing, arc } = effect;
        const look = getLook(looks, effect.look);
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        const at = { x: position.x + (x * radius) / 2, y: position.y + (z * radius) / 2 };
        strikeHard(stage, look, effect, { at, points: [at], height: HIP, pieces: 12 });
        const pushed: SweptArea = {
            ...{ ...position, facing, radius, arc, way: 'ahead', theme, seed },
            strength: 0.55 + 0.45 * share,
            weapon: { reach: radius * 0.45, height: HIP, passed: 1 },
        };
        look.swept.air(pushed);
        look.swept.trace({ ...pushed, strength: pushed.strength * TRACE });
        return ({ progress }) => {
            const blink = Math.max(0, 1 - progress * 4);
            if (blink > 0)
                stage.glows.add([at.x, HIP, at.y, radius * 0.5], rgb(theme.hot, 1.1 * blink));
        };
    };

/** How many of the hits can be seen each second, and how long each. There are fewer than it looks like. */
const PUNCHES = { perSecond: 170, seconds: 0.22 };
/** One in so many is only a wide, faint haze, which hides the hooves behind it now and then. */
const HAZE = 0.3;

type Point = readonly [x: number, height: number, y: number];

/** One hit. It stays where it was thrown, wherever she goes meanwhile. */
interface Punch {
    from: Point;
    to: Point;
    wide: number;
    strength: number;
    age: number;
}

const createPunch = ({ position, facing, radius }: EffectView): Punch => {
    const [x, z] = [Math.cos(facing), Math.sin(facing)];
    const place = (ahead: number, aside: number, up: number): Point => [
        position.x + x * ahead - z * aside,
        up,
        position.y + z * ahead + x * aside,
    ];
    // Out of where her hooves are, to all over a circle that faces them.
    const [angle, far] = [Math.random() * Math.PI * 2, Math.sqrt(Math.random())];
    const [aside, up] = [Math.cos(angle) * far, Math.sin(angle) * far];
    const isHaze = Math.random() < HAZE;
    return {
        from: place(between(0, 0.75), aside * 0.3, 1.75 + up * 0.35),
        to: place(radius * between(0.42, 0.74), aside * 0.5, 1.7 + up * 0.5),
        wide: isHaze ? between(0.2, 0.32) : between(0.05, 0.11),
        strength: isHaze ? 0.5 : between(0.7, 1),
        age: 0,
    };
};

/** So many hits that nobody can count them: a blur from her legs to whoever is in front of her, with pops in it. */
export const createBoxing =
    (stage: Stage, looks: Looks): Effect =>
    ({ look, theme }) => {
        const [hot, main] = [rgb(theme.hot, 1.1), rgb(theme.main, 0.8)];
        const { fleck } = getLook(looks, look);
        const punches = createStream(PUNCHES.perSecond);
        let shown: Punch[] = [];
        const [begins, ends, shine] = [createFour(), createFour(), createFour()];
        return (effect, seconds) => {
            for (const punch of shown) punch.age += seconds / PUNCHES.seconds;
            shown = shown.filter(({ age }) => age < 1);
            // Once she stops, those on their way still get there.
            for (let i = effect.left === undefined ? punches(seconds) : 0; i > 0; i--) {
                const punch = createPunch(effect);
                shown.push(punch);
                if (Math.random() > 0.08) continue;
                const [x, height, y] = punch.to;
                stage.burst(
                    (one) => fleck(theme, one),
                    1,
                    { position: { x, y }, facing: effect.facing },
                    {
                        ...{ speed: [2, 6], up: [0.5, 3], life: [0.2, 0.45] },
                        ...{ size: [0.04, 0.09], spread: 2.6, height },
                        ...{ drag: 3, gravity: 9 },
                        color: () => rgb(theme.main, between(0.5, 1.1)),
                    },
                );
            }
            for (const { from, to, wide, strength, age } of shown) {
                const setAlong = (out: ReusedFour, part: number, w: number) =>
                    setFour(
                        out,
                        from[0] + (to[0] - from[0]) * part,
                        from[1] + (to[1] - from[1]) * part,
                        from[2] + (to[2] - from[2]) * part,
                        w,
                    );
                // It is long at once, and only then draws after itself, or it would be seen to fly.
                const there = Math.min(1, age * 7) * (1 - age) * strength;
                stage.blurs.add(
                    setAlong(begins, age * 0.35, wide),
                    setAlong(ends, Math.min(1, 0.6 + age), there),
                    hot,
                    main,
                );
                if (age > 0.4 && strength > 0.92)
                    stage.glows.add(
                        setFour(ends, to[0], to[1], to[2], 0.4),
                        setRgb(shine, theme.hot, 1.5 * (1 - age)),
                    );
            }
        };
    };

/** Dust and leaves wherever her hooves touch the ground. */
export const createHooves =
    (stage: Stage): Effect =>
    ({ theme }) => {
        let last: { x: number; y: number } | undefined;
        return ({ position, facing }) => {
            const { x, y } = position;
            if (last && Math.hypot(x - last.x, y - last.y) < SPACING) return;
            last = { x, y };
            const behind = { position, facing: facing + Math.PI };
            stage.burst('smoke', 3, behind, {
                speed: [0.5, 2.5],
                up: [0.2, 1],
                color: () => rgb(DUST, between(0.2, 0.4)),
                life: [0.3, 0.6],
                size: [0.25, 0.5],
                spread: 1.8,
                height: 0.15,
                drag: 4,
            });
            stage.burst('leaves', 6, behind, {
                speed: [1, 4],
                up: [1.5, 4],
                color: () => rgb(theme.main, between(0.5, 1)),
                life: [0.45, 0.95],
                size: [0.05, 0.1],
                spread: 2.2,
                height: 0.2,
                drag: 2.4,
                gravity: 2.5,
            });
        };
    };
