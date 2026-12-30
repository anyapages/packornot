// Names what a picture shows, on this device. It runs beside the page, so the page stays
// smooth. A small open model (TinyCLIP) turns the picture, and parts of it, into numbers. They
// are compared with the numbers of the words in look/words.json. Nothing is sent anywhere.
import * as ort from "../look/ort/ort.wasm.min.mjs";

const SIZE = 224;
const MEAN = [0.48145466, 0.4578275, 0.40821073];
const SPREAD = [0.26862954, 0.26130258, 0.27577711];
ort.env.wasm.numThreads = 1;
let ready = null;

async function load() {
  const at = (name) => new URL(`../look/${name}`, import.meta.url).href;
  const [session, words] = await Promise.all([
    ort.InferenceSession.create(at("pictures.onnx"), { executionProviders: ["wasm"] }),
    fetch(at("words.json")).then((answer) => answer.json()),
  ]);
  const bytes = Int8Array.from(atob(words.numbers), (letter) => letter.charCodeAt(0));
  return { session, ...words, numbers: Float32Array.from(bytes, (value) => value / words.scale) };
}

/** The whole picture, then squares of it, so several small things in one picture are found too. */
export function parts(w, h) {
  const short = Math.min(w, h);
  const squares = [[0, 0, short], ...(w === h ? [] : [[w - short, h - short, short]])];
  for (const [part, many] of [[0.7, 2], [0.48, 3]]) {
    const size = Math.round(short * part);
    const [across, down] = [many + (w > h ? 1 : 0), many + (h > w ? 1 : 0)];
    for (let i = 0; i < across; i += 1) for (let j = 0; j < down; j += 1) squares.push([Math.round(((w - size) * i) / (across - 1)), Math.round(((h - size) * j) / (down - 1)), size]);
  }
  return squares;
}

const canvas = new OffscreenCanvas(SIZE, SIZE);
const pen = canvas.getContext("2d", { willReadFrequently: true });
function numbersOf(picture, [x, y, size]) {
  pen.drawImage(picture, x, y, size, size, 0, 0, SIZE, SIZE);
  const { data } = pen.getImageData(0, 0, SIZE, SIZE);
  const out = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i += 1) for (let c = 0; c < 3; c += 1) out[c * SIZE * SIZE + i] = (data[i * 4 + c] / 255 - MEAN[c]) / SPREAD[c];
  return out;
}

/** How sure the model is of each thing, for one part of the picture. All parts of one add up to 1. */
async function sure({ session, items, length, numbers }, picture, square) {
  const [name] = session.inputNames;
  const result = await session.run({ [name]: new ort.Tensor("float32", numbersOf(picture, square), [1, 3, SIZE, SIZE]) });
  const seen = result[session.outputNames[0]].data;
  const long = Math.hypot(...seen);
  const likes = items.map((_, i) => { let sum = 0; for (let k = 0; k < length; k += 1) sum += (seen[k] / long) * numbers[i * length + k]; return 100 * sum; });
  const top = Math.max(...likes);
  const grown = likes.map((like) => Math.exp(like - top));
  const total = grown.reduce((sum, one) => sum + one, 0);
  const out = {};
  items.forEach((item, i) => { out[item] = (out[item] || 0) + grown[i] / total; });
  return out;
}

/** A sharp picture has hard edges. This is how much they vary, on a small grey copy. */
function sharpness(picture) {
  const [w, h] = [320, Math.round((320 * picture.height) / picture.width)];
  const small = new OffscreenCanvas(w, h).getContext("2d");
  small.drawImage(picture, 0, 0, w, h);
  const { data } = small.getImageData(0, 0, w, h);
  const grey = Float32Array.from({ length: w * h }, (_, i) => 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2]);
  let [sum, square, count] = [0, 0, 0];
  for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) {
    const i = y * w + x;
    const edge = grey[i - 1] + grey[i + 1] + grey[i - w] + grey[i + w] - 4 * grey[i];
    sum += edge; square += edge * edge; count += 1;
  }
  return square / count - (sum / count) ** 2;
}

/** The two best parts count together, so one odd corner does not name a thing. The whole picture counts for more. */
export function weigh(seen) {
  const items = [...new Set(seen.flatMap(Object.keys))].filter(Boolean);
  const [whole, ...rest] = seen;
  return items.map((item) => {
    const [a = 0, b = 0] = rest.map((part) => part[item] || 0).sort((x, y) => y - x);
    return { item, sure: Math.max(whole[item] || 0, (a + b) / 2) };
  }).sort((x, y) => y.sure - x.sure);
}

if (globalThis.WorkerGlobalScope) addEventListener("message", async ({ data: picture }) => {
  try {
    ready ||= load();
    const model = await ready;
    postMessage({ step: "loaded" });
    const seen = [];
    for (const square of parts(picture.width, picture.height)) seen.push(await sure(model, picture, square));
    postMessage({ step: "seen", things: weigh(seen), sharp: sharpness(picture) });
  } catch (error) {
    ready = null;
    postMessage({ step: "failed", why: String(error?.message || error) });
  }
});
