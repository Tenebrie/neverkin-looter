import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import type { Stage } from '../stage.ts';
import { between, createStream } from '../stage.ts';

const DUST = 0x9c8a70;
/** Between two clouds of dust, in world units. */
const SPACING = 0.9;

/** Both hind legs at once. The ring shows what it hits: a circle that begins half its radius ahead. */
export const createKick =
    (stage: Stage, looks: Looks): Effect =>
    (effect, { seed }) => {
        const { theme, radius, position, facing } = effect;
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const at = {
            x: position.x + (Math.cos(facing) * radius) / 2,
            y: position.y + (Math.sin(facing) * radius) / 2,
        };
        stage.flash({ theme, position: at }, 90, 0.25, 11);
        stage.shake(effect, 0.6);
        stage.wave({ position: at }, radius * 1.6);
        stage.burst('smoke', 18, effect, {
            speed: [radius * 1.5, radius * 5],
            up: [0.4, 2.2],
            color: () => rgb(DUST, between(0.25, 0.5)),
            life: [0.35, 0.9],
            size: [0.35, 0.75],
            spread: effect.arc * 0.8,
            height: 0.5,
            drag: 4,
        });
        const { fleck } = getLook(looks, effect.look);
        stage.burst((one) => fleck(theme, one), 22, effect, {
            speed: [6, 16],
            up: [2, 8],
            color: () => rgb(theme.main, between(0.4, 0.9)),
            life: [0.4, 0.9],
            size: [0.06, 0.15],
            spread: effect.arc * 0.6,
            height: 0.6,
            drag: 2,
            gravity: 14,
        });
        return ({ progress }) => {
            stage.rings.add([at.x, at.y, radius * 1.05, 0], [progress, seed, 2, 0], hot, main);
            const blink = Math.max(0, 1 - progress * 4);
            if (blink > 0) stage.glows.add([at.x, 1, at.y, radius], rgb(theme.hot, 1.6 * blink));
        };
    };

/** One front hoof, as high as a nose: a small ring that faces whoever got it, and a few flecks of light. */
export const createBoop =
    (stage: Stage, looks: Looks): Effect =>
    (effect, { seed }) => {
        const { theme, radius, position, facing } = effect;
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const at = {
            x: position.x + Math.cos(facing) * radius * 0.72,
            y: position.y + Math.sin(facing) * radius * 0.72,
        };
        stage.flash({ theme, position: at }, 26, 0.12, 5);
        stage.shake(effect, 0.12);
        const { fleck } = getLook(looks, effect.look);
        stage.burst(
            (one) => fleck(theme, one),
            9,
            { position: at, facing },
            {
                speed: [2, 7],
                up: [1, 4],
                color: () => rgb(theme.main, between(0.5, 1.1)),
                life: [0.25, 0.55],
                size: [0.05, 0.11],
                spread: 2.4,
                height: 1.3,
                drag: 3,
                gravity: 9,
            },
        );
        return ({ progress }) => {
            const left = (1 - progress) ** 2;
            stage.glows.add([at.x, 1.3, at.y, 0.5 + progress * 0.9], rgb(theme.hot, 1.4 * left));
            stage.rings.add(
                [at.x, at.y, 0.5 + progress * 0.8, 0],
                [progress, seed, 1, 0],
                hot,
                main,
            );
        };
    };

/** How many of the hits can be seen each second, and how long each. There are fewer than it looks like. */
const PUNCHES = { perSecond: 170, seconds: 0.22 };
/** One in so many is only a wide, faint haze, which hides the hooves behind it now and then. */
const HAZE = 0.3;

/** One hit, as seen from her: where it begins and ends, ahead, to her right and up. */
interface Punch {
    from: { ahead: number; aside: number; up: number };
    to: { ahead: number; aside: number; up: number };
    wide: number;
    strength: number;
    age: number;
}

const createPunch = (radius: number): Punch => {
    // Out of where her hooves are, to all over a circle that faces them.
    const [angle, far] = [Math.random() * Math.PI * 2, Math.sqrt(Math.random())];
    const [aside, up] = [Math.cos(angle) * far, Math.sin(angle) * far];
    const isHaze = Math.random() < HAZE;
    return {
        from: { ahead: between(0, 0.75), aside: aside * 0.3, up: 1.75 + up * 0.35 },
        to: { ahead: radius * between(0.42, 0.74), aside: aside * 0.5, up: 1.7 + up * 0.5 },
        wide: isHaze ? between(0.2, 0.32) : between(0.05, 0.11),
        strength: isHaze ? 0.5 : between(0.7, 1),
        age: 0,
    };
};

/** So many hits that nobody can count them: a blur from her legs to whoever is in front of her, with pops in it. */
export const createBoxing =
    (stage: Stage, looks: Looks): Effect =>
    (effect) => {
        const [hot, main] = [rgb(effect.theme.hot, 1.1), rgb(effect.theme.main, 0.8)];
        const { fleck } = getLook(looks, effect.look);
        const punches = createStream(PUNCHES.perSecond);
        let shown: Punch[] = [];
        return ({ position, facing, radius, theme, left }, seconds) => {
            const [x, z] = [Math.cos(facing), Math.sin(facing)];
            const place = ({ ahead, aside, up }: Punch['from']) =>
                [
                    position.x + x * ahead - z * aside,
                    up,
                    position.y + z * ahead + x * aside,
                ] as const;
            for (const punch of shown) punch.age += seconds / PUNCHES.seconds;
            shown = shown.filter(({ age }) => age < 1);
            // Once she stops, those on their way still get there.
            for (let i = left === undefined ? punches(seconds) : 0; i > 0; i--) {
                const punch = createPunch(radius);
                shown.push(punch);
                if (Math.random() > 0.08) continue;
                const [atX, height, atZ] = place(punch.to);
                stage.burst(
                    (one) => fleck(theme, one),
                    1,
                    { position: { x: atX, y: atZ }, facing },
                    {
                        ...{ speed: [2, 6], up: [0.5, 3], life: [0.2, 0.45] },
                        ...{ size: [0.04, 0.09], spread: 2.6, height },
                        ...{ drag: 3, gravity: 9 },
                        color: () => rgb(theme.main, between(0.5, 1.1)),
                    },
                );
            }
            for (const { from, to, wide, strength, age } of shown) {
                const mix = (part: number) => ({
                    ahead: from.ahead + (to.ahead - from.ahead) * part,
                    aside: from.aside + (to.aside - from.aside) * part,
                    up: from.up + (to.up - from.up) * part,
                });
                // It is long at once, and only then draws after itself, or it would be seen to fly.
                const there = Math.min(1, age * 7) * (1 - age) * strength;
                stage.blurs.add(
                    [...place(mix(age * 0.35)), wide],
                    [...place(mix(Math.min(1, 0.6 + age))), there],
                    hot,
                    main,
                );
                if (age > 0.4 && strength > 0.92)
                    stage.glows.add([...place(to), 0.4], rgb(theme.hot, 1.5 * (1 - age)));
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
            stage.burst('shards', 3, behind, {
                speed: [1, 4],
                up: [1.5, 4],
                color: () => rgb(theme.main, between(0.5, 1)),
                life: [0.3, 0.7],
                size: [0.05, 0.1],
                spread: 2.2,
                height: 0.2,
                drag: 2,
                gravity: 9,
            });
        };
    };
