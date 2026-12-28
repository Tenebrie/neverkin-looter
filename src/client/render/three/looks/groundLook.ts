import type { EffectView } from '../../renderer.ts';
import { EFFECT_SECONDS } from '../../renderer.ts';
import type { NewMark } from '../agingMarks.ts';
import { createFour, setFour, setRgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import type { Looks } from './allLooks.ts';
import { getLook } from './allLooks.ts';

/** What touches the ground: something that hit someone above it, something that went off there, or a blow on the ground itself. */
export type Touch = 'hit' | 'burst' | 'slam';

/** What a type does to the ground, wherever its effects ask for it. */
export interface GroundLook {
    /** How bright its light on the ground is, where 1 is that of a fire and 0 none. */
    bright: number;
    /** How much that flickers, from 0 to 1. */
    flicker: number;
    /** Leaves a mark there, which stays for a while, see `createFloorMarks`. */
    leave: (mark: NewMark, how: Touch) => void;
}

type Vec3 = readonly [x: number, height: number, y: number];

const SECONDS: Partial<Record<EffectView['style'], number>> = EFFECT_SECONDS;
/** How bright a real light is for a strength of 1. */
const REAL_LIGHT = 16;
/** Marks fainter than this aren't worth drawing. */
const FAINTEST = 0.06;
/** Seconds in which the light of something that goes off comes in, and in which it goes, unless its effect is over before that. */
const FLARE = { in: 0.03, out: 0.55 };

/**
 * The ground as an effect may light it and mark it, by what the effect is made of. If something else gives it its
 * colours, its light has those, and its marks are of what is below them.
 */
export function touchGround(stage: Stage, looks: Looks, effect: EffectView) {
    const { theme, look, madeOf, strength = 1 } = effect;
    const known = getLook(looks, look ?? madeOf?.look).ground;
    // Without a look of its own, it is at least as heavy as plain light is.
    const ground = known === 'untouched' && !look ? looks.plain.ground : known;
    const [place, shape, tint] = [createFour(), createFour(), createFour()];

    /** Lights it up for one frame, this far around. A strength of 1 is that of a heavy attack. */
    const shine = (x: number, y: number, reach: number, strength: number): void => {
        if (ground === 'untouched' || ground.bright === 0 || strength <= 0.03) return;
        const { bright, flicker } = ground;
        const { clock } = stage;
        const wavers = 1 + flicker * (Math.sin(clock * 37 + x) + Math.sin(clock * 61 + y));
        stage.floorLights.add(
            setFour(place, x, y, reach, 0),
            setFour(shape, reach, strength * bright * wavers, 0, 0),
            setRgb(tint, theme.main),
        );
    };

    /** The same with a real light at that height, for whatever is around it. Only for heavy attacks, as few can shine. */
    const shineAround = (at: Vec3, reach: number, strength: number): void => {
        shine(at[0], at[2], reach, strength);
        if (ground === 'untouched' || ground.bright === 0) return;
        const [x, height, y] = at;
        const intensity = REAL_LIGHT * strength * ground.bright;
        stage.flash({ theme, position: { x, y } }, intensity, 0, reach * 2.2, height);
    };

    return {
        shine,
        shineAround,
        /** The light of something that goes off here now. Call what it returns every frame. */
        flare(x: number, y: number, reach: number, strength: number) {
            const far = reach * Math.min(1, 0.55 + 0.45 * strength);
            const out = Math.min(FLARE.out, SECONDS[effect.style] || FLARE.out);
            let age = 0;
            return (seconds: number): void => {
                age += seconds;
                if (age >= out) return;
                const left = (1 - age / out) ** 2;
                shine(x, y, far, strength * left * Math.min(1, age / FLARE.in));
            };
        },
        leave(how: Touch, mark: Omit<NewMark, 'theme' | 'strength'>): void {
            if (ground === 'untouched' || mark.weight < FAINTEST) return;
            // What is light doesn't reach as far, and heavier than usual is only deeper.
            const radius = mark.radius * Math.min(1, 0.6 + 0.4 * mark.weight);
            ground.leave({ ...mark, radius, strength, theme: madeOf?.theme ?? theme }, how);
        },
    };
}
