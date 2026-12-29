import type { Effect } from '../effects.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import type { HitView } from '../looks/elementLook.ts';
import { touchGround } from '../looks/groundLook.ts';
import type { EffectView } from '../../renderer.ts';
import { hitFeel } from '../../../hitFeel.ts';
import type { Contact } from '../contacts.ts';
import { spreadMarks } from '../contacts.ts';
import type { Stage } from '../stage.ts';
import { WEIGHTS } from '../strikeWeights.ts';

/** How far behind whoever is hit its mark is, as they would hide it otherwise. */
const BEHIND = 0.45;

/** How large a pellet's mark is, and how many of them weigh as much as one hit. */
const PELLET = { size: 0.6, whole: 4 };

/**
 * What hits looks like what it is made of, where it met the body, and shakes the camera a little. Of pellets each is seen, and
 * all of them together are as heavy as one hit.
 */
export const createImpact =
    (stage: Stage, looks: Looks, isBlow = false): Effect =>
    (effect, { share: shared, seed }) => {
        const { pellets, felt = 1, isHeavy, isMelee } = effect;
        const share =
            shared * felt * Math.min(1, Math.sqrt((pellets ?? PELLET.whole) / PELLET.whole));
        const feel = hitFeel[isHeavy ? 'heavy' : 'light'];
        stage.shake(effect, feel.shake.value * share);
        // Bright and short, as it may come several times a second.
        if (isBlow) stage.flash(effect, 26 * share, 0.12, 5);
        const { position, facing } = effect;
        const ground = touchGround(stage, looks, effect);
        const weight = (isBlow ? WEIGHTS.blow : WEIGHTS.hit) * share;
        ground.leave('hit', {
            x: position.x + Math.cos(facing) * BEHIND,
            y: position.y + Math.sin(facing) * BEHIND,
            ...{ radius: 0.7 + weight, angle: facing, weight, seed },
        });
        const drawFlare = ground.flare(position.x, position.y, 2.1, (isBlow ? 0.9 : 0.7) * share);
        const place = (now: EffectView, getContact: Contact): HitView => {
            const { x, y: level, z } = getContact();
            return { ...now, position: { x, y: z }, level };
        };
        const { hit } = getLook(looks, effect.look);
        const size = stage.findSize(effect) * feel.size.value * felt;
        const melee = isMelee && { melee: isHeavy ? ('heavy' as const) : ('light' as const) };
        const drawn =
            pellets === undefined
                ? [{ at: stage.touch(effect), start: { share, seed, isBlow, size, ...melee } }]
                : spreadMarks(pellets, seed).map((aside, index) => ({
                      at: stage.touch(effect, aside),
                      start: {
                          ...{
                              share: (shared * felt) / Math.sqrt(pellets),
                              seed: seed + index * 1.7,
                              isBlow,
                          },
                          size: size * PELLET.size,
                      },
                  }));
        const marks = drawn.map(({ at, start }) => ({ at, draw: hit(place(effect, at), start) }));
        return (now, seconds) => {
            for (const { at, draw } of marks) draw?.(place(now, at), seconds);
            drawFlare(seconds);
        };
    };
