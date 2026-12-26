import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page) => {
  const errors: string[] = [], outside: string[] = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => { if (!/^(http:\/\/127\.0\.0\.1:4190|data:|blob:)/.test(request.url())) outside.push(request.url()); });
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  return { errors, outside };
};
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const lesson = (page: Page, number: number) => page.getByRole('navigation', { name: 'Lessons' }).getByRole('button', { name: new RegExp(`^Lesson ${number},`) });

test('the first lesson is done by hand, heard, kept, and undone', async ({ page }) => {
  const { errors, outside } = await open(page);
  await expect(page.getByRole('heading', { name: 'The pulse' })).toBeVisible();
  for (const step of [1, 5, 9]) await press(page, `Kick step ${step}`);
  await expect(page.locator('.goals .met')).toHaveCount(0);
  await press(page, 'Play');
  await expect(page.locator('.lesson-key.lit')).toHaveCount(1);
  // Changed while it plays.
  await press(page, 'Kick step 13');
  await expect(page.locator('.goals .met')).toHaveCount(1);
  await expect(lesson(page, 1)).toHaveAccessibleName('Lesson 1, The pulse, done');
  await press(page, 'Kick step 13');
  await expect(page.getByRole('button', { name: 'Kick step 13, soft', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await press(page, 'Undo');
  await expect(page.getByRole('button', { name: 'Kick step 13', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await press(page, 'Stop');
  await expect(page.locator('.lesson-key.lit')).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Kick step 13', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]); expect(outside).toEqual([]);
});

test('what is played reaches the speakers, and stops', async ({ page }) => {
  // Listens where the page's sound leaves it.
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect as any;
    (window as any).loudest = 0;
    AudioNode.prototype.connect = function (this: AudioNode, ...to: any[]) {
      if (to[0] instanceof AudioDestinationNode) {
        const tap = this.context.createAnalyser(), data = new Float32Array(2048); connect.call(this, tap);
        setInterval(() => { tap.getFloatTimeDomainData(data); (window as any).now = Math.max(...data.map(Math.abs)); (window as any).loudest = Math.max((window as any).loudest, (window as any).now); }, 20);
      }
      return connect.apply(this, to);
    } as any;
  });
  await open(page);
  await lesson(page, 13).click();
  await expect(page.locator('.status')).toContainText('You had no drums or bass or chords or melody yet');
  await press(page, 'Play');
  await expect.poll(() => page.evaluate(() => (window as any).loudest)).toBeGreaterThan(0.1);
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => (window as any).loudest)).toBeLessThan(1);
  await press(page, 'Stop');
  await expect.poll(() => page.evaluate(() => (window as any).now)).toBeLessThan(0.01);
});

test('all sixteen lessons, to a link that holds the song', async ({ page }, testInfo) => {
  const { errors } = await open(page);
  for (let number = 1; number <= 16; number++) {
    await expect(lesson(page, number)).toHaveAttribute('aria-current', 'step');
    // The machine is there to be used, not only filled in.
    const first = page.locator('.machine').locator('.key, input, select, .part').first();
    await expect(first).toBeVisible();
    if (await page.locator('.machine .key').count()) { await page.locator('.machine .key').last().click(); await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled(); await press(page, 'Undo'); }
    if (number < 16) await press(page, 'Show Me'); else await page.getByLabel('Name', { exact: true }).fill('Night Bus Home');
    await expect(page.locator('.goals li:not(.met)')).toHaveCount(0);
    // Nothing is wider than the page.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `lesson ${number}`).toBeLessThanOrEqual(0);
    if ([1, 4, 7, 9, 10, 12, 13, 15, 16].includes(number)) await page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-${String(number).padStart(2, '0')}.png`), fullPage: true });
    if (number < 16) await press(page, 'Next Lesson');
  }
  await expect(page.locator('.lesson-key.done')).toHaveCount(16);
  await expect(page.getByRole('link', { name: 'Open in Discobot', exact: true })).toHaveAttribute('href', /^https:\/\/iw978599\.github\.io\/discobot\/#song=[\w-]{500,}$/);
  const download = page.waitForEvent('download');
  await press(page, 'Save Project File');
  expect((await download).suggestedFilename()).toBe('Night Bus Home.json');
  expect(errors).toEqual([]);
});

test('the notes are one Tab stop, moved through with the arrows', async ({ page }) => {
  await open(page);
  await lesson(page, 7).click();
  await page.getByRole('button', { name: 'Bass A1 step 1', exact: true }).focus();
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Bass C2 step 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.keys')))).toBe(false);
});
