import type { Four } from '../instances.ts';
import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import { touchGround } from '../looks/groundLook.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';
import { WEIGHTS } from '../strikeWeights.ts';
import { createSweptGround } from '../groundMarks.ts';
import { TRACE } from '../sweptFloor.ts';
import { followWeapon, getPassed } from '../sweeps.ts';
import { EDGE_HEIGHT } from '../sweptAir.ts';
import { EFFECT_SECONDS } from '../../renderer.ts';

/** How many sparks fly off an edge of that length, in metres, and the most of them. */
const [SPARKS, USUAL_EDGE, MOST_SPARKS] = [34, 5.6, 110];

/**
 * A blade that swings the way its user does, with sparks along its edge, both of what it is made of. One with an `edge`
 * also lights up all of the ground that it hits, however large that is, and most where it is strongest.
 */
export function createSlash(stage: Stage, looks: Looks): Effect {
    const ground = stage.layer(createSweptGround(stage.scene));

    return (effect, { seed, share }) => {
        const { position, facing, arc, radius, theme, edge, aim, user } = effect;
        const met = aim && stage.findLevel(aim.at, user);
        const { x, y } = position;
        const turn = stage.getSweep(effect);
        const look = getLook(looks, effect.look);
        const findWeapon = followWeapon(stage, effect, turn);
        const weapon = findWeapon(0);
        const strength = 0.55 + 0.45 * share;
        const swept = { x, y, facing, radius, arc, way: turn, weapon, theme, seed, strength };
        look.swept.air(swept);
        look.swept.trace({ ...swept, strength: swept.strength * TRACE });
        // As many on each metre of a longer edge.
        const sparks = Math.min(MOST_SPARKS, Math.round((SPARKS * radius * arc) / USUAL_EDGE));

        // As high as whoever swings holds the blade, or lower for whom it goes down to.
        const level = met === undefined ? 1.55 : Math.min(1.55, met + 0.15);
        const isLow = level < 0.9;
        for (let i = 0; i < sparks; i++) {
            // Follow the blade's edge as it passes.
            const part = Math.random();
            const angle = facing + (part - 0.5) * arc * turn;
            const at = radius * between(0.75, 1);
            const onwards = angle + (Math.PI / 2) * turn;
            const speed = between(3, 11);
            look.spark(theme, {
                position: [
                    x + Math.cos(angle) * at,
                    isLow ? level + between(-0.1, 0.2) : between(0.6, 1.2),
                    y + Math.sin(angle) * at,
                ],
                velocity: [
                    Math.cos(onwards) * speed + Math.cos(angle) * 3,
                    between(0, 4),
                    Math.sin(onwards) * speed + Math.sin(angle) * 3,
                ],
                life: between(0.15, 0.5),
                size: between(0.025, 0.06),
                color: rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(1.6, 4.5)),
                drag: 4,
                gravity: 8,
                stretch: 0.04,
                delay: part * 0.09,
            });
        }
        stage.flash(effect, 30, 0.2, 9);
        const touched = touchGround(stage, looks, effect);
        const light = (edge === undefined ? WEIGHTS.flying * 1.6 : WEIGHTS.charged) * share;

        const [hot, main] = [rgb(theme.hot, 1.5), rgb(theme.main, 1.3)];
        const drawEdge = look.edge({ theme, seed, share });
        const isOnGround = edge !== undefined;
        // Close to the ground, so that it ends where the attack does, also as seen from above.
        const height = EDGE_HEIGHT;
        return ({ progress }) => {
            const seconds = progress * EFFECT_SECONDS.slash;
            findWeapon(seconds);
            drawEdge({ x, y, height, facing, radius, arc, turn, weapon, isOnGround, progress });
            // Below the blade, and then where it ended until it has gone out.
            const passed = Math.min(1, getPassed(seconds));
            const along = (passed - 0.5) * arc * turn;
            const out = radius * 0.8;
            const [lightX, lightY] = [Math.cos(facing + along), Math.sin(facing + along)];
            const left = Math.min(1, progress * 8) * (1 - progress) ** 1.3;
            touched.shine(x + lightX * out, y + lightY * out, radius * 0.75, light * left);
            if (edge === undefined) return;
            const state: Four = [progress, seed, 0.34, turn];
            ground.add([x, y, radius, facing], [arc, edge, turn, 0], state, hot, main);
        };
    };
}
