import { CommandError } from '../commandError.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';
import { isSet } from '../argumentTypes.ts';

export const branchCommand = defineWorldCommand({
    name: 'branch',
    help: 'Switches the game to another branch or commit, for everyone',
    details: [
        'It builds first, which takes a few seconds, and the game goes on meanwhile.',
        'Characters and what lies in the town are saved, but an open rift is lost.',
        'If the build fails, nothing changes.',
    ],
    examples: ['branch main', 'branch 3cbaf3d', 'branch rats --anyway'],
    args: {
        commit: optional({
            label: 'branch or commit',
            read: (word) => word,
            suggest: ({ builds = [] }) => builds.map((value) => ({ value, note: 'branch' })),
        }),
    },
    flags: { anyway: isSet },
    isAvailable: ({ builds }) => builds !== undefined,
    async run({ builds, say }, { commit, anyway = false }) {
        if (!builds) throw new CommandError('Only npm run play can switch');
        if (commit === undefined) return ['Branches:', ...(await builds.getNames())];
        say(`Building ${commit}. The game goes on until it is ready.`);
        return `Switching to ${await builds.switchTo(commit, { anyway })}`;
    },
});
