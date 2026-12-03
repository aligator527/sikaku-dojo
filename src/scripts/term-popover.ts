/**
 * Definition cards for glossary links in explanations (a.term-link, added at build time by
 * src/lib/markdown/link-terms.ts). Hover or keyboard focus shows the card; on touch screens the
 * first tap shows it and a second tap follows the link. Works for islands rendered later too,
 * because everything is delegated from the document.
 */
const LINK = 'a.term-link[data-term-summary]';
let card: HTMLDivElement | undefined;
let current: HTMLAnchorElement | undefined;
let hideTimer: number | undefined;

function ensureCard(): HTMLDivElement {
  if (card) return card;
  card = document.createElement('div');
  card.id = 'term-card';
  card.className = 'term-card';
  card.setAttribute('role', 'tooltip');
  card.hidden = true;
  card.addEventListener('pointerenter', () => window.clearTimeout(hideTimer));
  card.addEventListener('pointerleave', () => scheduleHide());
  document.body.append(card);
  return card;
}

function place(link: HTMLAnchorElement, el: HTMLDivElement) {
  const r = link.getBoundingClientRect();
  const margin = 8;
  const width = Math.min(320, window.innerWidth - margin * 2);
  el.style.width = `${width}px`;
  const left = Math.min(Math.max(margin, r.left), window.innerWidth - width - margin);
  el.style.left = `${left + window.scrollX}px`;
  const below = r.bottom + 6;
  const height = el.offsetHeight;
  const top =
    below + height > window.innerHeight - margin && r.top - height - 6 > margin ? r.top - height - 6 : below;
  el.style.top = `${top + window.scrollY}px`;
}

function show(link: HTMLAnchorElement) {
  window.clearTimeout(hideTimer);
  const el = ensureCard();
  if (current && current !== link) current.removeAttribute('aria-describedby');
  current = link;
  el.replaceChildren();
  const name = document.createElement('strong');
  name.textContent = link.dataset.termName ?? link.textContent ?? '';
  const summary = document.createElement('p');
  summary.textContent = link.dataset.termSummary ?? '';
  const more = document.createElement('a');
  more.href = link.href;
  more.textContent = '用語集で詳しく';
  el.append(name, summary, more);
  el.hidden = false;
  link.setAttribute('aria-describedby', el.id);
  place(link, el);
}

function hide() {
  if (card) card.hidden = true;
  current?.removeAttribute('aria-describedby');
  current = undefined;
}

function scheduleHide() {
  window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(hide, 180);
}

const linkOf = (target: EventTarget | null) =>
  target instanceof Element ? (target.closest(LINK) as HTMLAnchorElement | null) : null;

document.addEventListener('pointerover', (e) => {
  if (e.pointerType === 'mouse') {
    const link = linkOf(e.target);
    if (link) show(link);
  }
});
document.addEventListener('pointerout', (e) => {
  if (e.pointerType === 'mouse' && linkOf(e.target)) scheduleHide();
});
document.addEventListener('focusin', (e) => {
  const link = linkOf(e.target);
  if (link) show(link);
});
document.addEventListener('focusout', (e) => {
  if (linkOf(e.target)) scheduleHide();
});
// Touch: the first tap opens the card instead of leaving the page.
let lastPointer = 'mouse';
document.addEventListener('pointerdown', (e) => {
  lastPointer = e.pointerType;
  if (card && !card.hidden && !card.contains(e.target as Node) && !linkOf(e.target)) hide();
});
document.addEventListener('click', (e) => {
  const link = linkOf(e.target);
  if (!link || lastPointer === 'mouse') return;
  if (current !== link || card?.hidden) {
    e.preventDefault();
    show(link);
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hide();
});
window.addEventListener('scroll', () => current && card && !card.hidden && place(current, card), {
  passive: true,
});
