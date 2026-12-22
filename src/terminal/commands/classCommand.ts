import { playerClass } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand } from '../defineCommand.ts';

export const classCommand = defineWorldCommand({
    name: 'class',
    help: 'Makes you another class, wherever you are',
    args: { class: playerClass },
    run({ player, simulation }, { class: kind }) {
        if (player.health <= 0) throw new CommandError('Not while you are dead. Try: heal');
        simulation.changeKind(player.id, kind, { anywhere: true });
        return `You are ${kind}`;
    },
});
