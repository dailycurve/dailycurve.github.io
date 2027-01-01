// The chart below every calculator.
import { trace } from '/curve.js?97f1594d';

const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Lines of [x, y] points in the units of the values. A canvas that is not on the page needs a size. */
export function draw(canvas, lines, labels, plain, size) {
  const box = size ?? canvas.getBoundingClientRect(), dense = size?.dense ?? Math.min(3, devicePixelRatio || 1), c = canvas.getContext('2d');
  canvas.width = Math.round(box.width * dense); canvas.height = Math.round(box.height * dense);
  c.scale(dense, dense); c.direction = 'ltr'; c.textAlign = 'left';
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
