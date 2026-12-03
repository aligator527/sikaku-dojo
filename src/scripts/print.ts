/**
 * Printing: open every <details> (explanations, answers) so they reach the paper, and close
 * the ones that were closed once printing is done.
 */
let opened: HTMLDetailsElement[] = [];

window.addEventListener('beforeprint', () => {
  opened = [...document.querySelectorAll<HTMLDetailsElement>('details:not([open])')];
  for (const d of opened) d.open = true;
});

window.addEventListener('afterprint', () => {
  for (const d of opened) d.open = false;
  opened = [];
});

// Any [data-print] button prints the page.
document.addEventListener('click', (e) => {
  if (e.target instanceof Element && e.target.closest('[data-print]')) window.print();
});
