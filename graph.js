// The weight graph. Everything is computed in the page.
import { draw } from '/plot.js?c747a177';
import { POUND, averages, example, parse, pounds, readDays, say, weekly } from '/weigh.js?c6ca83fa';

const DAY = 86400000, words = JSON.parse(document.querySelector('[data-words]').textContent);
const language = document.documentElement.lang, locale = language === 'ar' ? 'ar-u-nu-latn' : language;
const plain = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
const signed = new Intl.NumberFormat(locale, { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
const long = new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const short = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const box = document.querySelector('[data-graph]'), form = box.querySelector('form'), canvas = box.querySelector('canvas');
const [answer, detail, table, mark, save] = ['answer', 'detail', 'weeks', 'example', 'save'].map(name => box.querySelector(`[data-${name}]`));
const { values, goal, unit } = form.elements, comma = plain.format(1.5)[1];
let shown = '', picture = null;

function update() {
  const name = words[unit.value], { days, from } = readDays(values.value), points = days.map((v, i) => [i, v]).filter(p => p[1] !== null), aim = parse(goal.value);
  const average = averages(days), line = average.length > 1 ? average : points;
  table.closest('table').hidden = days.length < 14 || average.length < 2; save.hidden = points.length < 2;
  if (points.length < 2) { answer.textContent = words.few; detail.textContent = ''; picture = null; return draw(canvas, [], [], plain); }
  const first = line[0], last = line.at(-1), change = last[1] - first[1], weeks = (last[0] - first[0]) / 7, weight = value => `${plain.format(value)} ${name}`;
  answer.textContent = say(words.total, { value: `${signed.format(Math.round(change * 10) / 10)} ${name}` });
  const left = aim === null ? 0 : (aim - last[1]) / change * (last[0] - first[0]);
  const at = (from ?? Math.floor(Date.now() / DAY) * DAY - (days.length - 1) * DAY) + (last[0] + left) * DAY;
  detail.textContent = [say(words.span, { from: weight(first[1]), to: weight(last[1]) }), weeks >= 1 ? `${say(words.week, { value: `${signed.format(change / weeks)} ${name}` })}.` : '',
    weeks >= 1 && left > 0 && left < 1500 ? say(words.reach, { goal: weight(aim), date: long.format(at) }) : ''].join(' ').replace(/\.\./g, '.').trim();
  const lines = [{ points, color: '--line', width: 2, alpha: average.length > 1 ? .38 : 1 }];
  if (aim !== null) lines.unshift({ points: [[0, aim], [days.length - 1, aim]], color: '--muted', width: 2, dash: [5, 7], alpha: .7 });
  lines.push({ points: line, color: average.length > 1 ? '--average' : '--line', width: 4, end: true });
  const labels = from === null ? [[0, '1'], [days.length - 1, String(days.length)]] : [[0, short.format(from)], [days.length - 1, short.format(from + (days.length - 1) * DAY)]];
  picture = [lines, labels]; draw(canvas, ...picture, plain);
  weekly(table, days, weight, signed.format);
}

const fill = () => { shown = values.value = example('cut', unit.value, comma); mark.hidden = false; };
values.addEventListener('focus', () => { if (values.value === shown) values.value = ''; });
values.addEventListener('blur', () => { if (!values.value.trim()) { values.value = shown; mark.hidden = false; update(); } });
values.addEventListener('input', () => { mark.hidden = values.value !== shown; });
unit.addEventListener('change', () => {
  const aim = parse(goal.value);
  if (aim !== null) goal.value = String(Math.round(aim * (unit.value === 'lb' ? POUND : 1 / POUND)));
  if (values.value === shown) fill();
  update();
});
form.addEventListener('input', update);
form.addEventListener('submit', event => event.preventDefault());
save.addEventListener('click', () => {
  // Drawn again on a sheet of a fixed size, so a phone saves a sharp picture too.
  const sheet = document.createElement('canvas'), chart = document.createElement('canvas'), c = sheet.getContext('2d'), look = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  draw(chart, ...picture, plain, { width: 640, height: 360, dense: 2 });
  sheet.width = 1360; sheet.height = 900; c.fillStyle = look('--field'); c.fillRect(0, 0, 1360, 900);
  c.fillStyle = look('--text'); c.font = `700 44px ${look('--face')}`; c.direction = document.dir || 'ltr'; c.textAlign = document.dir === 'rtl' ? 'right' : 'left';
  c.fillText(answer.textContent, document.dir === 'rtl' ? 1320 : 40, 76); c.drawImage(chart, 40, 110);
  c.direction = 'ltr'; c.textAlign = 'left'; c.fillStyle = look('--muted'); c.font = `24px ${look('--face')}`; c.fillText('dailycurve.github.io', 40, 868);
  sheet.toBlob(blob => {
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'weight-graph.png' });
    link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
});
if (pounds()) { unit.value = 'lb'; goal.value = '172'; }
fill();
new ResizeObserver(update).observe(canvas);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', update);
document.fonts?.ready.then(update);
