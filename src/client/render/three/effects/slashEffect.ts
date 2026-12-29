import { hitFeel } from '../../../hitFeel.ts';
import type { Four } from '../instances.ts';
import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import { touchGround } from '../looks/groundLook.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut } from '../stage.ts';
import type { EffectView } from '../../renderer.ts';
import type { Look } from '../looks/elementLook.ts';
import { WEIGHTS } from '../strikeWeights.ts';
import { createSweptGround } from '../groundMarks.ts';
import { TRACE } from '../sweptFloor.ts';
import { followWeapon, getPassed } from '../sweeps.ts';
import { EDGE_HEIGHT } from '../sweptAir.ts';
import { EFFECT_SECONDS } from '../../renderer.ts';

/** How many sparks fly off an edge of that length, in metres, and the most of them. */
const [SPARKS, USUAL_EDGE, MOST_SPARKS] = [34, 5.6, 110];

/** What a heavy one has more of: how strong it is in the air, sparks as a multiple, and how much the camera feels it. */
const HEAVY = { strength: 1.25, sparks: 1.7, flash: 70 };
/** Two that begin within so many seconds of each other are of the same attack. */
const TOGETHER = 0.02;
/**
 * Where two blades cross: that far out as a part of their reach, how far each of its rays goes, the angle between them and
 * straight ahead, and when it is seen, as parts of the effect.
 */
const CROSSING = {
    out: 0.72,
    ray: 2.1,
    angle: 0.95,
    height: 0.95,
    begins: 0.05,
    takes: 0.8,
    sparks: 26,
};

/** The light where two blades cross in front of their user: a cross that is there at once, and draws out as it goes. */
function layCrossing(stage: Stage, look: Look, { position, facing, radius, theme }: EffectView) {
    const out = radius * CROSSING.out;
    const [x, y] = [position.x + Math.cos(facing) * out, position.y + Math.sin(facing) * out];
    const { height } = CROSSING;
    const at = { x, y };
    stage.flash({ theme, position: at }, 90, 0.22, 9);
    stage.wave({ position: at }, radius * 0.6);
    stage.burst(
        (one) => look.spark(theme, one),
        CROSSING.sparks,
        { position: at, facing },
        {
            speed: [5, 15],
            up: [0, 5],
            color: () => rgb(Math.random() < 0.6 ? theme.hot : theme.main, between(2, 5)),
            life: [0.15, 0.45],
            size: [0.03, 0.065],
            spread: 1.5,
            height,
            drag: 4,
            gravity: 9,
            stretch: 0.05,
        },
    );
    const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
    return (progress: number): void => {
        // Not before the blades are there.
        const part = Math.min(1, (progress - CROSSING.begins) / CROSSING.takes);
        if (part < 0) return;
        const left = (1 - part) ** 1.6;
        if (left <= 0.01) return;
        const long = CROSSING.ray * (0.55 + 0.45 * easeOut(part));
        for (const side of [1, -1]) {
            const angle = facing + CROSSING.angle * side;
            const [dx, dy] = [Math.cos(angle) * long, Math.sin(angle) * long];
            // From the middle to both ends, so that each ray is thickest where they cross.
            for (const way of [1, -1])
                stage.lights.add(
                    [x + dx * way, height, y + dy * way, 0],
                    [x, height, y, 0.17 * left + 0.02],
                    [3.4 * left, 1, 0, 0],
                    ...[hot, main],
                );
        }
        stage.glows.add([x, height, y, 0.5 * left + 0.15], rgb(theme.hot, 1.2 * left));
    };
}

/**
 * A blade that swings the way its user does, with sparks along its edge, both of what it is made of. One with an `edge`
 * also lights up all of the ground that it hits, however large that is, and most where it is strongest.
 */
export function createSlash(stage: Stage, looks: Looks): Effect {
    const ground = stage.layer(createSweptGround(stage.scene));

    /** The last heavy one, which another that begins with it crosses. */
    let last: { user: number | undefined; turn: number; born: number } | undefined;

    return (effect, { seed, share }) => {
        const { position, facing, arc, radius, theme, edge, aim, user, isHeavy } = effect;
        const met = aim && stage.findLevel(aim.at, user);
        const { x, y } = position;
        const turn = stage.getSweep(effect);
        const look = getLook(looks, effect.look);
        const findWeapon = followWeapon(stage, effect, turn);
        const weapon = findWeapon(0);
        const { clock } = stage;
        const more = isHeavy ? HEAVY : { strength: 1, sparks: 1, flash: 30 };
        const strength = (0.55 + 0.45 * share) * more.strength;
        const swept = { x, y, facing, radius, arc, way: turn, weapon, theme, seed, strength };
        look.swept.air(swept);
        look.swept.trace({ ...swept, strength: swept.strength * (isHeavy ? 1 : TRACE) });
        look.lash?.({ ...swept, isHeavy: isHeavy === true });
        // As many on each metre of a longer edge.
        const sparks = Math.min(
            MOST_SPARKS,
            Math.round((SPARKS * more.sparks * radius * arc) / USUAL_EDGE),
        );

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
        stage.flash(effect, more.flash, 0.2, 9);
        // Also if it hits nobody.
        if (isHeavy) stage.shake(effect, hitFeel.heavy.shake.value);
        const isCrossed =
            isHeavy && last?.user === user && last?.turn === -turn && clock - last.born < TOGETHER;
        const drawCrossing = isCrossed ? layCrossing(stage, look, effect) : undefined;
        if (isHeavy) last = { user, turn, born: clock };
        const touched = touchGround(stage, looks, effect);
        const light =
            (edge === undefined && !isHeavy ? WEIGHTS.flying * 1.6 : WEIGHTS.charged) * share;

        const [hot, main] = [rgb(theme.hot, 1.5), rgb(theme.main, 1.3)];
        const drawEdge = look.edge({ theme, seed, share });
        const isOnGround = edge !== undefined;
        // Close to the ground, so that it ends where the attack does, also as seen from above.
        const height = EDGE_HEIGHT;
        return ({ progress }) => {
            const seconds = progress * EFFECT_SECONDS.slash;
            findWeapon(seconds);
            drawCrossing?.(progress);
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
