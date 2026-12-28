import { JOINTS } from './personShapes.ts';
import type { FootPose, FootShape } from './walkingFeet.ts';

// How the toes of a bird person bend: flat on the ground, rolling off it, and folded in the air. Each has a joint at the
// ankle, which is close to the ground, and one further out. Lengths are in metres, measured from the ankle.

/** Three ahead and one behind: how far around from straight ahead each points, and how long it is without its claw. */
export const TOES = [
    { angle: 0, long: 0.175 },
    { angle: 0.62, long: 0.145 },
    { angle: -0.62, long: 0.145 },
    { angle: Math.PI, long: 0.085 },
] as const;
export type Toe = (typeof TOES)[number];

/** How high an ankle is over the sole, and the outer joint of a toe, and where along the toe that is. */
export const ANKLE = JOINTS.hip - JOINTS.leg * 2;
export const JOINT = { up: 0.03, part: 0.68 };
/** How far a claw reaches out of its toe, and how thick a toe is under its middle. */
const CLAW_LENGTH = 0.066;
const THICK = 0.026;

/** How far toes close in the air, in radians: at the ankle, at the outer joint, and together with their neighbours. */
const FOLDED = { ankle: 0.7, joint: 1.35, aside: 0.75 };
/** How far the whole foot hangs then. */
const DROOP = 0.35;

/** How each joint of a toe is bent down, in radians, and which way it points then. */
export interface ToeBend {
    ankle: number;
    joint: number;
    angle: number;
}

const getInner = ({ long }: Toe) => long * JOINT.part;

/** How far down the inner part of a toe points for its outer one to stay on the ground, with the ankle this high. */
function getRolled(toe: Toe, roll: number): number {
    const [out, down] = [getInner(toe), ANKLE - JOINT.up];
    const share = Math.min(0.97, (roll + down) / Math.hypot(out, down));
    return Math.max(0, Math.asin(share) - Math.atan2(down, out));
}

export function bendToe(toe: Toe, { roll, fold }: Readonly<FootPose>): ToeBend {
    const rolled = getRolled(toe, roll);
    const isBehind = Math.abs(toe.angle) > 2;
    return {
        ankle: rolled + FOLDED.ankle * fold,
        joint: FOLDED.joint * fold - rolled,
        angle: isBehind ? toe.angle : toe.angle * (1 - FOLDED.aside * fold),
    };
}

export const getDroop = ({ fold }: Readonly<FootPose>): number => DROOP * fold;

/** How far below the ankle a foot reaches in a pose. */
function getDepth(pose: Readonly<FootPose>): number {
    const droop = getDroop(pose);
    let most = 0;
    for (const toe of TOES) {
        const { ankle, joint, angle } = bendToe(toe, pose);
        const [out, down] = [getInner(toe), ANKLE - JOINT.up];
        const ahead = Math.cos(angle);
        const x = (out * Math.cos(ankle) - down * Math.sin(ankle)) * ahead;
        const y = out * Math.sin(ankle) + down * Math.cos(ankle);
        const beyond = toe.long - out + CLAW_LENGTH;
        const [tipX, tipY] = [
            x + beyond * Math.cos(ankle + joint) * ahead,
            y + beyond * Math.sin(ankle + joint),
        ];
        for (const [a, b] of [
            [x, y],
            [tipX, tipY],
        ] as const)
            most = Math.max(most, b * Math.cos(droop) + a * Math.sin(droop) + THICK);
    }
    return most;
}
const FLAT = getDepth({ roll: 0, fold: 0 });

/** What feet have to know of these toes to stay on the ground. */
export const TALONS: FootShape = {
    // A long foot that turns far looks broken, and toes need room.
    limits: { turn: 0.7, ball: 0.1, away: 0.36, apart: 0.08 },
    clear: (pose) => Math.max(0, getDepth(pose) - FLAT),
    // The outer joint of the middle toe is what stays in place.
    advance(roll) {
        const [toe] = TOES;
        const [out, down] = [getInner(toe), ANKLE - JOINT.up];
        const angle = getRolled(toe, roll);
        return out * (1 - Math.cos(angle)) + down * Math.sin(angle);
    },
};
