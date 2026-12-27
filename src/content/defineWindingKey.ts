import type { ItemDef } from '../sim/api.ts';
import { listTurns } from '../sim/api.ts';
import { defineMemento } from './defineMemento.ts';

const KEY_ICON =
    'M12 9 Q8 2 4 5 Q1 8 5 11 Q9 13 12 11 Q15 13 19 11 Q23 8 20 5 Q16 2 12 9 Z ' +
    'M10.5 12 L13.5 12 L13.5 22 L10.5 22 Z M6 6.5 A1.5 1.5 0 1 0 6 9.5 A1.5 1.5 0 1 0 6 6.5 Z ' +
    'M18 6.5 A1.5 1.5 0 1 0 18 9.5 A1.5 1.5 0 1 0 18 6.5 Z';

/** Defines a memento that turns an affix into another of its family. For `weigh`, see `listTurns`. */
export const defineWindingKey = ({
    weigh,
    drop,
    ...def
}: Pick<ItemDef, 'name' | 'effect' | 'flavor' | 'image'> & {
    weigh: (steps: number, size: number) => number;
    drop: number;
}) =>
    defineMemento(
        { ...def, icon: KEY_ICON },
        {
            ...{ picks: 'affix', drop, dropsFrom: 1, worth: 3, sound: 'wind' },
            plan: (content, item, affix) => listTurns(content, item, affix, weigh),
        },
    );
