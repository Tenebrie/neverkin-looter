import type { FlyingEffect } from '../effects.ts';
import { getBodyLeft, getBurst } from '../flightEnds.ts';
import { rgb } from '../instances.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import type { Stage } from '../stage.ts';
import { between, createStream } from '../stage.ts';

/** How many grains are seen of each pellet, how far beside its way they fly, in radians, and behind it, in metres. */
const GRAINS = { count: 5, aside: 0.055, behind: 0.9 };
/** Of the smoke in front of the muzzle, whatever is fired. */
const SMOKE = [0.42, 0.4, 0.38, 0] as const;

/**
 * One pellet of many that are fired at once: a few grains, each a short bright streak on a way of its own, so that all of
 * them together are a cloud rather than so many bullets. Every one adds to the blast in front of the muzzle and to the
 * kick, so more of them are a larger one.
 */
export const createPellets =
    (stage: Stage, looks: Looks): FlyingEffect =>
    (effect, { share, getLevel }) => {
        const { position, facing, radius, theme, height = 1.8 } = effect;
        const look = getLook(looks, effect.look);
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        // Where a weapon ends that is held out ahead.
        const [ahead, high] = [height * 0.5, height * 0.66];
        const muzzle = { x: position.x + x * ahead, y: position.y + z * ahead };
        stage.flash({ theme, position: muzzle }, 16 * share, 0.1, 6);
        stage.shake(effect, 0.06 * share);
        const blast = { position: muzzle, facing };
        stage.burst('sparks', Math.ceil(12 * share), blast, {
            ...{ speed: [4, 14], up: [-0.8, 2.2], life: [0.08, 0.24], size: [0.02, 0.045] },
            color: () => rgb(theme.hot, between(1.4, 3)),
            ...{ spread: 0.35, height: high, drag: 6, stretch: 0.05 },
        });
        stage.burst('smoke', Math.ceil(3 * share), blast, {
            ...{ speed: [1.5, 5], up: [0.1, 0.7], life: [0.35, 0.8], size: [0.14, 0.3] },
            color: () => SMOKE,
            ...{ spread: 0.3, height: high, drag: 4 },
        });
        const grains = Array.from({ length: GRAINS.count }, (_, index) => ({
            heading: facing + between(-GRAINS.aside, GRAINS.aside),
            // The first one is where the pellet is, so that what it hits is hit by something.
            behind: index === 0 ? 0 : between(0.1, GRAINS.behind),
            rise: between(-0.22, 0.22),
            size: between(0.6, 1.15),
        }));
        const [hot, main] = [rgb(theme.hot, 2), rgb(theme.main, 1.3)];
        const sparks = createStream(16 * share);
        return ({ part, drift, ended }, { position: from }, seconds) => {
            const shown = getBodyLeft(ended);
            const out = radius * part;
            if (part < 0.22 && !ended) {
                const left = 1 - part / 0.22;
                stage.glows.add(
                    [muzzle.x, high, muzzle.y, 1.1 * left],
                    rgb(theme.hot, left * share * 0.5),
                );
            }
            const place = (grain: (typeof grains)[number], far: number) => {
                const heading = grain.heading + (drift?.turn ?? 0);
                const sunk = (Math.min(high, 1.1) - high) * Math.min(1, far / radius);
                const level = getLevel(far, high + sunk) + grain.rise * Math.min(1, far / radius);
                return [
                    from.x + Math.cos(heading) * far,
                    level,
                    from.y + Math.sin(heading) * far,
                ] as const;
            };
            for (const grain of grains) {
                const far = out - grain.behind;
                if (far <= ahead || shown <= 0) continue;
                const long = Math.min(far - ahead, 0.55 * grain.size);
                stage.blurs.add(
                    [...place(grain, far - long), 0.022 * grain.size],
                    [...place(grain, far), 0.95 * shown],
                    hot,
                    main,
                );
                stage.glows.add(
                    [...place(grain, far), 0.075 * grain.size],
                    rgb(theme.hot, 0.9 * shown),
                );
            }
            // What it is made of comes off on the way, and tells one type from another.
            for (let i = sparks(seconds); i > 0 && out > ahead; i--)
                look.spark(theme, {
                    position: [...place(grains[0]!, out)],
                    velocity: [x * 3 + between(-1, 1), between(-0.3, 1.2), z * 3 + between(-1, 1)],
                    life: between(0.2, 0.45),
                    size: between(0.016, 0.03),
                    color: rgb(theme.hot, between(1.5, 3)),
                });
            const burst = getBurst(ended);
            if (burst > 0 && ended) {
                const spot = place(grains[0]!, Math.max(ahead, radius * ended.part - 0.3));
                stage.glows.add(
                    [...spot, 0.7 - 0.3 * burst],
                    rgb(theme.hot, 1.5 * burst * share * look.bright),
                );
            }
        };
    };
