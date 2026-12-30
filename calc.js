// The two calculators. Everything is computed in the page.
import { trace } from '/curve.js?e9f9d302';

const DAY = 86400000, css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const form = document.querySelector('[data-calc]'), answer = document.querySelector('[data-answer]');
const detail = document.querySelector('[data-detail]'), canvas = document.querySelector('canvas');
const plain = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const day = new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const short = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const parse = text => { const value = Number(String(text).trim().replace(/\s/g, '').replace(',', '.')); return String(text).trim() !== '' && Number.isFinite(value) ? value : null; };

/** Lines of [x, y] points in the units of the values. */
function draw(lines, labels) {
  const box = canvas.getBoundingClientRect(), dense = Math.min(3, devicePixelRatio || 1), c = canvas.getContext('2d');
  canvas.width = Math.round(box.width * dense); canvas.height = Math.round(box.height * dense);
  c.scale(dense, dense);
  const all = lines.flatMap(line => line.points), xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  if (!all.length) return;
  c.font = `13px ${css('--face')}`;
  let low = Math.min(...ys), high = Math.max(...ys);
  const pad = (high - low || Math.abs(low) || 1) * .1; low -= pad; high += pad;
  const rough = (high - low) / 4, power = 10 ** Math.floor(Math.log10(rough)), gap = power * [1, 2, 2.5, 5, 10].find(f => f * power >= rough);
  const texts = []; for (let v = Math.ceil(low / gap) * gap; v <= high; v += gap) texts.push(v);
  const side = Math.max(...texts.map(v => c.measureText(plain.format(v)).width)) + 14;
  const left = 6, right = box.width - side, top = 10, bottom = box.height - 30, first = Math.min(...xs), span = Math.max(...xs) - first || 1;
  const X = x => left + (x - first) / span * (right - left - 8), Y = y => bottom - (y - low) / (high - low) * (bottom - top);
  c.textBaseline = 'middle'; c.lineWidth = 1;
  for (const v of texts) {
    c.globalAlpha = .18; c.strokeStyle = css('--muted'); c.beginPath(); c.moveTo(0, Math.round(Y(v)) + .5); c.lineTo(right, Math.round(Y(v)) + .5); c.stroke();
    c.globalAlpha = 1; c.fillStyle = css('--muted'); c.fillText(plain.format(Math.abs(v) < gap / 1e6 ? 0 : v), right + 12, Y(v));
  }
  for (const [x, text] of labels) {
    const half = c.measureText(text).width / 2;
    c.textAlign = 'center'; c.fillText(text, Math.min(right - half, Math.max(half, X(x))), box.height - 10); c.textAlign = 'left';
  }
  c.lineCap = c.lineJoin = 'round';
  for (const line of lines) {
    if (!line.points.length) continue;
    const spots = line.points.map(([x, y]) => [X(x), Y(y)]);
    c.strokeStyle = css(line.color); c.lineWidth = line.width; c.globalAlpha = line.alpha ?? 1; c.setLineDash(line.dash ?? []);
    c.beginPath(); (line.dash ? spots : trace(spots)).forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); c.setLineDash([]);
    if (line.end) { c.fillStyle = css('--dot'); c.beginPath(); c.arc(...spots.at(-1), 6, 0, 7); c.fill(); }
    c.globalAlpha = 1;
  }
}

const kinds = {
  average() {
    const values = form.elements.values.value.split(/[\n;\t]+/).flatMap(line => /,\s|,.*,/.test(line) ? line.split(',') : [line]).map(parse).filter(v => v !== null);
    const window = Math.max(1, Math.round(parse(form.elements.window.value) ?? 7)), kind = form.elements.kind.value;
    if (values.length < 2) { answer.textContent = 'Enter at least two values.'; detail.textContent = ''; return draw([], []); }
    const averages = [];
    if (kind === 'exponential') {
      const weight = 2 / (window + 1);
      values.forEach((v, i) => averages.push([i, i ? weight * v + (1 - weight) * averages[i - 1][1] : v]));
    } else for (let i = window - 1; i < values.length; i++) averages.push([i, values.slice(i - window + 1, i + 1).reduce((a, b) => a + b, 0) / window]);
    if (!averages.length) answer.textContent = `A window of ${window} needs at least ${window} values.`;
    else {
      const last = averages.at(-1)[1], before = averages.length > window ? averages.at(-1 - window)[1] : averages[0][1], change = last - before;
      answer.textContent = `The latest average is ${plain.format(last)}`;
      detail.textContent = averages.length < 2 ? `${values.length} values, one average.` : `${values.length} values. Over the last ${Math.min(window, averages.length - 1)} steps the average ${Math.abs(change) < 1e-9 ? 'did not change' : `${change > 0 ? 'rose' : 'fell'} by ${plain.format(Math.abs(change))}`}.`;
    }
    form.elements.result.value = averages.map(([, v]) => Math.round(v * 1e4) / 1e4).join('\n');
    draw([{ points: values.map((v, i) => [i, v]), color: '--line', width: 2, alpha: .38 }, { points: averages, color: '--average', width: 4, end: true }],
      [[0, '1'], [values.length - 1, String(values.length)]]);
  },
  pace() {
    const [start, goal, now] = ['start', 'goal', 'now'].map(name => parse(form.elements[name].value));
    const [from, to, today] = ['from', 'to', 'today'].map(name => Date.parse(form.elements[name].value + 'T00:00Z'));
    const say = text => { answer.textContent = text; detail.textContent = ''; draw([], []); };
    if ([start, goal, now, from, to, today].some(v => v === null || Number.isNaN(v))) return say('Fill in every field.');
    if (to <= from) return say('The goal date has to be after the start.');
    if (today < from) return say('Today has to be after the start.');
    if (start === goal) return say('The goal has to differ from the start.');
    const line = start + (goal - start) * Math.min(1, (today - from) / (to - from)), up = goal > start ? 1 : -1, ahead = (now - line) * up;
    const left = (to - today) / DAY, done = (goal - now) * up <= 0, points = [[from, start], [today, now]];
    if (done) { answer.textContent = 'You are there.'; detail.textContent = `The goal was ${plain.format(goal)} and you have ${plain.format(now)}.`; }
    else {
      if (left > 0) answer.textContent = `${plain.format(Math.abs(goal - now) / left)} a day, or ${plain.format(Math.abs(goal - now) / left * 7)} a week, from here`;
      else answer.textContent = `The date has passed with ${plain.format(Math.abs(goal - now))} to go.`;
      const place = Math.abs(ahead) < 1e-9 ? 'You are exactly on the line.' : `You are ${plain.format(Math.abs(ahead))} ${ahead > 0 ? 'ahead of' : 'behind'} the line.`;
      const speed = today > from ? (now - start) / ((today - from) / DAY) : 0;
      if (speed * up > 0) {
        const arrive = today + (goal - now) / speed * DAY;
        detail.textContent = `${place} At the pace so far you arrive ${arrive - today > 3650 * DAY ? 'in more than ten years' : `on ${day.format(arrive)}`}.`;
        points.reached = arrive;
      } else detail.textContent = `${place} So far the value has not moved toward the goal.`;
    }
    const lines = [{ points: [[from, start], [to, goal]], color: '--average', width: 2, dash: [6, 6] }, { points, color: '--line', width: 4, end: true }];
    if (points.reached && points.reached < to + (to - from)) lines.splice(1, 0, { points: [[today, now], [points.reached, goal]], color: '--line', width: 2, dash: [2, 7], alpha: .6 });
    draw(lines, [[from, short.format(from)], [Math.max(to, points.reached && points.reached < to + (to - from) ? points.reached : to), short.format(Math.max(to, points.reached && points.reached < to + (to - from) ? points.reached : to))]]);
  }
};
if (form.dataset.calc === 'pace') {
  // The example always spans today.
  const now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()), iso = at => new Date(at).toISOString().slice(0, 10);
  form.elements.from.value = iso(today - 40 * DAY); form.elements.today.value = iso(today); form.elements.to.value = iso(today + 50 * DAY);
}
const run = () => kinds[form.dataset.calc]();
form.addEventListener('input', run);
form.addEventListener('submit', e => e.preventDefault());
form.querySelector('[data-copy-result]')?.addEventListener('click', async e => {
  await navigator.clipboard.writeText(form.elements.result.value);
  e.target.textContent = 'Copied';
  setTimeout(() => { e.target.textContent = 'Copy the averages'; }, 1600);
});
new ResizeObserver(run).observe(canvas);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', run);
document.fonts?.ready.then(run);
