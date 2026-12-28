import type * as THREE from 'three/webgpu';
import { vec2 } from 'three/tsl';
import type { MarkTimes, NewMark } from './agingMarks.ts';
import { createAgingMarks } from './agingMarks.ts';
import { ramp } from './colorRamp.ts';
import { createFloorPaint } from './floorPaint.ts';
import { createFour, four, setFour, setRgb } from './instances.ts';
import type { Stage } from './stage.ts';

type Value = THREE.Node<'float'>;

/** How many there are of one kind, and room for those that are just making room. */
const MOST = 32;
const CAPACITY = 44;

/** A spot of a mark. */
interface MarkSpot {
    /** From -1 to 1, along the way of what left it and across that. */
    point: THREE.Node<'vec2'>;
    /** Uneven in four sizes, from the largest to the smallest, see `createFloorNoise`. */
    noise: THREE.Node<'vec4'>;
    /** Of all of it, in metres. */
    radius: Value;
    seed: Value;
    /** Seconds. */
    age: Value;
    weight: Value;
    /** From 1 as it is laid to 0. */
    heat: Value;
}

interface MarkLook extends MarkTimes {
    /** Light that comes from it, and how bright it leaves the floor: below 1 is darker. It has to end within its edges. */
    paint: (spot: MarkSpot) => { light: THREE.Node<'vec3'>; floor: Value };
}

export type LayMark = (mark: NewMark) => void;

/**
 * Marks of one kind on the floor, which stay and age where they were left. They are all drawn at once, and end where the
 * floor does. The colours `hot` and `main` are there for `paint`.
 */
export function createFloorMarks(stage: Stage, { paint, ...times }: MarkLook): LayMark {
    const layer = createFloorPaint(
        stage.scene,
        {
            ...{ height: 0.02, order: -5, capacity: CAPACITY },
            names: ['state', 'hot', 'main'],
        },
        (point, metres) => {
            const [place, shape, state] = [four('place'), four('shape'), four('state')];
            const [seed, age, weight, heat] = [shape.y, state.x, state.y, state.z];
            const noise = stage.floorNoise.at(metres.add(vec2(seed.mul(1.7), seed.mul(3.1))));
            const { light, floor } = paint({
                point,
                noise,
                radius: place.z,
                seed,
                age,
                weight,
                heat,
            });
            const there = state.w.mul(ramp(0, 0.2, stage.light.toFloorEdge()));
            // Without a size it isn't there, see `Instances.show`.
            const shown = there.mul(place.z.greaterThan(0).select(1, 0));
            return { light: light.mul(shown), floor: floor.sub(1).mul(shown).add(1) };
        },
    );
    const marks = createAgingMarks({ ...times, most: MOST, capacity: CAPACITY });
    const [place, shape, state] = [createFour(), createFour(), createFour()];
    const [hot, main] = [createFour(), createFour()];
    let last = 0;
    stage.layer({
        flush() {
            const { clock } = stage;
            const kept = marks.advance(clock - last);
            last = clock;
            for (const { x, y, radius, angle, seed, age, weight, heat, shown, theme } of kept)
                layer.add(
                    setFour(place, x, y, radius, angle),
                    setFour(shape, radius, seed, 0, 0),
                    setFour(state, age, weight, heat, shown),
                    setRgb(hot, theme.hot),
                    setRgb(main, theme.main),
                );
            layer.flush();
        },
    });
    return marks.lay;
}
