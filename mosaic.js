// How the collage is cut. A board is cut into boxes, and the boxes again, until every widget has its place, so there is never a hole.
// Five boxes may also lock around each other like the blades of a pinwheel. That way no straight line runs through the board and it
// does not look like columns. Many ways are tried and the best one wins: each place has to fit one of the shapes the app has drawn.
export const RATIOS = [1, 1.22, 1.5, 1.84, 2.25, 2.75], TALL = [.8, .63, .5];
const WIDE = RATIOS.map(Math.log), LOGS = [...RATIOS, ...TALL].map(Math.log);

/** How far a place is from the nearest drawn shape. Nobody gets a tall place by itself, only a visitor makes one. */
function strange(w, h, mine = false) {
  const r = Math.log(w / h);
  let off = Infinity;
  for (const l of mine ? LOGS : WIDE) off = Math.min(off, Math.abs(r - l));
  return off + (r < 0 && !mine ? -r * 3 : 0) + (r > WIDE.at(-1) ? r - WIDE.at(-1) : 0);
}

/** Four blades and the middle, turning one way or the other. */
const wheel = ([x, y, r, b], W, H, left) => left
  ? [[0, 0, r, y], [r, 0, W - r, b], [x, b, W - x, H - b], [0, y, x, H - y], [x, y, r - x, b - y]]
  : [[x, 0, W - x, y], [r, y, W - r, H - y], [0, b, r, H - b], [0, 0, x, b], [x, y, r - x, b - y]];

/** One random way to cut a box for these items. Neighbours stay neighbours, sizes follow the weights. */
function cut(items, w, h, random) {
  const n = items.length;
  if (n === 1) return { item: items[0] };
  if (n > 8 || n > 4 && random() < .75) {
    const edges = [.2 + random() * .22, .2 + random() * .22, .58 + random() * .22, .58 + random() * .22], left = random() < .5;
    const boxes = wheel(edges.map((v, i) => v * (i % 2 ? h : w)), w, h, left);
    return { edges, left, kids: share(items, boxes, random).map((list, i) => cut(list, boxes[i][2], boxes[i][3], random)) };
  }
  // Places are wide, so a box is cut across more often than along.
  const across = w / h < 1.25 + random() * 1.5, sorted = [...items].sort((a, b) => across ? a.y - b.y : a.x - b.x);
  const k = n === 2 ? 1 : n === 3 ? 1 + Math.floor(random() * 2) : Math.max(1, Math.min(n - 1, Math.round(n * (.25 + random() * .5))));
  const one = sorted.slice(0, k), two = sorted.slice(k), sum = list => list.reduce((s, i) => s + i.weight, 0), at = sum(one) / (sum(one) + sum(two));
  return { across, edges: [at], kids: [cut(one, across ? w : w * at, across ? h * at : h, random), cut(two, across ? w : w * (1 - at), across ? h * (1 - at) : h, random)] };
}

/** Writes down the place of every item and how long the lines between them are. */
function lay(node, x, y, w, h, out) {
  if (node.item) { out.push({ item: node.item, x, y, w, h }); return; }
  const e = node.edges;
  if (e.length === 4) {
    wheel([e[0] * w, e[1] * h, e[2] * w, e[3] * h], w, h, node.left).forEach((b, i) => lay(node.kids[i], x + b[0], y + b[1], b[2], b[3], out));
    out.lines.push(...(node.left ? [e[2] * w, e[3] * h, (1 - e[0]) * w, (1 - e[1]) * h] : [(1 - e[0]) * w, (1 - e[1]) * h, e[2] * w, e[3] * h]));
  } else if (node.across) { lay(node.kids[0], x, y, w, h * e[0], out); lay(node.kids[1], x, y + h * e[0], w, h * (1 - e[0]), out); out.lines.push(w); }
  else { lay(node.kids[0], x, y, w * e[0], h, out); lay(node.kids[1], x + w * e[0], y, w * (1 - e[0]), h, out); out.lines.push(h); }
}

function cost(places, least, gap, typical, strict) {
  let sum = 0;
  for (const { item, x, y, w, h } of places) {
    const iw = w - gap, ih = h - gap;
    if (iw < 8 || ih < 8) return Infinity;
    const off = strange(iw, ih) / .05; sum += off * off * strict * strict;
    if (ih < least) sum += 60 + (least - ih) * 2;
    // No place may be lost or swallow the board.
    const size = Math.log(iw * ih / (typical * item.weight)); sum += size * size * 1.2;
    sum += Math.hypot(x + w / 2 - item.x, y + h / 2 - item.y) * item.calm;
  }
  // A line along more than two widgets makes columns or rows of them.
  const side = Math.sqrt(typical) * 2.3;
  for (const line of places.lines) if (line > side) sum += (((line - side) / side) ** 2 * 60 + 2) * strict;
  return sum;
}

/** Moves the cuts a little, one after another, as long as the shapes get better. */
function polish(trees, held, rate, rounds) {
  const cuts = held ? held.map((v, i) => v > .001 && v < .999 ? [held, i] : null).filter(Boolean) : [];
  const walk = node => { if (!node.item) { node.edges.forEach((_, i) => cuts.push([node.edges, i])); node.kids.forEach(walk); } };
  trees.forEach(walk);
  let now = rate(), step = .06;
  for (let i = 0; i < rounds; i++) {
    let moved = false;
    for (const [list, i] of cuts) for (const by of [step, -step]) {
      const was = list[i], next = was + by;
      if (next < .04 || next > .96) continue;
      list[i] = next;
      const then = rate();
      if (then < now - 1e-6) { now = then; moved = true; } else list[i] = was;
    }
    if (!moved) step /= 2;
    if (step < .002) break;
  }
  return now;
}

/** The boxes that are left around a held widget: two full strips and two between them, or a pinwheel. */
function around(held, W, H, way) {
  const [x, y, r, b] = held, w = r - x, h = b - y;
  if (way > 1) return wheel(held, W, H, way === 2).slice(0, 4);
  return way ? [[0, 0, x, H], [r, 0, W - r, H], [x, 0, w, y], [x, b, w, H - b]] : [[0, 0, W, y], [0, b, W, H - b], [0, y, x, h], [r, y, W - r, h]];
}

/** Gives every box its share of the items, the nearest ones first. The smallest box chooses first. */
function share(items, boxes, random) {
  const area = boxes.reduce((s, [, , w, h]) => s + w * h, 0), total = items.reduce((s, i) => s + i.weight, 0), out = [];
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[a][2] * boxes[a][3] - boxes[b][2] * boxes[b][3]);
  let left = [...items];
  order.forEach((at, n) => {
    if (n === order.length - 1) { out[at] = left; return; }
    const [x, y, w, h] = boxes[at], far = new Map(left.map(i => [i, Math.hypot(i.x - x - w / 2, i.y - y - h / 2)]));
    left.sort((a, b) => far.get(a) - far.get(b));
    const want = total * w * h / area * (.75 + random() * .5), mine = [], most = left.length - (order.length - 1 - n);
    for (let sum = 0; mine.length < most && (!mine.length || sum + left[0].weight / 2 < want);) { sum += left[0].weight; mine.push(left.shift()); }
    out[at] = mine;
  });
  return out;
}

/** Keeps a held widget where no strip beside it is too thin to hold another one. */
export function settle(hold, W, H, least) {
  const fit = (at, size, all, free) => {
    at = Math.max(0, Math.min(all - size, at));
    const after = all - size - at;
    if (at < free / 2) at = 0; else if (at < free) at = Math.min(free, all - size);
    if (all - size - at > 0 && after < free) at = after < free / 2 ? all - size : Math.max(0, all - size - free);
    return at > 0 && at < free ? 0 : at;
  };
  // Beside it widgets stand on top of each other, and each is at least as wide as high, so they need more room there than above it.
  const beside = least * 1.75, { w, h } = { w: W - hold.w < beside ? W : hold.w, h: H - hold.h < least ? H : hold.h };
  return { x: fit(hold.x, w, W, beside), y: fit(hold.y, h, H, least * 1.05), w, h };
}

/**
 * Places for all items on a board of W by H. Items have x, y (their middle now), weight and calm (what moving costs).
 * hold is the place of a widget in somebody's hand. It stays almost as it is, and the others fill what is left.
 */
export function arrange(items, W, H, { hold = null, gap = 10, least = 90, tries = 120, keep = 3, rounds = 12, strict = 1, random = Math.random } = {}) {
  const typical = (W * H - (hold ? hold.w * hold.h : 0)) / items.reduce((s, i) => s + i.weight, 0), found = [];
  // Who pulls a widget tall gets it tall. Nobody gets one by surprise.
  const tall = !!hold && hold.w - gap < (hold.h - gap) * .92;
  for (let t = 0; t < tries; t++) {
    // The edges of the held widget are cuts like the others, they only move less willingly.
    const held = hold && [hold.x / W, hold.y / H, (hold.x + hold.w) / W, (hold.y + hold.h) / H], now = () => held.map((v, i) => v * (i % 2 ? H : W));
    const all = () => hold ? around(now(), W, H, t % 6 < 2 ? t % 6 : 2 + t % 2) : [[0, 0, W, H]], first = all();
    const open = first.map(([, , w, h], i) => w > 1 && h > 1 ? i : -1).filter(i => i >= 0);
    if (!open.length || open.length > items.length) continue;
    const boxes = open.map(i => first[i]), trees = share(items, boxes, random).map((list, i) => cut(list, boxes[i][2], boxes[i][3], random));
    const places = () => {
      const boxes = all(), out = []; out.lines = [];
      trees.forEach((tree, i) => { const [x, y, w, h] = boxes[open[i]]; lay(tree, x, y, w, h, out); if (hold && open.length > 1) out.lines.push(w / h > W / H ? w : h); });
      return out;
    };
    const rate = () => {
      let sum = cost(places(), least, gap, typical, strict);
      if (hold) {
        const [x, y, r, b] = now(), off = strange(r - x - gap, b - y - gap, tall) / .05;
        if (r - x < 40 || b - y < 40) return Infinity;
        if (b - y - gap < least) sum += 60 + (least - b + y + gap) * 2;
        sum += off * off + ((x - hold.x) ** 2 + (r - hold.x - hold.w) ** 2 + (y - hold.y) ** 2 + (b - hold.y - hold.h) ** 2) / 200;
      }
      return sum;
    };
    found.push({ trees, held, places, rate, cost: rate(), hold: () => { const [x, y, r, b] = now(); return { x, y, w: r - x, h: b - y }; } });
  }
  found.sort((a, b) => a.cost - b.cost);
  if (!found.length) return null;
  const done = one => {
    const places = one.places(), slot = hold && one.hold();
    // How good the worst place is: 0 is perfect, above 1 a widget would look wrong.
    const bad = ({ w, h }, mine) => Math.max(strange(w - gap, h - gap, mine) / .16, (least - h + gap) / (least * .25));
    const poor = Math.max(...places.map(place => bad(place)), slot ? bad(slot, tall) : 0);
    return { cost: one.cost, poor, places, hold: slot };
  };
  // A quick polish for many, a good one for the few that are worth it.
  const some = found.slice(0, keep * 3);
  for (const one of some) one.cost = polish(one.trees, one.held, one.rate, 3);
  some.sort((a, b) => a.cost - b.cost);
  const best = some.slice(0, keep).map(one => { one.cost = polish(one.trees, one.held, one.rate, rounds); return done(one); });
  return best.sort((a, b) => Math.max(1, a.poor) * 1000 + a.cost - Math.max(1, b.poor) * 1000 - b.cost)[0];
}

/**
 * Everybody finds a new place around the widget in somebody's hand. Sizes are drawn anew each time, which is the fun of it.
 * who are the others: id, x, y, w, h. Returns null when no way is good enough.
 */
export function room({ who, W, H, slot, gap, least }) {
  const typical = W * H / (who.length + 1), some = near => 1 + (Math.random() - .5) * near;
  const ask = (spread, strict, near = 0) => arrange(who.map(({ id, x, y, w, h }) => (
    { id, x: x + w / 2, y: y + h / 2, weight: Math.exp(Math.log(w * h / typical) * .45 + (Math.random() - .5) * spread), calm: .006 })),
  W, H, { hold: near ? settle({ ...slot, w: slot.w * some(near), h: slot.h * some(near) }, W, H, least) : slot, gap, least, strict, tries: 45, keep: 2, rounds: 10 });
  // Sizes far apart are the most fun. Where they leave a widget too narrow or too thin, calmer ones and longer lines are allowed.
  // Few tries, and some more only when they are needed: as good as many at once, in half the time.
  let found = null;
  search: for (const how of [[1.5, .4], [1, .1], [.6, .02, .12], [.4, 0, .25], [.3, 0, .35]]) for (let i = 0; i < 3; i++) {
    if (found?.poor <= 1) break search;
    const one = ask(...how);
    if (one && (!found || one.poor < found.poor)) found = one;
  }
  return !found || found.poor > 1.6 ? null : { hold: found.hold, places: found.places.map(({ item, x, y, w, h }) => ({ id: item.id, x, y, w, h })) };
}

/** Which drawing fits a place: the nearest shape, in small or in large letters. */
export function shape(w, h) {
  const r = Math.log(w / h);
  let best = 0;
  LOGS.forEach((l, i) => { if (Math.abs(l - r) < Math.abs(LOGS[best] - r)) best = i; });
  return (w * h < 33000 ? 's' : 'l') + best;
}
