import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { getSkillIn } from '../../src/sim/skills.ts';
import { expect, runCommand, test } from './fixtures.ts';

/** The class's basic attack, whatever its text says: the page always has the game's own content. */
const skill = getSkillIn(content, { kind: 'player' }, 0) ?? '';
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

/** What an edited text says, without what its panel wrote, which is out of sight. */
const readShown = (text: Locator) => text.locator('[data-new-text]').textContent();

/** Sends a report without a note, and waits until it is kept. */
async function pressF8(page: Page) {
    const before = countReports();
    await page.keyboard.press('F8');
    await expect(page.locator('#report input')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(countReports).toBe(before + 1);
}
const getFolder = () => test.info().outputPath('reports');
const countReports = () => (existsSync(getFolder()) ? readdirSync(getFolder()).length : 0);
/** The edits in the last report. */
function readEdits(): Record<string, unknown>[] {
    const files = readdirSync(getFolder()).map((name) => join(getFolder(), name, 'report.json'));
    const [last = ''] = files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    const { client } = JSON.parse(readFileSync(last, 'utf8')) as {
        client: { edits: Record<string, unknown>[] };
    };
    return client.edits;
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
        const isPinned = (await tooltip.getAttribute('data-pinned')) !== null;
        if (!isPinned) await slot.click({ button: 'middle' });
        await expect(tooltip).toHaveAttribute('data-pinned', '');
        await expect(tooltip).toHaveCSS('opacity', '1');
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

    // Every letter here also moves, uses a skill or opens something. Replacing everything takes the
    // values too.
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('Stabs qwerib ');
    await expect(field.locator('.fixed')).toHaveCount(0);
    await expect(tooltip).toBeVisible();
    await expect(page.locator('#inventory')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(field).toHaveCount(0);
    expect(await description.textContent()).toBe(before);

    await clickWord(page, description, word);
    await page.keyboard.press('End');
    await page.keyboard.type(' Ouch!');
    await page.keyboard.press('Enter');
    expect(await readShown(description)).toBe(`${before} Ouch!`);
    await expect(page.locator('#edit-reminder')).toContainText('1 edit');
    await expect(tooltip).toBeVisible();

    // The mode and the edit are still there after a reload.
    await page.reload();
    await expect(page.locator('#edit-reminder')).toBeVisible();
    await expect.poll(() => readShown(description)).toBe(`${before} Ouch!`);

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

/** Writes a line of text on the page, as a panel does that draws itself again. */
const write = (page: Page, text: string) =>
    page.evaluate((said) => {
        const line = document.getElementById('test-line') ?? document.createElement('div');
        line.id = 'test-line';
        line.style.cssText = 'position:fixed;left:200px;top:300px;color:#fff';
        line.textContent = said;
        document.body.append(line);
    }, text);

const pressTimes = async (page: Page, key: string, times: number) => {
    for (let press = 0; press < times; press++) await page.keyboard.press(key);
};

test('values are removed and moved as a whole, and go on updating', async ({ page }) => {
    await page.goto('/?renderer=flat');
    const field = page.locator('#edit-mode .rewording');
    const fixed = field.locator('.fixed');
    const line = page.locator('#test-line');
    await runCommand(page, 'edit');
    await write(page, 'Holds 25 more for 13 s');
    await clickWord(page, line, 'more');
    await page.keyboard.press('Home');
    await pressTimes(page, 'ArrowRight', 'Holds 2'.length);
    // Typing goes beside a value, never into it.
    await page.keyboard.type('up to ');
    await expect(field).toHaveText('Holds up to 25 more for 13 s');
    await expect(fixed).toHaveText(['25', '13']);
    // One press takes all of it, and can be taken back.
    await page.keyboard.press('Delete');
    await expect(fixed).toHaveText(['13']);
    await page.keyboard.press('ControlOrMeta+Z');
    await expect(fixed).toHaveText(['25', '13']);

    // Cut at the end, and put in at the start.
    await page.keyboard.press('End');
    await pressTimes(page, 'Shift+ArrowLeft', ' for 13 s'.length);
    await page.keyboard.press('ControlOrMeta+X');
    await expect(fixed).toHaveText(['25']);
    await page.keyboard.press('Home');
    await page.keyboard.press('ControlOrMeta+V');
    await expect(fixed).toHaveText(['13', '25']);
    await page.keyboard.type(', 99 now: ');
    await page.keyboard.press('Enter');
    await expect(line).toHaveText('for 13 s, 99 now: Holds up to 25 more', { useInnerText: true });
    await write(page, 'Holds 6 more for 7 s');
    await expect(line).toHaveText('for 7 s, 99 now: Holds up to 6 more', { useInnerText: true });
    await write(page, 'Holds nothing');
    await expect(line).toHaveText('Holds nothing');

    // Without the first one.
    await write(page, 'Holds 6 more for 7 s');
    await clickWord(page, line, 'more');
    await page.keyboard.press('End');
    await pressTimes(page, 'Backspace', 'up to 6 more'.length);
    await page.keyboard.press('Enter');
    await expect(line).toHaveText('for 7 s, 99 now: Holds', { useInnerText: true });
    expect(await runCommand(page, 'edit --list')).toContain(
        '"Holds {6} more for {7} s" → " for {7} s, 99 now: Holds ", without {6}',
    );
    await pressF8(page);
    expect(readEdits()).toMatchObject([
        {
            from: 'Holds {6} more for {7} s',
            to: ' for {7} s, 99 now: Holds ',
            removedValues: ['6'],
            isOnScreen: true,
        },
    ]);
    await runCommand(page, 'edit --clear');
    await expect(line).toHaveText('Holds 6 more for 7 s');
});

test('Shift+Enter starts a new line, and an emptied text is gone until it is taken back', async ({
    page,
}) => {
    await page.goto('/?renderer=flat');
    const line = page.locator('#test-line');
    const field = page.locator('#edit-mode .rewording');
    const count = page.locator('#edit-reminder .count');
    await runCommand(page, 'edit');
    await write(page, 'Holds 5 more');
    await clickWord(page, line, 'more');
    await page.keyboard.press('End');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('Or less');
    await page.keyboard.press('Enter');
    await expect(field).toHaveCount(0);
    expect(await line.innerText()).toBe('Holds 5 more\nOr less');

    // Emptied, Escape brings it back, and Enter removes it.
    const empty = async () => {
        await clickWord(page, line, 'more');
        await page.keyboard.press('ControlOrMeta+A');
        await page.keyboard.press('Backspace');
        await expect(field).toHaveText('');
    };
    await empty();
    await page.keyboard.press('Escape');
    await expect(line).toBeVisible();
    await empty();
    await page.keyboard.press('Enter');
    await expect(line).toBeHidden();
    await expect(count).toHaveText('1 edit · 1 removed');
    expect(await runCommand(page, 'edit --list')).toContain('Removed: "Holds {5} more"');
    await write(page, 'Holds 8 more');
    await expect(line).toBeHidden();
    await pressF8(page);
    expect(readEdits()).toMatchObject([
        { to: '', isRemoved: true, removedValues: ['5'], isOnScreen: false },
    ]);
    await runCommand(page, 'edit --undo');
    await expect(line).toBeVisible();
    expect(await line.innerText()).toBe('Holds 8 more\nOr less');
    await expect(count).toHaveText('1 edit');
    await pressF8(page);
    expect(readEdits()).toMatchObject([{ to: 'Holds {8} more\nOr less' }]);
});

test('the frame of a monster stays in edit mode, so that its texts can be reached', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const find = (wanted: string) => game.world.actors.find(({ kind }) => kind === wanted);
    const [player, dummy] = [find('player'), find('targetDummy')];
    if (!player || !dummy) throw new Error('Someone is missing');
    player.position = { x: dummy.position.x - 1.6, y: dummy.position.y + 0.6 };
    const frame = page.locator('#target');
    await expect(frame).toBeHidden();
    // Twice, as the camera may still be on its way the first time.
    await expect(async () => {
        await page.mouse.move(680, 330);
        await page.mouse.move(691, 330);
        await expect(frame).toBeVisible({ timeout: 500 });
    }).toPass();
    await page.mouse.move(300, 500, { steps: 3 });
    await expect(frame).toBeHidden();

    await page.mouse.move(691, 330);
    await expect(frame).toBeVisible();
    await runCommand(page, 'edit');
    await page.mouse.move(300, 500, { steps: 3 });
    await page.waitForTimeout(500);
    await expect(frame).toBeVisible();
    const name = (await frame.locator('.name').innerText()).split('\n')[0] ?? '';
    await clickWord(page, frame.locator('.name'), name);
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('Straw Friend');
    await page.keyboard.press('Enter');
    await expect(frame).toContainText('Straw Friend', { useInnerText: true });
    await runCommand(page, 'edit');
    await expect(frame).toBeHidden();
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

test('a text is reworded in a window that the browser says is a pixel taller than it is', async ({
    page,
}) => {
    // As Firefox does in full screen with some scalings.
    await page.addInitScript(() => {
        const { innerHeight } = window;
        Object.defineProperty(window, 'innerHeight', { get: () => innerHeight + 1 });
    });
    await page.goto('/?renderer=flat');
    await page.keyboard.press('KeyI');
    const title = page.locator('#inventory .title');
    await expect(title).toBeVisible();
    await runCommand(page, 'edit');
    await clickWord(page, title, 'Inventory');
    await expect(page.locator('#edit-mode .rewording')).toBeFocused();
});
