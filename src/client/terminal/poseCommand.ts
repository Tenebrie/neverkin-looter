import { WEAPON_NAMES } from '../../sim/models.ts';
import { ALL_MOVES } from '../../sim/vfx.ts';
import { isSet, number, oneOf } from '../../terminal/argumentTypes.ts';
import { optional } from '../../terminal/defineCommand.ts';
import type { createShownPose } from '../shownPose.ts';
import { shownPose as gameShownPose } from '../shownPose.ts';
import { definePageCommand } from './pageCommand.ts';

const REST = 'rest';

export const createPoseCommand = (shownPose: Pick<ReturnType<typeof createShownPose>, 'show'>) =>
    definePageCommand({
        name: 'pose',
        help: 'Shows our character doing a move, with a weapon or without, or holding still in it',
        details: [
            'Without a moment it goes on and on, slowly. -1 is where a move begins, 0 where it hits and 1 where it ends.',
            'Only the picture changes, not what the character does or wears. --left puts the weapon in the left hand, and --stop ends it.',
        ],
        examples: [
            'pose thrust sword',
            'pose slash spear 0',
            'pose pirouette',
            'pose rest staff',
            'pose --stop',
        ],
        args: {
            move: optional(oneOf('move', () => [REST, ...ALL_MOVES].map((value) => ({ value })))),
            weapon: optional(oneOf('weapon', () => WEAPON_NAMES.map((value) => ({ value })))),
            moment: optional(number({ label: 'moment', least: -1, most: 1 })),
        },
        flags: { left: isSet, stop: isSet },
        run(_context, { move: wanted, weapon: held, moment, left = false, stop = false }) {
            if (stop || wanted === undefined) {
                shownPose.show(undefined);
                return 'Shows what our character really does';
            }
            const move = ALL_MOVES.find((name) => name === wanted);
            const weapon = WEAPON_NAMES.find((name) => name === held);
            shownPose.show({ move, weapon, isLeft: left, progress: moment });
            return `Shows ${wanted}${weapon ? ` with a ${weapon}` : ''}`;
        },
    });
export const poseCommand = createPoseCommand(gameShownPose);
