import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

const play = (page: Page, kind: string) =>
    page.addInitScript((one) => localStorage.setItem('entailorment-class', one), kind);
const icon = (page: Page) => page.locator('#skill-bar .slot[data-skill] > svg').first();

for (const kind of Object.keys(content.classes))
    test(`without WebGL 2, icons and numbers stand in for the pictures of ${kind}`, async ({
        page,
    }) => {
        await play(page, kind);
        await page.addInitScript(() => {
            const { prototype } = HTMLCanvasElement;
            const getContext = Reflect.get(prototype, 'getContext') as (
                ...all: unknown[]
            ) => unknown;
            Object.assign(prototype, {
                getContext(this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
                    return type === 'webgl2' ? null : getContext.call(this, type, ...rest);
                },
            });
        });
        await page.goto('/?renderer=flat');
        await expect(icon(page)).toBeVisible();
        for (const orb of ['#health', '#resource']) {
            const amount = page.locator(`${orb} .amount`);
            await expect(amount).toHaveText(/\d+ \/ \d+/);
            await expect(amount).toHaveCSS('opacity', '1');
        }
    });

test('shows icons while the browser has taken its graphics away, and pictures once they are back', async ({
    page,
}) => {
    await page.goto('/?renderer=flat');
    await expect(page.locator('#skill-bar .slot[data-skill]').first()).toBeAttached();
    await expect(icon(page)).toBeHidden();
    const canvas = page.locator('#vessel-bar > canvas');
    const loss = await canvas.evaluateHandle((element) =>
        (element as HTMLCanvasElement).getContext('webgl2')?.getExtension('WEBGL_lose_context'),
    );
    await loss.evaluate((one) => one?.loseContext());
    await expect(icon(page)).toBeVisible();
    await expect(canvas).toBeHidden();
    await loss.evaluate((one) => one?.restoreContext());
    await expect(icon(page)).toBeHidden();
    await expect(canvas).toBeVisible();
});

test('fits into a narrow window, also when it becomes one', async ({ page }) => {
    await play(page, 'warden');
    await page.goto('/?renderer=flat');
    await expect(page.locator('#health')).toBeVisible();
    for (const width of [1280, 800, 500]) {
        await page.setViewportSize({ width, height: 720 });
        for (const orb of ['#health', '#resource'])
            await expect(page.locator(orb)).toBeInViewport({ ratio: 0.97 });
    }
});

test('a hand of cards can be pointed at in its orb', async ({ page, game }) => {
    await play(page, 'hexdealer');
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'hexdealer');
    await expect.poll(own).toBeDefined();
    const witch = own();
    if (witch) giveBuff(content, witch, 'moon', witch.id);
    await page.locator('#buff-bar .buff.card').hover();
    await expect(page.locator('#buff-bar .buff.card .tooltip')).toBeVisible();
});

test('evasion charges stand along the orb of health, and show when some are used', async ({
    page,
    game,
}) => {
    await play(page, 'dancer');
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'dancer');
    await expect.poll(own).toBeDefined();
    const dancer = own();
    if (!dancer?.inventory) throw new Error('Nobody is there');
    const charges = page.locator('#evasion .charge');
    dancer.inventory = { ...dancer.inventory, worn: {} };
    await expect(charges).toHaveCount(0);
    const torso = { id: 9001, kind: 'couriersWindbreaker', level: 1 };
    dancer.inventory = { ...dancer.inventory, worn: { torso } };
    await expect(charges).toHaveCount(2);
    await expect(page.locator('#evasion')).toHaveAttribute('data-state', 'full');
    dancer.evasion = { spent: 1, recovered: 0 };
    await expect(page.locator('#evasion')).toHaveAttribute('data-state', 'used');
    await expect(page.locator('#evasion .charge[data-state="returning"]')).toHaveCount(1);
    // One comes back by itself.
    await expect(page.locator('#evasion')).toHaveAttribute('data-state', 'full');
});
