/**
 * How high a foot has to get off the ground to count as lifted, and how low it has to come to be down again, in
 * world units. Apart, so that one that barely moves doesn't come down again and again.
 */
const LIFTED = 0.06;
const DOWN = 0.03;

/** Keeps track of which feet are on the ground, from how high each is drawn. */
export function createTreads(count: number) {
    const down = Array.from({ length: count }, () => true);
    return {
        /** For each foot, whether it is on the ground. The same list every time. */
        down: down as readonly boolean[],
        update(index: number, height: number): void {
            down[index] = height < (down[index] ? LIFTED : DOWN);
        },
    };
}
