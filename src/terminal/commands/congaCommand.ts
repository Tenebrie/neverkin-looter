import { giveBuff } from '../../sim/buffs.ts';
import { getActorDef } from '../../sim/content.ts';
import type { Actor } from '../../sim/world.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand } from '../defineCommand.ts';

/** What the content calls the dance. */
const DANCE = 'conga';
/** About as far as one can hear the music. */
const EARSHOT = 20;

export const congaCommand = defineWorldCommand({
    name: 'conga',
    help: 'Makes the monsters around you put the fight aside, until you use it again',
    run({ content, world, player }) {
        if (!content.buffs?.[DANCE]) throw new CommandError('Nobody here knows how to dance');
        const dancing = world.actors.filter(({ buffs }) => buffs[DANCE]?.source === player.id);
        for (const actor of dancing) {
            actor.buffs = Object.fromEntries(
                Object.entries(actor.buffs).filter(([buff]) => buff !== DANCE),
            );
        }
        if (dancing.length > 0) return 'The music stops. They remember why they came.';

        const canJoin = (actor: Actor) => {
            const { health, position } = actor;
            const { team, think } = getActorDef(content, actor);
            const distance = Math.hypot(
                position.x - player.position.x,
                position.y - player.position.y,
            );
            return health > 0 && team === 'monsters' && think && distance <= EARSHOT;
        };
        const guests = world.actors.filter(canJoin);
        for (const actor of guests) {
            actor.asleep = false;
            giveBuff(content, actor, DANCE, player.id);
        }
        if (guests.length === 0) return 'Nobody is around to dance with you. Try spawn first.';
        const star = guests.find(({ label }) => label !== undefined)?.label;
        const others = star === undefined ? guests.length : guests.length - 1;
        const crowd = `${others} monster${others === 1 ? '' : 's'}`;
        const who = star === undefined ? crowd : others === 0 ? star : `${star} and ${crowd}`;
        return `${who} would like to dance. Lead the way!`;
    },
});
