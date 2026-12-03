/**
 * Regions that scroll sideways (long display formulas, wide answer sheets) must be reachable
 * from the keyboard (WCAG 2.1.1). Make the ones that actually overflow focusable.
 */
const SELECTOR = '.katex-display, [data-scroll-x]';

function mark() {
  for (const el of document.querySelectorAll<HTMLElement>(SELECTOR)) {
    if (el.hasAttribute('tabindex') || el.scrollWidth <= el.clientWidth + 1) continue;
    el.tabIndex = 0;
    if (el.classList.contains('katex-display') && !el.hasAttribute('aria-label')) {
      el.setAttribute('role', 'group');
      el.setAttribute('aria-label', '数式（横にスクロールできます）');
    }
  }
}

let timer: number | undefined;
const schedule = () => {
  window.clearTimeout(timer);
  timer = window.setTimeout(mark, 150);
};

window.addEventListener('load', mark);
window.addEventListener('resize', schedule);
// Islands render after load (drills, mocks, answer tables).
new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
