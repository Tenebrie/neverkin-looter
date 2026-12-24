import { getActorDef } from '../../sim/content.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand } from '../defineCommand.ts';

/** What the content calls it. */
const FRIEND = 'practiceFriend';

export const friendCommand = defineWorldCommand({
    name: 'friend',
    help: 'Adds a practice friend where you point, to try out healing on, or takes them all away',
    details: ['It slowly loses health but never dies. Use it again to take it away.'],
    run({ content, world, player, aim, simulation: { interventions } }) {
        if (!content.actors[FRIEND]) throw new CommandError('Nobody here has a practice friend');
        const friends = world.actors.filter(({ kind }) => kind === FRIEND);
        for (const { id } of friends) interventions.dismiss(id);
        if (friends.length > 0) return 'Your practice friend is off to rest';
        const [friend] = interventions.spawnUnit(FRIEND, 1, aim, player);
        if (!friend) throw new CommandError('There is no room for it');
        return `${getActorDef(content, friend).name} could use some healing`;
    },
});
