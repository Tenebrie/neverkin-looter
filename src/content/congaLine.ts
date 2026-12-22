import type { Actor, BuffDef, Think, Vec2 } from '../sim/api.ts';

// For the terminal's `conga`, and for no good reason.

/** How much room there is between two dancers. */
const GAP = 0.45;
/** Someone this much further behind than they should be runs as fast as they can. */
const HURRY = 1.2;

const measure = (from: Vec2, to: Vec2) => Math.hypot(to.x - from.x, to.y - from.y);

/**
 * Follows whoever is next in line, and the first one follows whoever gave them the buff. In the order
 * of their ids, so that a unit stays together, and the line closes up when someone leaves it.
 * Without a leader who is alive and can be reached, they remember what they were here for.
 */
const followTheLine: Think = (world, content, actor, ground) => {
    const source = actor.buffs['conga']?.source;
    const leader = world.actors.find(({ id }) => id === source);
    if (!leader || leader.health <= 0) return undefined;

    let next: Actor = leader;
    for (const other of world.actors) {
        const isAhead = other.id < actor.id && (next === leader || other.id > next.id);
        if (isAhead && other.health > 0 && other.buffs['conga']?.source === source) next = other;
    }
    const getRadius = ({ kind }: Actor) => content.actors[kind]?.radius ?? 0;
    const radius = getRadius(actor);
    const way = ground.route(actor.position, next.position, radius);
    if (!way) return undefined;

    const { x, y } = way.direction;
    const behind = measure(actor.position, next.position) - radius - getRadius(next) - GAP;
    const pace = way.direct ? Math.min(1, Math.max(0, behind / HURRY)) : 1;
    return {
        move: { x: x * pace, y: y * pace },
        aim: { x: actor.position.x + x * 5, y: actor.position.y + y * 5 },
    };
};

export const conga: BuffDef = {
    name: 'Conga',
    icon: 'M12 1.5 L18.5 19 Q12 22.5 5.5 19 Z M12 0 A1.8 1.8 0 1 0 12.01 0 Z',
    description: 'Dances along behind whoever started it.',
    theme: { hot: 0xfff0a0, main: 0xff5cb8, deep: 0x7a1060 },
    vfx: { mark: 'partyHat', hops: true },
    // The slow ones have to keep up too.
    moveFactor: 1.5,
    think: followTheLine,
};
