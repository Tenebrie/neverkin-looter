import { getLevel } from '../../sim/levels.ts';
import { getSpecialDifficulty } from '../../sim/rift.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';
import { riftDifficulty, riftLevel, riftPlace } from '../argumentTypes.ts';

export const gymCommand = defineWorldCommand({
    name: 'gym',
    help: 'Takes you to every pack of a place, to try fights',
    details: [
        'Each pack has a pen, and rests until you hit it. It comes back once all of it is dead, and starts over when you leave its pen',
        'Nothing there gives loot or experience, and dying takes you back to the middle',
        'The place is the one where you are, or else the first, and the level is your own, if left out',
        'With another level or difficulty, you stay where you are and only the packs change. The same again takes you to the middle',
        'It takes the place of an open rift, and whoever was in that goes home',
    ],
    examples: ['gym', 'gym wetfield', 'gym --level 5 --difficulty hard'],
    args: { place: optional(riftPlace) },
    flags: { level: riftLevel, difficulty: riftDifficulty },
    run({ content, world, player, simulation: { interventions } }, values) {
        const { rift, tilesets = {} } = content;
        if (!rift?.training) throw new CommandError('This game has no gym');
        const open = world.rift?.training ? world.rift.tileset : undefined;
        const [first] = Object.keys(tilesets);
        const where = values.place ?? open ?? first;
        if (where === undefined) throw new CommandError('There is no place for a gym');
        const own = Math.min(getLevel(content, player), rift.levels?.highest ?? 1);
        const level = values.level ?? own;
        interventions.train(player, where, level, values.difficulty);
        const special = getSpecialDifficulty(rift, {
            ...(values.difficulty && { difficulty: values.difficulty }),
        });
        const how = special === undefined ? '' : ` on ${special}`;
        return `You are in the gym of ${where}, at level ${level}${how}`;
    },
});
