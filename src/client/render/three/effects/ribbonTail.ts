import type { EffectView, FlightView } from '../../renderer.ts';
import type { FlyingEffect } from '../effects.ts';
import { getBodyLeft, getEmission } from '../flightEnds.ts';
import type { FlightLevel } from '../flightLevels.ts';
import type { Stage } from '../stage.ts';
import { createStream } from '../stage.ts';
import type { Silk } from './ribbonEffects.ts';
import { paintRibbon } from './ribbonEffects.ts';

/** How long a ribbon is that flies behind something, in metres. */
const LENGTH = 2.6;
/** From the end that is tied to the other one, evenly spread, see `createSilkWhips`. */
const PARTS = [0, 1 / 3, 2 / 3, 1] as const;
/** Seconds that it takes to settle and fade once what it is tied to has hit someone. */
const SETTLES = 0.55;
/** How soon the rest of it catches up with the end that has stopped, and how far it falls meanwhile, in metres. */
const CATCHES_UP = 6;
const FALLS = 1;

type Point = readonly [x: number, height: number, z: number];

/** How far from the ground something flies that was shot from a hand, in metres, by how far it has got. */
const getHeight = (height: number, part: number) =>
    height * 0.7 + (Math.min(height * 0.7, 1.15) - height * 0.7) * Math.min(1, part);

/**
 * Where a part of it is, from 0 where it is tied to 1 at its loose end. It lies along the way that has been flown, in
 * waves that grow towards its end. Once what pulls it has hit someone, the rest comes after, bunches up and sinks. It stays tied to
 * what is spent, and goes out with it.
 */
export function getTailPoint(
    {
        position,
        facing,
        radius,
        height = 1.8,
    }: Pick<EffectView, 'position' | 'facing' | 'radius' | 'height'>,
    { part: flown, drift, ended }: Pick<FlightView, 'part' | 'drift' | 'ended'>,
    {
        part,
        side,
        clock,
        seed,
        getLevel = (_, usual) => usual,
    }: { part: number; side: number; clock: number; seed: number; getLevel?: FlightLevel },
): Point {
    const landed = ended?.how === 'landed' ? ended : undefined;
    const since = landed?.seconds ?? 0;
    const head = radius * (landed?.part ?? flown);
    // It comes out of the weapon with what it is tied to, so it is never longer than the way.
    const behind = Math.min(LENGTH, Math.max(0, head - 0.8)) * part * Math.exp(-since * CATCHES_UP);
    const far = head - behind;
    const wave = Math.sin(clock * 15 - part * 5 + seed * 7) * 0.17;
    // Loose cloth spreads as it is pushed together.
    const spread = side * (0.12 + 1.1 * (1 - Math.exp(-since * 5)));
    const aside = part * (wave + spread);
    const sunk = FALLS * (0.35 + 0.65 * part) * (since / SETTLES) ** 2;
    const heading = facing + (drift?.turn ?? 0);
    return [
        position.x + Math.cos(heading) * far - Math.sin(heading) * aside,
        Math.max(
            0.08,
            getLevel(far, getHeight(height, far / radius)) +
                Math.cos(clock * 11 + part * 4) * 0.1 * part -
                sunk,
        ),
        position.y + Math.sin(heading) * far + Math.cos(heading) * aside,
    ];
}

/** The ribbons that are tied to something that flies. They lag behind it, and settle where it ended. */
export const createRibbonTail =
    (stage: Stage, { whips, shed }: Silk): FlyingEffect =>
    (start, { seed, getLevel }) => {
        const [hot, main] = paintRibbon(start);
        const { ribbons = 1 } = start;
        const threads = createStream(45);
        return (flight, effect, seconds) => {
            const { ended, part } = flight;
            const left =
                ended?.how === 'landed'
                    ? Math.max(0, 1 - ended.seconds / SETTLES)
                    : getBodyLeft(ended);
            if (left <= 0) return;
            const shown = Math.min(1, part * 6) * left ** 0.7;
            for (let ribbon = 0; ribbon < ribbons; ribbon++) {
                const own = seed + ribbon * 0.43;
                const side =
                    ribbons === 1 ? Math.sign(Math.sin(seed * 9)) || 1 : ribbon % 2 ? -1 : 1;
                const [head, near, far, tip] = PARTS.map((at) =>
                    getTailPoint(effect, flight, {
                        part: at,
                        side,
                        clock: stage.clock,
                        seed: own,
                        getLevel,
                    }),
                ) as [Point, Point, Point, Point];
                whips.add(
                    [...head, own],
                    [...near, stage.clock],
                    [...far, 0.3],
                    [...tip, 1.7 * shown],
                    hot,
                    main,
                );
                for (let i = threads(getEmission(ended) * seconds); i > 0; i--)
                    shed({ ...start, position: { x: tip[0], y: tip[2] } }, 1, { speed: 2 });
            }
        };
    };
