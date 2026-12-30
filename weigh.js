// What the weight pages share: reading a pasted list, the 7-day average and an example.
const DAY = 86400000;
export const POUND = 2.2046226;
/** Pounds for people of a country that weighs in pounds, when they read the page in their own language. */
export const pounds = () => /-(US|LR|MM)\b/.test(navigator.language) && navigator.language.split('-')[0] === document.documentElement.lang.split('-')[0];
export const parse = text => { const value = Number(text.trim().replace(',', '.')); return text.trim() !== '' && value > 0 && Number.isFinite(value) ? value : null; };
export const say = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => values[name]);
export const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
export const cell = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
const stamp = /\d{1,4}([-./])\d{1,2}\1\d{1,4}/;
// The last number of a line, so a date, a time or a unit may stand beside it.
export const reading = line => parse((line.replace(/\d{1,4}([-./])\d{1,2}\1\d{1,4}|\d{1,2}:\d{2}(:\d{2})?/g, ' ').match(/\d+(?:[.,]\d+)?(?=\D*$)/) ?? [''])[0]);

/** One value a day, null where a day is missing. With a date on every line the days keep their distance and their order. */
export function readDays(text) {
  const lines = text.replace(/^\s+|\s+$/g, '').split('\n'), full = lines.filter(line => line.trim());
  const dates = full.map(line => line.match(stamp)?.[0].split(/[-./]/).map(Number));
  const plain = { days: lines.map(reading), from: null };
  if (full.length < 2 || dates.some(d => !d)) return plain;
  const day = dates.some(d => d[0] < 1000 && d[0] > 12) || !dates.some(d => d[0] < 1000 && d[1] > 12) && !/-(US|PH)\b/.test(navigator.language);
  const at = dates.map(([a, b, c]) => a > 999 ? Date.UTC(a, b - 1, c) : Date.UTC(c < 100 ? 2000 + c : c, (day ? b : a) - 1, day ? a : b)).map(t => t / DAY);
  const from = Math.min(...at), length = Math.max(...at) - from + 1;
  if (!(length > 1 && length < 4000)) return plain;
  const days = Array(length).fill(null);
  full.forEach((line, i) => { days[at[i] - from] = reading(line) ?? days[at[i] - from]; });
  return { days, from: from * DAY };
}

/** The mean of the days that have a value among the last seven, from the seventh day on. */
export function averages(days) {
  const out = [];
  for (let i = 6; i < days.length; i++) {
    const known = days.slice(i - 6, i + 1).filter(v => v !== null);
    if (known.length >= 3) out.push([i, mean(known)]);
  }
  return out;
}

/** Fills a table with the average of every week and its change. */
export function weekly(table, days, text, change) {
  let before = null;
  table.replaceChildren();
  for (let i = 0; i * 7 < days.length; i++) {
    const known = days.slice(i * 7, i * 7 + 7).filter(v => v !== null);
    if (known.length < 3) continue;
    const row = document.createElement('tr'), now = mean(known);
    row.append(cell('th', String(i + 1)), cell('td', text(now)), cell('td', before === null ? '' : change(now - before)));
    table.append(row); before = now;
  }
}

// Eight weeks that anyone could have, with one missed day.
const NOISE = [.2, -.5, .3, .6, -.2, -.6, .1, .5, -.3, .4, -.7, .2, null, -.1, .6, -.4, .1, .7, -.5, -.2, .3, -.6, .4, .1, -.3, .5, -.4, .2, -.1, .6, .2, -.5, .3, -.3, .5, -.2, -.6, .4, .1, -.4, .5, .1, -.3, .4, .2, -.5, .6, -.2, -.4, .3, .5, -.6, .1, .4, -.3, .2];
const EXAMPLE = { bulk: [72, .04], cut: [84, -.085] };
export const example = (phase, unit, comma) => NOISE.map((swing, i) => swing === null ? ''
  : ((EXAMPLE[phase][0] + EXAMPLE[phase][1] * i + swing) * (unit === 'lb' ? POUND : 1)).toFixed(1).replace('.', comma)).join('\n');
