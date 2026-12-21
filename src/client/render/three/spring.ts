/** The longest step a spring takes at once, so that it stays steady when frames are slow. */
const MAX_STEP = 1 / 120;

/**
 * Something soft that is pulled towards where it should be, and pushed around by what moves it.
 * It overshoots a little and settles, the more so the lower its `damping`.
 */
export interface Spring {
    value: number;
    velocity: number;
    /** `force` is how hard it is pushed now, and `limit` how far it may go either way. */
    update(target: number, force: number, step: number): number;
}

/**
 * `frequency` is how many times a second it swings, and `damping` from 0, swinging forever, to 1,
 * settling without overshooting.
 */
export function createSpring(frequency: number, damping: number, limit = Infinity): Spring {
    const stiffness = (Math.PI * 2 * frequency) ** 2;
    const friction = 2 * damping * Math.sqrt(stiffness);
    const spring: Spring = {
        value: 0,
        velocity: 0,
        update(target, force, step) {
            const steps = Math.ceil(step / MAX_STEP);
            for (let done = 0; done < steps; done++) {
                const pull = stiffness * (target - spring.value) - friction * spring.velocity;
                spring.velocity += (pull + force) * (step / steps);
                spring.value += spring.velocity * (step / steps);
                if (Math.abs(spring.value) > limit) {
                    spring.value = Math.sign(spring.value) * limit;
                    spring.velocity = 0;
                }
            }
            return spring.value;
        },
    };
    return spring;
}
