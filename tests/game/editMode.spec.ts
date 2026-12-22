import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { getActorDef } from '../../src/sim/content.ts';
import { getSkillIn } from '../../src/sim/skills.ts';
import { expect, runCommand, test } from './fixtures.ts';

/** The class's basic attack, whatever its text says: the page always has the game's own content. */
const skill = getSkillIn(getActorDef(content, 'player'), 0) ?? '';
test.use({ spawns: false });

/** Clicks on a word of a text, wherever it is in it. */
async function clickWord(page: Page, text: Locator, word: string, modifiers: 'Shift'[] = []) {
    const at = await text.evaluate((element, wanted) => {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const index = node.textContent?.indexOf(wanted) ?? -1;
            if (index < 0) continue;
            const range = document.createRange();
            range.setStart(node, index);
            range.setEnd(node, index + wanted.length);
            const { x, y, width, height } = range.getBoundingClientRect();
            return { x: x + width / 2, y: y + height / 2 };
        }
        throw new Error(`Nothing says ${wanted}`);
    }, word);
    for (const key of modifiers) await page.keyboard.down(key);
    await page.mouse.move(at.x, at.y, { steps: 4 });
    await page.mouse.click(at.x, at.y);
    for (const key of modifiers) await page.keyboard.up(key);
}

const isWaiting = (page: Page) => page.evaluate(() => window.game?.paused);

test('a skill tooltip is reworded, stays so after a reload, and goes with a note into a report', async ({
    page,
}) => {
    await page.goto('/?renderer=flat');
    const slot = page.locator(`#skill-bar .slot[data-skill="${skill}"]`);
    const tooltip = slot.locator('.tooltip');
    const description = tooltip.locator('.description');
    const field = page.locator('#edit-mode .rewording');
    const openTooltip = async () => {
        await slot.hover();
        await expect(tooltip).toHaveAttribute('data-pinned', '');
    };
    const before = (await description.textContent()) ?? '';
    const word = /(\p{L}+)\P{L}*$/u.exec(before)?.[1] ?? '';
    const numbers = before.match(/\d+/g) ?? [];
    expect(word).not.toBe('');
    expect(numbers.length).toBeGreaterThan(0);

    await runCommand(page, 'edit');
    await expect(page.locator('#edit-reminder')).toContainText('0 edits');
    await expect.poll(() => isWaiting(page)).toBe(true);
    await openTooltip();
    await clickWord(page, description, word);
    await expect(field).toBeFocused();
    const values = await field.locator('.fixed').allTextContents();
    expect(values.length).toBeGreaterThan(0);

    // Every letter here also moves, uses a skill or opens something. Replacing everything leaves the
    // values, with the new words before them.
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('Stabs qwerib ');
    await expect(field.locator('.fixed')).toHaveText(values);
    await expect(tooltip).toBeVisible();
    await expect(page.locator('#inventory')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(field).toHaveCount(0);
    expect(await description.textContent()).toBe(before);

    await clickWord(page, description, word);
    await page.keyboard.press('End');
    await page.keyboard.type(' Ouch!');
    await page.keyboard.press('Enter');
    expect(await description.textContent()).toBe(`${before} Ouch!`);
    await expect(page.locator('#edit-reminder')).toContainText('1 edit');
    await expect(tooltip).toBeVisible();

    // The mode and the edit are still there after a reload.
    await page.reload();
    await expect(page.locator('#edit-reminder')).toBeVisible();
    await expect(description).toHaveText(`${before} Ouch!`);

    await openTooltip();
    await clickWord(page, description, word, ['Shift']);
    const note = page.locator('#edit-mode .note-box input');
    await expect(note).toBeFocused();
    await page.keyboard.type('shorter');
    await page.keyboard.press('Enter');
    await expect(page.locator('#edit-mode .tag')).toHaveText('shorter');

    await page.keyboard.press('F8');
    await expect(page.locator('#report input')).toBeFocused();
    await page.keyboard.type('words');
    await page.keyboard.press('Enter');
    await expect(page.locator('#message')).toContainText('Report saved: ');
    const folder = test.info().outputPath('reports');
    const [name = ''] = readdirSync(folder);
    const { client } = JSON.parse(readFileSync(join(folder, name, 'report.json'), 'utf8')) as {
        client: { edits: Record<string, unknown>[] };
    };
    const where = `#skill-bar > .slot[data-skill="${skill}"] > .tooltip > .description`;
    const place = { where, about: `skill ${skill}`, isOnScreen: true };
    expect(client.edits).toMatchObject([
        { type: 'text', ...place },
        { type: 'note', note: 'shorter', ...place },
    ]);
    const [edit] = client.edits;
    // With its values in braces.
    const from = String(edit?.from);
    expect(from.replace(/[{}]/g, '')).toBe(before);
    expect(from).toContain(`{${values[0]}}`);
    expect(edit?.to).toBe(`${from} Ouch!`);
    const box = await description.boundingBox();
    expect((edit?.rect as { y: number }).y).toBeGreaterThanOrEqual(Math.floor(box?.y ?? Infinity));

    // An empty note is gone, and so is every edit in the end.
    await page.locator('#edit-mode .tag').click();
    await expect(note).toHaveValue('shorter');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Enter');
    await expect(page.locator('#edit-mode .tag')).toHaveCount(0);
    expect(await runCommand(page, 'edit --clear')).toBe('Removed 1 edit');
    expect(await description.textContent()).toBe(before);
    await runCommand(page, 'edit');
    await expect(page.locator('#edit-reminder')).toBeHidden();
    await expect.poll(() => isWaiting(page)).toBe(false);
});

test('an edited text goes on with other numbers, and its values cannot be deleted', async ({
    page,
}) => {
    await page.goto('/?renderer=flat');
    const field = page.locator('#edit-mode .rewording');
    await runCommand(page, 'edit');
    // Whatever the panel draws again, such as this in place of a sheet that changed.
    const write = (text: string) =>
        page.evaluate((said) => {
            const line = document.getElementById('test-line') ?? document.createElement('div');
            line.id = 'test-line';
            line.style.cssText = 'position:fixed;left:200px;top:300px;color:#fff';
            line.textContent = said;
            document.body.append(line);
        }, text);
    const line = page.locator('#test-line');
    await write('Holds 5 more');
    await clickWord(page, line, 'more');
    await page.keyboard.press('Home');
    for (let press = 0; press < 6; press++) await page.keyboard.press('Delete');
    // The number is in the way.
    for (let press = 0; press < 3; press++) await page.keyboard.press('Delete');
    await expect(field.locator('.fixed')).toHaveText('5');
    await page.keyboard.type('Takes ');
    await page.keyboard.press('Enter');
    await expect(line).toHaveText('Takes 5 more');
    await write('Holds 12 more');
    await expect(line).toHaveText('Takes 12 more');
    await write('Holds nothing');
    await expect(line).toHaveText('Holds nothing');
    await write('Holds 7 more');
    await runCommand(page, 'edit --undo');
    await expect(line).toHaveText('Holds 7 more');
});

test('clicks and keys in edit mode never reach the game', async ({
    page,
    game,
    join: openOther,
}) => {
    await page.goto('/?renderer=flat');
    // With someone else there, the game goes on.
    await openOther();
    const id = await page.evaluate(() => window.game?.playerId);
    const own = () => game.world.actors.find((actor) => actor.id === id);
    await expect.poll(() => own()).toBeDefined();
    await runCommand(page, 'edit');
    const before = { ...own()?.position };
    await page.mouse.move(700, 200);
    await page.mouse.down();
    await page.keyboard.down('KeyD');
    await page.keyboard.press('KeyQ');
    const actions: unknown[] = [];
    for (let look = 0; look < 10; look++) {
        await page.waitForTimeout(40);
        actions.push(own()?.action);
    }
    await page.keyboard.up('KeyD');
    await page.mouse.up();
    expect(own()?.position).toEqual(before);
    expect(actions.every((action) => action === null)).toBe(true);
});
