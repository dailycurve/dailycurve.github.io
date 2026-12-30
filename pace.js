// The two calculators for a bulk or a cut. Everything is computed in the page.
import { draw } from '/plot.js?c747a177';
import { POUND, averages, example, mean, parse, pounds, readDays, say, weekly } from '/weigh.js?c6ca83fa';

const DAY = 86400000, words = JSON.parse(document.querySelector('[data-words]').textContent);
const language = document.documentElement.lang, locale = language === 'ar' ? 'ar-u-nu-latn' : language;
const plain = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
const signed = new Intl.NumberFormat(locale, { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

// Shares of body weight a week, slow and fast end. The sources are named on the page.
const RANGES = { bulk: [[.0025, .005], [.001, .0025]], cut: [[-.005, -.01]] };
const comma = plain.format(1.5)[1];

/** How far the weigh-ins scatter around the straight line through them. */
function scatter(days) {
  const points = days.map((v, i) => [i, v]).filter(p => p[1] !== null), x = mean(points.map(p => p[0])), y = mean(points.map(p => p[1]));
  const slope = points.reduce((sum, p) => sum + (p[0] - x) * (p[1] - y), 0) / points.reduce((sum, p) => sum + (p[0] - x) ** 2, 0);
  return Math.sqrt(points.reduce((sum, p) => sum + (p[1] - y - slope * (p[0] - x)) ** 2, 0) / Math.max(1, points.length - 2));
}

// What someone's own weigh-ins say, for the second calculator. The example says nothing there.
let real = null, shown = '', typed = false;

function rate(phase, form, box, canvas) {
  real = null;
  const [answer, detail, table] = ['answer', 'detail', 'weeks'].map(name => box.querySelector(`[data-${name}]`));
  const unit = words[form.elements.unit.value], { days } = readDays(form.elements.values.value);
  const line = averages(days), first = line[0], last = line.at(-1);
  table.closest('table').hidden = days.length < 14;
  if (days.length < 14 || !first || last[0] - first[0] < 7) { answer.textContent = words.need; detail.textContent = ''; return draw(canvas, [], [], plain); }
  const weeks = (last[0] - first[0]) / 7, week = (last[1] - first[1]) / weeks, share = week / first[1];
  const [slow, fast] = RANGES[phase][form.elements.level?.value ?? 0], way = Math.sign(fast), pace = share * way;
  // Nine of ten results lie this close when the days scatter by chance.
  // Neighbouring days are alike: with 40% shared, as in noise.py, the error of a 7-day average is 1.42 times larger.
  const margin = 1.645 * 1.42 * scatter(days) * Math.sqrt(2 / 7) / weeks / first[1];
  if (form.elements.values.value !== shown) real = { share, weight: last[1] };
  const place = value => value <= 0 ? 'other' : value < Math.abs(slow) ? 'slow' : value > Math.abs(fast) ? 'fast' : 'inside';
  answer.textContent = say(words.week, { value: `${signed.format(week)} ${unit}` });
  const unsure = place(pace - margin) !== place(pace + margin) && margin > Math.abs(fast - slow) / 2;
  const range = `${percent.format(Math.abs(slow))}–${percent.format(Math.abs(fast))}`;
  detail.textContent = `${say(words.share, { percent: percent.format(Math.abs(share)), margin: percent.format(margin) })} ${say(unsure ? words.unsure : words[place(pace)], { range })}`;
  const bound = part => ({ points: [first, [last[0], first[1] * (1 + part / 7 * (last[0] - first[0]))]], color: '--muted', width: 2, dash: [5, 7], alpha: .7 });
  draw(canvas, [bound(slow), bound(fast), { points: days.map((v, i) => [i, v]).filter(p => p[1] !== null), color: '--line', width: 2, alpha: .38 },
    { points: line, color: '--average', width: 4, end: true }], [[0, '1'], [days.length - 1, String(days.length)]], plain);
  weekly(table, days, now => `${plain.format(now)} ${unit}`, signed.format);
}

function length(phase, form, box, canvas) {
  const [answer, detail] = ['answer', 'detail'].map(name => box.querySelector(`[data-${name}]`));
  const unit = words[form.elements.unit.value], now = parse(form.elements.now.value), goal = parse(form.elements.goal.value);
  const range = RANGES[phase][form.elements.level?.value ?? 0];
  if (now === null || goal === null || (goal - now) * range[1] <= 0) { answer.textContent = words.differ; detail.textContent = ''; return draw(canvas, [], [], plain); }
  const [long, quick] = range.map(part => Math.log(goal / now) / Math.log(1 + part));
  const weeks = [quick, long].map(Math.ceil), today = Math.floor(Date.now() / DAY) * DAY, at = [quick, long].map(w => date.format(today + Math.ceil(w * 7) * DAY));
  answer.textContent = weeks[0] === weeks[1] ? say(words.about, { from: weeks[0] }) : say(words.weeks, { from: weeks[0], to: weeks[1] });
  const month = range.map(part => `${plain.format(now * (1 + part) ** 4)} ${unit}`);
  detail.textContent = [say(words.until, { from: at[0], to: at[1] }), quick > 4 ? say(words.month, { from: month[0], to: month[1] }) : '',
    real && real.share * range[1] > 0 ? say(words.arrive, { date: date.format(today + Math.ceil(Math.log(goal / now) / Math.log(1 + real.share) * 7) * DAY) }) : ''].join(' ').replace(/\.\./g, '.').trim();
  const path = (part, w) => Array.from({ length: 25 }, (_, i) => [i / 24 * w, now * (1 + part) ** (i / 24 * w)]);
  draw(canvas, [{ points: path(range[0], long), color: '--average', width: 3 }, { points: path(range[1], quick), color: '--line', width: 4, end: true }], [[0, '0'], [long, String(weeks[1])]], plain);
}

const parts = Object.fromEntries(['rate', 'length'].map(name => {
  const box = document.querySelector(`[data-pace=${name}]`);
  return [name, { box, form: box.querySelector('form'), canvas: box.querySelector('canvas'), phase: box.dataset.phase }];
}));
const { rate: first, length: second } = parts, update = () => {
  rate(first.phase, first.form, first.box, first.canvas);
  length(second.phase, second.form, second.box, second.canvas);
};
const values = first.form.elements.values, now = second.form.elements.now, mark = first.box.querySelector('[data-example]');
const factor = unit => unit === 'lb' ? POUND : 1 / POUND;

/** The choices of one calculator hold for the other. */
function follow(from, to) {
  if (from.elements.level) to.elements.level.value = from.elements.level.value;
  const unit = from.elements.unit.value;
  if (values.value === shown) shown = values.value = example(first.phase, unit, comma);
  if (second.unit !== unit) for (const field of [now, second.form.elements.goal]) { const value = parse(field.value); if (value && second.unit) field.value = String(Math.round(value * factor(unit))); }
  second.unit = to.elements.unit.value = unit;
}

now.addEventListener('input', () => { typed = true; });
// The example steps aside for the own numbers and comes back when nothing was written.
values.addEventListener('focus', () => { if (values.value === shown) values.value = ''; });
values.addEventListener('blur', () => { if (!values.value.trim()) { values.value = shown; mark.hidden = false; update(); } });
values.addEventListener('input', () => { mark.hidden = values.value !== shown; });
for (const [own, other] of [[first, second], [second, first]]) {
  own.form.addEventListener('change', () => { follow(own.form, other.form); update(); });
  own.form.addEventListener('input', () => {
    update();
    // The latest average is the weight now, unless someone wrote another one.
    if (own === first && real && !typed && values.value !== shown) { now.value = plain.format(real.weight); update(); }
  });
  own.form.addEventListener('submit', event => event.preventDefault());
  new ResizeObserver(update).observe(own.canvas);
}
second.unit = 'kg';
if (pounds()) first.form.elements.unit.value = 'lb';
shown = values.value = example(first.phase, first.form.elements.unit.value, comma);
follow(first.form, second.form);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', update);
document.fonts?.ready.then(update);
