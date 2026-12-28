import { expect, it } from 'vitest';
import { listShownTexts } from '../client/shownTexts.ts';
import { content } from './gameContent.ts';

const isSingleSentence = (text: string): boolean => !/[.!?…]["’”)]?\s+\S/.test(text);
const endsWrong = (text: string): boolean =>
    /\s/.test(text) && isSingleSentence(text) && /[^.]\.$/.test(text);

it('ends no text that is a single sentence with a full stop', () => {
    const texts = listShownTexts(content, { everyWeapon: true });
    expect(texts.length).toBeGreaterThan(500);
    expect(texts.filter(([, text]) => endsWrong(text))).toEqual([]);
});
