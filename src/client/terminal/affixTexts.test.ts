import { expect, it } from 'vitest';
import { content } from '../../content/gameContent.ts';
import { getAffixDef } from '../../sim/affixes.ts';
import { complete } from '../../terminal/completion.ts';
import { worldCommands } from '../../terminal/allWorldCommands.ts';
import { describeAffixes, stripMarks } from './affixTexts.ts';

const affixTexts = describeAffixes(content);

it('describes every affix by what it does, without marks', () => {
    expect(stripMarks('+*5–9%* [[Fire]] for [[150%|Attack Damage]]')).toBe('+5–9% Fire for 150%');
    for (const id of Object.keys(content.affixes)) {
        expect(affixTexts[id], id).toMatch(/^[^·\s].* · /);
        expect(affixTexts[id], id).not.toMatch(/\[\[|\]\]|\*|undefined|NaN/);
    }
});

it('finds an affix by a word of what it does', () => {
    const line = 'give softBoots --affix dodg';
    const { suggestions } = complete(line, line.length, worldCommands, { content, affixTexts });
    const [first] = suggestions;
    expect(first?.note).toMatch(/dodg/i);
    expect(getAffixDef(content, first?.value ?? '').name).toBeDefined();
});
