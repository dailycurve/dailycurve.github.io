import { LiveCurve } from '/curve.js?e9f9d302';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const root = document.documentElement, DAY = 86400000, start = Date.UTC(2026, 10, 7);
const sample = [[0, 3010], [4, 3040], [9, 3120], [13, 3100], [17, 3190], [21, 3250], [25, 3240], [29, 3320], [32, 3410], [35, 3600], [38, 3860], [41, 4090], [44, 4200], [47, 4140], [50, 4820]];
const live = new LiveCurve($('[data-curve]'), sample.map(([d, value]) => ({ at: start + d * DAY, value })));

const form = $('[data-log]'), value = form.elements.value, state = $('[data-state]');
const named = () => { live.name = form.elements.name.value; live.lay(); };
form.elements.name.addEventListener('input', named);
named();
document.fonts?.ready.then(() => live.resize());
const number = new Intl.NumberFormat(root.lang, { maximumFractionDigits: 2 });
const read = () => Number(value.value.replace(/\s/g, '').replace(',', '.'));
const steps = () => { const size = Math.abs(read()) || 1; return 10 ** Math.max(-1, Math.floor(Math.log10(size)) - 2); };
for (const button of form.querySelectorAll('[data-by]')) button.addEventListener('click', () => {
  const now = read(), by = steps() * button.dataset.by;
  value.value = String(Math.round(((Number.isFinite(now) ? now : 0) + by) * 100) / 100);
});
form.addEventListener('submit', e => {
  e.preventDefault();
  const entry = read();
  if (value.value.trim() === '' || !Number.isFinite(entry) || Math.abs(entry) > 1e9) { value.setAttribute('aria-invalid', 'true'); value.focus(); return; }
  value.removeAttribute('aria-invalid');
  // A number of another size belongs to another curve, so the sample takes that size first.
  const share = entry / live.entries.at(-1).value;
  if (share > 0 && (share < .4 || share > 2.5)) live.scale(share * .96);
  live.add(entry);
  state.textContent = `${form.elements.name.value}: ${number.format(entry)}`;
});

// Palettes: the widgets change, and the page wears the same colors.
const dark = matchMedia('(prefers-color-scheme: dark)');
function wear(button) {
  const [d, l] = [button.dataset.dark, button.dataset.light].map(v => v.split(' ')), c = dark.matches ? d : l;
  ['field', 'start', 'line', 'dot', 'average', 'light', 'text', 'muted'].forEach((name, i) => root.style.setProperty('--' + name, '#' + c[i]));
  for (const picture of $$('[data-widget]')) {
    picture.querySelector('source').srcset = `/pictures/${picture.dataset.widget}-${button.value}-dark.webp`;
    picture.querySelector('img').src = `/pictures/${picture.dataset.widget}-${button.value}-light.webp`;
  }
  for (const b of $$('[data-dark]')) b.setAttribute('aria-pressed', b === button);
  $('meta[name=theme-color]').content = '#' + c[0];
  live.colors();
}
for (const button of $$('[data-dark]')) button.addEventListener('click', () => wear(button));
dark.addEventListener('change', () => { const on = $('[data-dark][aria-pressed=true]'); on.value === 'daily' ? (root.removeAttribute('style'), live.colors()) : wear(on); });
