import { rgb } from '../instances.ts';
import type { EffectView } from '../../renderer.ts';
import type { Draw, Effect } from '../effects.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import type { HitView } from '../looks/elementLook.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, easeOut } from '../stage.ts';

/** From this radius on it is where the sap lands, and below it is someone who gets some. */
const SPLASH_RADIUS = 2;
/** Strands of sap that climb someone, and how many lights make each look like one. */
const [STRANDS, BEADS] = [3, 30];

/** Sap that bursts where it lands: a crown of drops and a wave of light. Nothing stays, as the place itself does nothing. */
function splash(stage: Stage, effect: EffectView, seed: number): Draw {
    const { position, radius, theme } = effect;
    const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
    stage.flash(effect, 50, 0.35, 6 + radius * 2);
    const drop = () => rgb(Math.random() < 0.5 ? theme.main : theme.hot, between(0.8, 1.6));
    stage.burst('dew', Math.ceil(radius * 9), effect, {
        ...{ speed: [radius * 0.5, radius * 1.3], up: [2.5, 5.5], life: [0.5, 0.95] },
        ...{ size: [0.04, 0.1], color: drop, from: 0.3, height: 0.2, drag: 0.8, gravity: 10 },
    });
    stage.burst('sparks', Math.ceil(radius * 14), effect, {
        ...{ speed: [radius * 0.4, radius * 1.8], up: [0.6, 3], life: [0.4, 0.9] },
        ...{ size: [0.02, 0.045], color: drop, from: 0.3, height: 0.2, drag: 2.4 },
    });
    return ({ progress }) => {
        const { x, y } = position;
        stage.rings.add([x, y, radius * 1.1, 0], [progress, seed, 1.3, 0], hot, main);
        const left = (1 - progress) ** 3;
        stage.glows.add([x, 0.5, y, radius * 0.8], rgb(theme.hot, 1.1 * left));
    };
}

/** Strands of sap that wind up around someone, draw closer and sink into their chest, which glows as they do. */
function climb(stage: Stage, { theme, radius }: EffectView, seed: number): Draw {
    return ({ position: { x, y }, progress }) => {
        for (let strand = 0; strand < STRANDS; strand++)
            for (let bead = 0; bead < BEADS; bead++) {
                // The tail starts later and arrives last, so that it is drawn in after the head.
                const way = progress * 1.75 - bead * 0.011 - strand * 0.08;
                if (way <= 0 || way >= 1) continue;
                const angle = seed + (strand / STRANDS) * Math.PI * 2 + way * 7;
                const out = radius * 0.75 * (1 - way ** 3);
                const thin = 1 - bead / BEADS;
                const shine = thin ** 1.5 * Math.min(1, way * 6, (1 - way) * 8);
                stage.glows.add(
                    [
                        x + Math.cos(angle) * out,
                        0.15 + 1.65 * way ** 0.75,
                        y + Math.sin(angle) * out,
                        0.1 + 0.06 * thin,
                    ],
                    rgb(bead < 4 ? theme.hot : theme.main, 0.95 * shine),
                );
            }
        const filled = Math.max(0, Math.min(1, (progress - 0.4) * 4)) * (1 - progress) * 1.6;
        stage.glows.add([x, 1.7, y, radius * 0.9], rgb(theme.main, 0.9 * filled));
    };
}

/** Sapflow: sap that bursts where it lands, and climbs into whoever it heals. */
export const createBloom =
    (stage: Stage): Effect =>
    (effect, { seed }) =>
        (effect.radius >= SPLASH_RADIUS ? splash : climb)(stage, effect, seed);

/**
 * A soft glow that opens around someone and rises off them, or what their healing's look does to whoever it lands on. It
 * happens often, so it neither flashes nor shakes.
 */
export const createMend =
    (stage: Stage, looks: Looks): Effect =>
    (effect, { seed, share }) => {
        const { theme } = effect;
        if (effect.look) {
            // It goes into all of them rather than to where something met them.
            const { hit } = getLook(looks, effect.look);
            const place = (now: EffectView): HitView => {
                const level = now.follows === undefined ? undefined : stage.findLevel(now.follows);
                return { ...now, level: level ?? CHEST };
            };
            const draw = hit(place(effect), { share, seed, isBlow: false, size: 1 });
            return draw && ((now, seconds) => draw(place(now), seconds));
        }
        stage.burst('sparks', 9, effect, {
            speed: [0.1, 0.5],
            up: [0.9, 2.2],
            color: () => rgb(Math.random() < 0.3 ? theme.hot : theme.main, between(0.9, 1.9)),
            life: [0.5, 0.9],
            size: [0.05, 0.09],
            from: effect.radius,
            height: 0.4,
            drag: 1.5,
            swirl: 0.6,
        });
        return ({ position: { x, y }, radius, progress }) => {
            const left = (1 - progress) ** 2 * share;
            const size = radius * (0.8 + 0.7 * easeOut(progress));
            stage.glows.add([x, CHEST, y, size * 2.2], rgb(theme.main, 0.55 * left));
            stage.rings.add(
                [x, y, size, 0],
                [progress, 0, 0.9 * left, 0],
                rgb(theme.hot),
                rgb(theme.main),
            );
        };
    };
