import { getActorDef } from '../../sim/content.ts';
import { monster, oneOf } from '../argumentTypes.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';

/** About as far as one can see. */
const SIGHT = 20;
const ALL = 'all';

export const killCommand = defineWorldCommand({
    name: 'kill',
    help: 'Kills the monsters around you, or all of a kind, or all there are',
    details: ['They drop their loot and give experience as if you had fought them.'],
    examples: ['kill', 'kill all', 'kill swarmRat'],
    args: {
        which: optional(
            oneOf('all|monster', (known) => [
                { value: ALL, note: 'Every monster, the boss too' },
                ...(monster.suggest?.(known, []) ?? []),
            ]),
        ),
    },
    run({ content, world, player, simulation: { interventions } }, { which }) {
        const isMeant = ({ kind, position }: (typeof world.actors)[number]) => {
            if (which !== undefined) return which === ALL || which === kind;
            const { x, y } = player.position;
            return Math.hypot(position.x - x, position.y - y) <= SIGHT;
        };
        const killed = world.actors
            .filter(
                (actor) =>
                    actor.health > 0 &&
                    getActorDef(content, actor.kind).team === 'monsters' &&
                    isMeant(actor),
            )
            .filter((actor) => interventions.kill(actor, player)).length;
        return `Killed ${killed} monster${killed === 1 ? '' : 's'}`;
    },
});
