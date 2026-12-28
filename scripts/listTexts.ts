// Lists the texts that content has for players, one on each line with where it is, for reading them all at once.
//   npm run texts [-- <word>...]
//
// With words, it lists only the texts that have one of them, or that are from there, in any case: `npm run texts -- barrier`.
import { listShownTexts } from '../src/client/shownTexts.ts';
import { content } from '../src/content/gameContent.ts';

/** Outlines of icons, which are numbers and single letters. */
const isIcon = (text: string) => /^M ?-?[\d.]+[ ,]-?[\d.]+ /.test(text);
/** Ids and names are left out, as are flavour texts, which may say what they like. */
const isRead = ([where, text]: [string, string]) =>
    text.includes(' ') && !isIcon(text) && !/\.(name|flavor)$/.test(where);

/** Explanations are there twice, once as they are written. */
const texts = new Map(
    listShownTexts(content)
        .filter(isRead)
        .toReversed()
        .map(([where, text]) => [text, where]),
);
const wanted = process.argv.slice(2).map((word) => word.toLowerCase());
for (const [text, where] of [...texts].toReversed()) {
    const line = `${where}: ${text.replaceAll('\n', ' / ')}`;
    if (wanted.length === 0 || wanted.some((word) => line.toLowerCase().includes(word)))
        console.log(line);
}
