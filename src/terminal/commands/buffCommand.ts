import { giveBuff } from '../../sim/buffs.ts';
import { buff, number } from '../argumentTypes.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';

export const buffCommand = defineWorldCommand({
    name: 'buff',
    help: 'Gives you a buff, or more stacks of one',
    examples: ['buff rhythm 3'],
    args: { name: buff, stacks: optional(number({ least: 1, isWhole: true })) },
    run({ content, player }, { name, stacks = 1 }) {
        giveBuff(content, player, name, player.id, { stacks });
        const given = player.buffs[name];
        const seconds = content.buffs?.[name]?.seconds;
        const time = seconds === undefined ? 'until something ends it' : `for ${seconds} s`;
        return `You have ${given?.stacks ?? 0} of ${name}, ${time}`;
    },
});
