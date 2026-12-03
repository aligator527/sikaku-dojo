import { expect, test } from '@playwright/test';

// Fixed questions used as fixtures: a single-choice, two tables and an essay.
const SINGLE = 'exams/toukei-2/questions/o-120/';
const TABLE = 'exams/boki-3/questions/o-400/';
const TABLE_SELECT = 'exams/boki-2/questions/o-400/';
const ESSAY = 'exams/suken-1/questions/o-006/';

test('home and exam pages load', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('h1').first()).toBeVisible();
  await page.goto('exams/toukei-2/');
  await expect(page.getByRole('heading', { name: '合格可能性の目安' })).toBeVisible();
});

test('a single-choice question is graded and records progress', async ({ page }) => {
  await page.goto(SINGLE);
  await page.locator('input[type=radio]').first().check({ force: true });
  await expect(page.getByRole('status')).toContainText(/正解|不正解/);
  const stored = await page.evaluate(() => localStorage.getItem('sikaku-dojo:progress:v1'));
  expect(stored).toContain('toukei-2/o-120');
});

test('explanations link glossary terms and show a definition card', async ({ page }) => {
  await page.goto(SINGLE);
  await page.locator('details[id^=explanation] > summary').click();
  const link = page.locator('details[id^=explanation] a.term-link').first();
  await link.hover();
  await expect(page.locator('#term-card')).toBeVisible();
  await expect(page.locator('#term-card')).toContainText('用語集で詳しく');
});

test('a table question grades box by box', async ({ page }) => {
  await page.goto(TABLE);
  const boxes = page.locator('article table input');
  await expect(boxes.first()).toBeVisible();
  // 現金 row: the 貸借対照表 借方 box (the 7th box of the row) is 150,000.
  await page.getByLabel('現金 貸借対照表 借方').fill('150000');
  await page.getByRole('button', { name: '解答する' }).click();
  await expect(page.getByRole('status')).toContainText('33欄中 1欄 正解');
});

test('a table question with account choices can be fully correct', async ({ page }) => {
  await page.goto(TABLE_SELECT);
  const selects = page.locator('article table select');
  await selects.nth(0).selectOption('次期繰越');
  await selects.nth(1).selectOption('前期繰越');
  await selects.nth(2).selectOption('減価償却費');
  const inputs = page.locator('article table input');
  for (const [i, v] of ['200000', '100000', '100000', '200000', '200000'].entries())
    await inputs.nth(i).fill(v);
  await page.getByRole('button', { name: '解答する' }).click();
  await expect(page.getByRole('status')).toContainText('8欄中 8欄 正解');
});

test('an essay is self-checked step by step', async ({ page }) => {
  await page.goto(ESSAY);
  await page.getByRole('textbox').first().fill('（答案）');
  await page.locator('details[id^=explanation] > summary').click();
  const steps = page.getByRole('checkbox');
  await expect(steps.first()).toBeVisible();
  await steps.first().check();
  await page.getByRole('button', { name: '自己採点を記録' }).click();
  await expect(page.getByRole('status')).toContainText('自己採点');
});

test('a drill starts and shows a question', async ({ page }) => {
  await page.goto('exams/toukei-2/drill/');
  await page.getByRole('button', { name: '演習を始める' }).click();
  await expect(page.getByText(/^1 \/ \d+$/)).toBeVisible();
});

test('the 3級 exam-format mock has 18 questions', async ({ page }) => {
  await page.goto('exams/boki-3/mock/full/');
  await page.getByRole('button', { name: '開始する' }).click();
  await expect(page.getByText('1 / 18')).toBeVisible();
});

test('the glossary filters in place', async ({ page }) => {
  await page.goto('glossary/');
  const visible = page.locator('li[data-exams]:visible');
  const before = await visible.count();
  await page.getByRole('searchbox').fill('分散分析');
  await expect.poll(() => visible.count()).toBeLessThan(before);
  await expect(page.getByRole('link', { name: '分散分析', exact: true })).toBeVisible();
});

test('flashcards turn over', async ({ page }) => {
  await page.goto('glossary/cards/?exam=toukei-2');
  await expect(page.getByText(/段階 \d\/5/)).toBeVisible();
  await page.keyboard.press(' ');
  await expect(page.getByRole('link', { name: '詳しい解説' })).toBeVisible();
});

test('the printable booklet lists questions and answers', async ({ page }) => {
  await page.goto('exams/toukei-2/topics/testing/print/');
  await expect(page.locator('article.pq').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: '解答・解説' })).toBeVisible();
});

test('similar questions are listed under a question', async ({ page }) => {
  await page.goto(SINGLE);
  const list = page.getByRole('region', { name: '類題' }).or(page.locator('section.similar'));
  await expect(list.locator('a').first()).toBeVisible();
});

test("the home page shows today's menu once an exam date is set", async ({ page }) => {
  await page.goto('exams/toukei-2/');
  const inMonth = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('受験予定日').fill(inMonth);
  await expect(page.getByText(/1日の目安：新しい問題 \d+問/)).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /カレンダーに追加/ }).click();
  expect((await download).suggestedFilename()).toBe('sikaku-dojo-toukei-2.ics');
  await page.goto('');
  await expect(page.getByRole('heading', { name: '今日のメニュー' })).toBeVisible();
  await expect(page.getByRole('link', { name: /新しい問題 \d+問/ })).toBeVisible();
});
