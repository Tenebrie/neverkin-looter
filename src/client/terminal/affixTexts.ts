import { describeRollsOn } from '../../sim/affixes.ts';
import type { Content } from '../../sim/content.ts';
import { describeRange } from '../rolledRange.ts';

/** A tooltip's text without its marks for keywords and stressed numbers. */
export const stripMarks = (text: string): string =>
    text.replace(/\[\[([^\]|]*)(?:\|[^\]]*)?\]\]/g, '$1').replaceAll('*', '');

/** What each affix does, in the words and with the numbers of a level 1 item, and then what it is. */
export function describeAffixes(content: Content): Record<string, string> {
    return Object.fromEntries(
        Object.entries(content.affixes ?? {}).map(([id, { name, kind, rollsOn }]) => {
            const lines = describeRange(content, { id: 0, kind: '', level: 1 }, id);
            const text = stripMarks(lines.join(', '));
            return [
                id,
                `${text} · ${name}, ${kind} on ${describeRollsOn(rollsOn) || 'only what always has it'}`,
            ];
        }),
    );
}
