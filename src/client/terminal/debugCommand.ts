import { oneOf } from '../../terminal/argumentTypes.ts';
import { optional } from '../../terminal/defineCommand.ts';
import type { DebugView } from '../debug/overlayCanvas.ts';
import { definePageCommand } from './pageCommand.ts';

export type DebugViews = Readonly<Record<string, DebugView>>;

/** `getViews` is asked when it runs, as the terminal is there first. */
export const createDebugCommand = (getViews: () => DebugViews) =>
    definePageCommand({
        name: 'debug',
        help: 'Shows or hides what the game goes by, drawn over the picture',
        details: [
            'collision: green has room to walk, orange only just fits, and red is taken. The white line is the way there.',
            'hitbox: outlines, and the one that is picked is filled.',
            'Without a name, it lists what there is.',
        ],
        examples: ['debug collision', 'debug hitbox'],
        args: {
            view: optional(
                oneOf('view', () =>
                    Object.entries(getViews()).map(([value, { shows }]) => ({
                        ...{ value, note: shows },
                    })),
                ),
            ),
        },
        run(_context, { view: wanted }) {
            const views = getViews();
            const view = wanted === undefined ? undefined : views[wanted];
            if (!view)
                return Object.entries(views).map(
                    ([name, { isOn, shows }]) => `${name} (${isOn ? 'on' : 'off'}): ${shows}`,
                );
            view.toggle();
            return view.isOn ? `Shows ${view.shows}` : `Hides ${view.shows}`;
        },
    });
