import { nameRiftPlace } from '../../sim/mood.ts';
import { getOfferedRiftLevel, getSpecialDifficulty } from '../../sim/rift.ts';
import { riftDifficulty, riftLevel, riftMood, riftPlace } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';

export const riftCommand = defineWorldCommand({
    name: 'rift',
    help: 'Opens a rift in place of the one that is open, and enters it',
    details: [
        'The level is your own if it is open, if left out. Others can be opened all the same, but their boss opens no more.',
        'Whoever was in the old rift goes home',
        'With --in, it is in that place, also in one that is unfinished. Otherwise it is in any other than the last.',
        'With --mood, it has those colours, in the place that knows them',
    ],
    examples: [
        'rift 3',
        'rift --in drownedHarbour',
        'rift 5 --difficulty hard',
        'rift --mood candy',
    ],
    args: { level: optional(riftLevel) },
    flags: { in: riftPlace, mood: riftMood, difficulty: riftDifficulty },
    run(
        { content, world, player, simulation: { interventions } },
        { level, in: asked, mood, difficulty },
    ) {
        if (!content.rift) throw new CommandError('This game has no rifts');
        const opened = level ?? getOfferedRiftLevel(content, world, player);
        const { tilesets = {} } = content;
        const has = (name: string) =>
            mood === undefined || Object.hasOwn(tilesets[name]?.moods ?? {}, mood);
        if (asked !== undefined && !has(asked)) {
            const moods = Object.keys(tilesets[asked]?.moods ?? {}).join(', ') || 'none';
            throw new CommandError(`${asked} has no mood called ${mood}. Its moods: ${moods}`);
        }
        const place = asked ?? (mood === undefined ? undefined : Object.keys(tilesets).find(has));
        interventions.openRift(player, opened, { asked: place, mood, difficulty });
        const name = world.rift && nameRiftPlace(content, world.rift);
        const where = name ? ` in ${name}` : place === undefined ? '' : ` in ${place}`;
        const special = getSpecialDifficulty(content.rift, { ...(difficulty && { difficulty }) });
        const how = special === undefined ? '' : ` on ${special}`;
        return `You are in a new rift of level ${opened}${how}${where}`;
    },
});
