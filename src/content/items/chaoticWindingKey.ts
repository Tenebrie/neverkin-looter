import { defineWindingKey } from '../defineWindingKey.ts';

/** How likely one roll of the dice lands next to where it was, and a second one after it as well. */
const landTwice = (near: number, places: number) => (near / places) ** 2;

export const chaoticWindingKey = defineWindingKey({
    name: 'Chaotic Winding Key',
    effect: 'Turns an affix of your choice into any other of its family, and rolls it again. The next and the previous one are less likely.',
    flavor: 'It has been turned once too often, and now it does the turning.',
    image: {
        alt: 'A bent and twisted copper winding key of a clockwork toy, standing upright. Its handle is a wide butterfly shape with two round holes, warped out of shape, on a short, thick stem twisted like a corkscrew. A broken coil spring bursts out of it, and the copper has a purple sheen from heat.',
        style: 'facetedFantasy',
        seed: 3,
        size: 512,
    },
    // Those next to it have disadvantage: whoever lands there rolls again, and keeps what comes then.
    weigh(steps, size) {
        const places = size - 1;
        const near = Math.min(2, places);
        if (near === places) return 1;
        const isNear = steps === 1 || steps === places;
        const share = landTwice(near, places);
        return isNear ? share / near : (1 - share) / (places - near);
    },
    drop: 3,
});
