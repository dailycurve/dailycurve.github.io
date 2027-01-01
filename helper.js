// Works beside the page, so the page stays smooth: finds places for the widgets, unpacks their pictures and brings them to size.
import { room } from '/mosaic.js?d0211510';

const unpacked = new Map();
/** A picture that was needed a moment ago is often needed again, so the last ones stay unpacked. */
async function whole(name) {
  const image = unpacked.get(name) ?? await createImageBitmap(await (await fetch(name)).blob());
  unpacked.delete(name); unpacked.set(name, image);
  if (unpacked.size > 64) { const [first] = unpacked.keys(); unpacked.get(first).close(); unpacked.delete(first); }
  return image;
}
/** The picture in exactly the size in which it covers a place of w by h. Up to a tenth is stretched, which nobody sees, and not cut off. */
export async function picture({ name, w, h }) {
  const image = await whole(name), s = Math.max(w / image.width, h / image.height), fit = (size, room) => Math.max(1, Math.round(size < room * 1.1 ? room : size));
  return createImageBitmap(image, { resizeWidth: fit(image.width * s, w), resizeHeight: fit(image.height * s, h), resizeQuality: 'high' });
}
export { room };

if (typeof document === 'undefined') onmessage = async ({ data: { id, kind, what } }) => {
  try { const done = kind === 'room' ? room(what) : await picture(what); postMessage({ id, done }, kind === 'room' ? [] : [done]); } catch { postMessage({ id, done: null }); }
};
