// How long to a goal weight. Everything is computed in the page.
import { draw } from '/plot.js?acfab9f6';
import { POUND, parse, pounds, say } from '/weigh.js?c6ca83fa';

const DAY = 86400000, words = JSON.parse(document.querySelector('[data-words]').textContent);
const language = document.documentElement.lang, locale = language === 'ar' ? 'ar-u-nu-latn' : language;
const plain = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
const exact = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const box = document.querySelector('[data-goal]'), form = box.querySelector('form'), canvas = box.querySelector('canvas');
const [answer, detail, low] = ['answer', 'detail', 'low'].map(name => box.querySelector(`[data-${name}]`));
const { now, goal, unit } = form.elements, day = form.elements.date;
// The slow and the fast end of the pace that the CDC names, a week. Nobody is sent faster than 1% of the body weight.
const PACE = { kg: [.5, 1], lb: [1, 2] };
const height = cm => language === 'en' && unit.value === 'lb' ? `${Math.floor(Math.ceil(cm / 2.54) / 12)}′${Math.ceil(cm / 2.54) % 12}″` : new Intl.NumberFormat(locale, { style: 'unit', unit: 'centimeter' }).format(cm);
const pace = (unit, weight) => { const fast = Math.min(PACE[unit][1], weight / 100); return [Math.min(PACE[unit][0], fast * .6), fast]; };

function update() {
  const from = parse(now.value), to = parse(goal.value), name = words[unit.value];
  if (from === null || to === null || to >= from) { answer.textContent = words.differ; detail.textContent = ''; low.hidden = true; return draw(canvas, [], [], plain); }
  const [slow, fast] = pace(unit.value, from), local = new Date(), today = Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()), left = from - to, quick = left / fast, slowly = left / slow, at = weeks => date.format(today + Math.ceil(weeks * 7) * DAY);
  const mark = (kind, value) => Object.assign(document.createElement('span'), { className: kind, textContent: say(words.week, { value: `${exact.format(value)} ${name}` }) });
  box.querySelector('[data-legend]').replaceChildren(mark('fast', fast), mark('average', slow));
  const range = [quick, slowly].map(Math.ceil);
  answer.textContent = range[0] === range[1] ? say(words.about, { from: range[0] }) : say(words.weeks, { from: range[0], to: range[1] });
  const lines = [{ points: [[0, from], [slowly, to]], color: '--average', width: 3 }, { points: [[0, from], [quick, to]], color: '--line', width: 4, end: true }];
  let text = say(words.until, { from: at(quick), to: at(slowly) }), end = slowly;
  if (day.value) {
    const own = (Date.parse(day.value + 'T00:00Z') - today) / DAY / 7, need = left / own;
    if (!(own >= 1)) text += ` ${words.past}`;
    else {
      text += ` ${say(words.by, { date: date.format(Date.parse(day.value + 'T00:00Z')), value: `${exact.format(need)} ${name}` })} `
        + (need > fast * 1.005 ? say(words.fast, { fast: `${exact.format(fast)} ${name}` }) : need < slow * .995 ? words.slow : words.healthy);
      lines.unshift({ points: [[0, from], [own, to]], color: '--dot', width: 3, dash: [6, 7] }); end = Math.max(end, own);
    }
  }
  detail.textContent = text.replace(/\.\./g, '.'); // some languages end a date with a full stop
  // The page does not know how tall someone is, so it says for whom this goal is too light: a body mass index under 18.5.
  const tall = Math.ceil(Math.sqrt((unit.value === 'lb' ? to / POUND : to) / 18.5) * 100);
  low.hidden = tall > 185;
  if (!low.hidden) low.textContent = say(words.low, { goal: `${plain.format(to)} ${name}`, height: height(tall) });
  draw(canvas, lines, [[0, '0'], [end, String(Math.ceil(end))]], plain);
}

unit.addEventListener('change', () => {
  for (const field of [now, goal]) { const value = parse(field.value); if (value !== null) field.value = String(Math.round(value * (unit.value === 'lb' ? POUND : 1 / POUND))); }
  update();
});
form.addEventListener('input', update);
form.addEventListener('submit', event => event.preventDefault());
if (pounds()) { unit.value = 'lb'; now.value = '185'; goal.value = '165'; }
new ResizeObserver(update).observe(canvas);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', update);
document.fonts?.ready.then(update);
