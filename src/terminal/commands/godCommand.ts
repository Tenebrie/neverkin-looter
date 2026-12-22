import { defineWorldCommand } from '../defineCommand.ts';

export const godCommand = defineWorldCommand({
    name: 'god',
    help: 'Stops you from losing health, until you use it again',
    run({ player }) {
        if (player.invulnerable) delete player.invulnerable;
        else player.invulnerable = true;
        return player.invulnerable ? 'Nothing hurts you now' : 'You can be hurt again';
    },
});
