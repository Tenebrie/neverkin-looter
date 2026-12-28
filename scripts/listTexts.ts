// Lists the texts that content has for players, one on each line with where it is, for reading them all at once.
//   npm run texts [-- <word>...] [--all]
//
// Skills have the numbers of someone at level 1 with a weapon from the start, and those that every weapon makes something
// else of are there once. `--all` lists them with every weapon, for what differs between those.
//
// With words, it lists only the texts that have one of them, or that are from there, in any case: `npm run texts -- barrier`.
import { parseArgs } from 'node:util';
import { listShownTexts } from '../src/client/shownTexts.ts';
import { content } from '../src/content/gameContent.ts';

/** Outlines of icons, which are numbers and single letters. */
const isIcon = (text: string) => /^M ?-?[\d.]+[ ,]-?[\d.]+ /.test(text);
/** What a stat or a power is put into. With it, the line is there under `affixes`. */
const isTemplate = (text: string) => /\{(?:stat|power)\}/.test(text);
/** Ids and names are left out, as are flavour texts, which may say what they like. */
const isRead = ([where, text]: [string, string]) =>
    text.includes(' ') && !isIcon(text) && !isTemplate(text) && !/\.(name|flavor)$/.test(where);

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { all: { type: 'boolean', default: false } },
});

/** Explanations are there twice, once as they are written. */
const texts = new Map(
    listShownTexts(content, { everyWeapon: values.all })
        .filter(isRead)
        .toReversed()
        .map(([where, text]) => [text, where]),
);
const wanted = positionals.map((word) => word.toLowerCase());
for (const [text, where] of [...texts].toReversed()) {
    const line = `${where}: ${text.replaceAll('\n', ' / ')}`;
    if (wanted.length === 0 || wanted.some((word) => line.toLowerCase().includes(word)))
        console.log(line);
}
