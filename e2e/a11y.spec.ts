import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Pages that cover every kind of layout: static lists, islands, forms, tables, the glossary.
const PAGES = [
  '',
  'exams/',
  'exams/toukei-2/',
  'exams/toukei-2/questions/',
  'exams/toukei-2/questions/o-120/',
  'exams/boki-3/questions/o-400/',
  'exams/suken-1/questions/o-006/',
  'exams/toukei-2/drill/',
  'exams/toukei-2/topics/testing/',
  'exams/toukei-2/formulas/',
  'glossary/',
  'glossary/standard-deviation/',
  'me/',
  'tools/distributions/',
];

for (const path of PAGES) {
  test(`no serious accessibility problems: /${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      // KaTeX output carries its own MathML for screen readers and hides the visual copy.
      .exclude('.katex-html')
      .analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(
      serious.map((v) => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')}`),
    ).toEqual([]);
  });
}
