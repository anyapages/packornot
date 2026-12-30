import { button, node } from "./dom.js";
import { agree, bankLabel, ingredients, privatePhoto, suggestion } from "./photo-label.js";
import { ITEMS } from "./trip.js";

const at = name => new URL("../look/read/" + name, import.meta.url).href;
const names = { bank: "Power bank", bottle: "Bottle or tube", medicine: "Medicine box" };

/** How many degrees to turn a picture so that its lines of print lie level, up to 20 either way. */
function tiltOf(canvas) {
  const [w, h] = [360, Math.round((360 * canvas.height) / canvas.width)];
  const pen = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d", { willReadFrequently: true });
  pen.drawImage(canvas, 0, 0, w, h);
  const { data } = pen.getImageData(0, 0, w, h);
  pen.canvas.width = 0;
  const steps = [];
  for (let y = 1; y < h; y += 1) for (let x = 0; x < w; x += 1) { const step = Math.abs(data[(y * w + x) * 4 + 1] - data[((y - 1) * w + x) * 4 + 1]); if (step > 24) steps.push([x - w / 2, y - h / 2, step]); }
  data.fill(0);
  let [best, most, level] = [0, 0, 0];
  for (let turn = -20; turn <= 20; turn += 1) {
    const [sin, cos] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
    const rows = new Float32Array(w + h);
    for (const [x, y, step] of steps) rows[Math.round(x * sin + y * cos + (w + h) / 2)] += step;
    const sum = rows.reduce((total, row) => total + row * row, 0);
    if (!turn) level = sum;
    if (sum > most) [best, most] = [turn, sum];
  }
  return most > level * 1.15 ? best : 0;
}

// Stretch the tonal range once. In low light, colour can retain edges lost in grey.
function prepare(canvas) {
  const { width, height } = canvas;
  const pen = canvas.getContext("2d");
  const frame = pen.getImageData(0, 0, width, height);
  const { data } = frame;
  let light = 0, edges = 0, variation = 0;
  const count = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) {
    light += (data[i] + 2 * data[i+1] + data[i+2]) / 4;
    if (i >= width * 4) {
      const delta = Math.abs(data[i] - data[i-width*4]);
      variation += delta;
      if (delta > 25) edges++;
    }
  }
  const dark = light / (width * height) < 52;
  const blurred = variation > width * height * 0.1 && edges < width * height * 0.0006;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = dark ? Math.min(data[i], data[i+1], data[i+2]) : (data[i]+2*data[i+1]+data[i+2])/4;
    count[data[i]]++;
  }
  function percentile(start, step) {
    let n = width * height * 0.005;
    while ((n -= count[start]) > 0) start += step;
    return start;
  }
  const low = percentile(0,1), range = Math.max(1, percentile(255,-1)-low);
  for (let i = 0; i < data.length; i += 4)
    data[i] = data[i+1] = data[i+2] = 255 * Math.pow(Math.max(0, data[i]-low)/range, 0.85);
  pen.putImageData(frame,0,0);
  data.fill(0);
  return dark ? "Too dark." : blurred ? "Too blurred." : "No number found.";
}

// Bound the print by local edges, keeping a margin and all lines for context.
function cropText(canvas) {
  const { width: w, height: h } = canvas;
  const pen = canvas.getContext("2d");
  const frame = pen.getImageData(0,0,w,h), pixels = frame.data;
  let left = w, top = h, right = 0, bottom = 0;
  for (let y = 1; y < h-1; y++) for (let x = 1; x < w-1; x++) {
    const i = (y*w+x)*4;
    const c = pixels[i], neighbours = pixels[i-4]+pixels[i+4]+pixels[i-w*4]+pixels[i+w*4];
    if (Math.abs(4*c-neighbours) > 18) {
      left = Math.min(left,x); right = Math.max(right,x);
      top = Math.min(top,y); bottom = Math.max(bottom,y);
    }
    pixels[i+1] = pixels[i+2] = c + (4*c-neighbours)*0.45;
  }
  for (let i = 0; i < pixels.length; i+=4) pixels[i] = pixels[i+1];
  if (right < left) { left = top = 0; right = w; bottom = h; }
  canvas.width = right-left+41;
  canvas.height = bottom-top+41;
  pen.fillStyle = "white";
  pen.fillRect(0,0,canvas.width,canvas.height);
  pen.putImageData(frame,20-left,20-top);
  pixels.fill(0);
}

function view(canvas, turn, sharpen) {
  const radians = turn * Math.PI / 180;
  const sin = Math.abs(Math.sin(radians)), cos = Math.abs(Math.cos(radians));
  const { width: w, height: h } = canvas;
  const copy = node("canvas");
  copy.width = Math.round(w*cos+h*sin);
  copy.height = Math.round(h*cos+w*sin);
  const pen = copy.getContext("2d", { willReadFrequently: true });
  pen.fillStyle = "white";
  pen.fillRect(0,0,copy.width,copy.height);
  pen.translate(copy.width/2,copy.height/2);
  pen.rotate(radians);
  pen.drawImage(canvas,-w/2,-h/2);
  if (sharpen) cropText(copy);
  return copy;
}

export function privacy() {
  const phone = navigator.userAgentData?.mobile || /iPhone|Android.*Mobile/i.test(navigator.userAgent) ||
    matchMedia("(pointer: coarse) and (max-width: 600px)").matches;
  return "Your photo never leaves " + (phone ? "your phone." : "this device.");
}

function icon(kind) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.ariaHidden = "true";
  for (const d of { pencil: ["M4 20l4.5-1L20 7.5 16.5 4 5 15.5Z", "M14 6.5l3.5 3.5"], camera: ["M3 8.5A1.5 1.5 0 0 1 4.500 7h3l1.300-2h6.400l1.300 2h3A1.500 1.500 0 0 1 21 8.500v9a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500Z", "M12 9.300a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7Z"], copy: ["M9 9h10.500v11.500H9Z", "M15 9V3.500H4.500V15H9"], voice: ["M12 3.500a2.800 2.800 0 0 0-2.800 2.800v5a2.800 2.800 0 0 0 5.600 0v-5A2.800 2.800 0 0 0 12 3.500Z", "M5.500 11.300a6.500 6.500 0 0 0 13 0M12 17.800v2.900"] }[kind]) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

/** A small button inside the search field. */
export function fieldButton(kind, label, onPress) {
  const press = button("", "tool", onPress);
  press.ariaLabel = label;
  press.title = label;
  press.append(icon(kind));
  if (kind !== "copy" && kind !== "pencil") press.append(node("span", label));
  return press;
}

const ingredientName = name => name === "nicotine-patch" ? "nicotine (gum or patch)" : name;

function row(...children) {
  const box = node("div", undefined, "buttons");
  box.append(...children);
  return box;
}

const offline = "You’re offline. Type it or reconnect and try again.";
export class Photo {
  constructor(check) {
    this.check = check;
    document.querySelector(".field").append(fieldButton("camera", "Show it", () => this.ask()));
    const prior = check.onScreen;
    check.onScreen = (screen, title) => {
      if (screen !== "photo" || title !== "Looking") this.drop();
      prior?.call(check, screen, title);
    };
    addEventListener("pagehide", () => this.drop());
  }

  drop() {
    const job = this.job;
    if (!job) return;
    this.job = null;
    clearTimeout(job.timer);
    job.reader?.terminate();
    job.bytes?.fill(0);
    for (const canvas of [job.canvas, job.copy]) if (canvas) canvas.width = canvas.height = 0;
  }

  show(...parts) {
    this.check.show(parts, { screen: "photo" });
    window.scrollTo(0, 0);
  }

  chooser(text, camera = false) {
    // Closing the file window is a choice, not a fault. Only a camera may be blocked.
    const label = node("label", text, camera ? "quiet" : "primary");
    const input = Object.assign(node("input", undefined, "unseen"), { type: "file", accept: "image/*" });
    if (camera) input.setAttribute("capture", "environment");
    input.addEventListener("change", () => {
      const [file] = input.files;
      input.value = "";
      if (!input.isConnected) return;
      if (file) this.look(file);
      else this.fail("No photo taken. Choose a saved one.");
    });
    if (camera) input.addEventListener("cancel", () => {
      if (input.isConnected) this.fail("Camera closed or blocked. Choose a saved photo.");
    });
    label.append(input);
    return label;
  }

  type() {
    return button("Type it", "plain", () => {
      this.check.showQuestion(false);
      const field = document.querySelector("#where");
      field.focus();
      field.select();
    });
  }

  async ask() {
    if (this.check.active) return this.check.pointBack();
    this.check.world.close();
    this.check.tag();
    if (!navigator.onLine) return this.fail(offline);
    const choices = row(this.chooser("Choose photo"), this.type());
    const hint = node("p", "No camera? Choose a saved photo or type it.", "note");
    hint.setAttribute("role", "status");
    this.show(node("h2", "Show it"), node("p", "Fill the frame with one label. Leave faces, cards and passports out."), choices, hint,
      node("p", privacy() + " The label reader needs about 6 MB the first time.", "note"));
    // On a computer the file window is the only way in, so open it with the same tap.
    if (matchMedia("(min-width: 961px) and (pointer: fine)").matches) choices.querySelector("input").click();
    let permission, devices;
    try { permission = await navigator.permissions?.query({ name: "camera" }); }
    catch { /* Some browsers cannot query camera permission. */ }
    if (!choices.isConnected) return;
    const blocked = "Camera blocked. Choose a saved photo or type it.";
    if (permission?.state === "denied") {
      hint.textContent = blocked;
      return;
    }
    try { devices = await navigator.mediaDevices?.enumerateDevices?.(); }
    catch (error) {
      if (error?.name === "NotAllowedError" || error?.name === "SecurityError") {
        if (choices.isConnected) hint.textContent = blocked;
        return;
      }
      // The phone's native chooser can still work when enumeration is unsupported.
    }
    if (!choices.isConnected) return;
    if (devices && !devices.some(device => device.kind === "videoinput")) {
      hint.textContent = "No camera available. Choose a saved photo or type it.";
      return;
    }
    const camera = this.chooser("Take a photo", true);
    if (matchMedia("(max-width: 600px), (max-width: 960px) and (pointer: coarse)").matches) {
      choices.firstElementChild.className = "quiet";
      camera.className = "primary";
      choices.prepend(camera);
    } else choices.firstElementChild.after(camera);
    hint.textContent = "For medicine, show the active ingredient.";
  }

  async look(file) {
    this.drop();
    if (!navigator.onLine) return this.fail(offline);
    const progress = node("p", "Loading the label reader…");
    progress.setAttribute("role", "status");
    this.show(node("h2", "Looking"), progress, row(this.type()));
    const job = this.job = {};
    job.timer = setTimeout(() => this.fail("Taking too long. Try a closer photo."), 30000);
    try {
      const picture = await createImageBitmap(file);
      file = null;
      try {
        if (this.job !== job) return;
        const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
        const canvas = job.canvas = node("canvas");
        canvas.width = Math.round(picture.width * scale);
        canvas.height = Math.round(picture.height * scale);
        if (Math.min(canvas.width, canvas.height) < 45) return this.fail("Move closer to the label.");
        canvas.getContext("2d", { willReadFrequently: true }).drawImage(picture, 0, 0, canvas.width, canvas.height);
      } finally { picture.close(); }
      if (globalThis.FaceDetector && (await new FaceDetector().detect(job.canvas)).length) {
        if (this.job === job) this.fail(privatePhoto);
        return;
      }
      if (this.job !== job) return;
      const reason = prepare(job.canvas);
      const { default: { createWorker } } = await import("../look/read/tesseract.esm.min.js");
      if (this.job !== job) return;
      const reader = await createWorker("eng", 1, {
        workerPath: at("worker.min.js"), corePath: at("tesseract-core-simd-lstm.js"),
        langPath: at("").slice(0, -1), workerBlobURL: false, cacheMethod: "none",
        errorHandler: () => { if (this.job === job) this.fail("Couldn’t load the reader. Try typing."); },
      });
      if (this.job !== job) return reader.terminate();
      job.reader = reader;
      await reader.setParameters({ tessedit_pageseg_mode: "11" });
      if (this.job !== job) return;
      const tilt = tiltOf(job.canvas);
      const turns = job.canvas.height > job.canvas.width ? [270,90,0,180] : [0,180,90,270];
      const angles = [...new Set([...turns.map(t => t + tilt), ...turns, -5, 5])];
      let first, attempt = 0;
      for (const turn of angles) for (const sharpen of [false,true]) {
        progress.textContent = "Reading the label… " + (++attempt) + " of " + angles.length * 2;
        job.copy = view(job.canvas, turn, sharpen);
        // Encoding can finish after a timeout or a tap on Type it. Check ownership
        // before passing the same PNG bytes to the worker.
        const png = await new Promise(resolve => job.copy.toBlob(resolve));
        if (this.job !== job) return;
        const bytes = new Uint8Array(await png.arrayBuffer());
        if (this.job !== job) { bytes.fill(0); return; }
        job.bytes = bytes;
        const { data: { text } } = await reader.recognize(bytes);
        bytes.fill(0);
        if (this.job !== job) return;
        job.copy.width = job.copy.height = 0;
        const label = suggestion(text);
        if (!label) continue;
        if (label.error) return this.fail(label.error);
        if (!first) first = label;
        else if (!agree(first,label)) return this.fail("The readings disagree. Which is right?");
        else return this.confirm(label);
      }
      this.fail("I can't read the label. More light, or closer?", first ? "" : reason);
    } catch {
      if (this.job === job) this.fail(navigator.onLine ? "Couldn’t read this photo. Try a clearer label." : offline);
    }
  }

  fail(why, reason = "") {
    this.drop();
    const heading = node("h2", why);
    const explanation = Object.assign(node("p", reason), { id: "photo-reason" });
    if (reason) heading.setAttribute("aria-describedby", explanation.id);
    this.show(heading, ...(reason ? [explanation] : []), ...(why === privatePhoto ? [node("p", "Show only the label, without faces, passports or cards.")] : []), row(this.chooser("New photo"), this.type()),
      node("h3", "Or pick a kind"), row(...Object.entries(names).map(([kind, name]) =>
        button(name, "quiet", () => this.edit({ kind }))), button("Other item", "plain", () => this.check.showBag())));
  }

  confirm(label) {
    this.drop();
    const { kind, value, basis } = label;
    const bank = kind === "bank", bottle = kind === "bottle";
    const detail = bank ? value + " Wh" : bottle ? value + " ml" : ingredientName(value);
    const question = node("h2", bank || bottle ? "This looks like a " : "Is the active ingredient ");
    const group = node("span", undefined, "photo-value");
    const pencil = fieldButton("pencil", "Change the number", () => this.edit(label));
    group.append(Object.assign(node("span", detail), { id: "photo-detail" }), pencil);
    question.append(group, bank ? " power bank. Correct?" : bottle ? " bottle or tube. Correct?" : "?");
    const yes = button("Yes", "primary", () => {
      if (!yes.isConnected || yes.disabled) return;
      yes.disabled = true;
      this.check.showBag({ photo: true, ...(bank ? { items: ["power-bank"], confirmedWh: value }
        : bottle ? { sentence: detail, show: "liquids" } : { items: [value] }) });
      window.scrollTo(0, 0);
    });
    yes.dataset.testid = "confirm-label";
    yes.setAttribute("aria-describedby", "photo-detail");
    this.show(question, ...(bank && basis !== detail ? [node("p", basis, "note")] : []),
      row(yes, button("No", "quiet", () => this.fail("Try another label or choose the kind."))),
      node("p", privacy(), "note"));
  }

  edit({ kind, value, mah, volts, wh }) {
    const form = node("form", undefined, "photo-edit");
    const field = (title, initial, input = Object.assign(node("input"), {
      type: "number", min: "0.001", step: "any", inputMode: "decimal", value: initial ?? "",
    })) => {
      const label = node("label", title);
      label.append(input);
      form.append(label);
      return input;
    };
    let read;
    if (kind === "bank") {
      form.append(node("p", "Enter Wh or both mAh and cell voltage. Leave USB input and output out."));
      const w = field("Wh", wh), m = field("mAh", mah), v = field("Cell voltage (V)", volts);
      read = () => bankLabel(m.valueAsNumber || null, v.valueAsNumber || null, w.valueAsNumber || null);
    } else if (kind === "bottle") {
      const ml = field("Size (ml)", value);
      ml.required = true;
      read = () => ({ kind, value: ml.valueAsNumber });
    } else {
      const select = field("Active ingredient", value, node("select"));
      select.add(new Option("Choose a name", ""));
      for (const name of ingredients) if (ITEMS.some(item => item.id === name)) select.add(new Option(ingredientName(name), name));
      select.value = value || "";
      select.required = true;
      read = () => ({ kind, value: select.value });
    }
    const error = node("p");
    error.setAttribute("role", "alert");
    form.append(error, row(node("button", "Review", "primary"), button("Back", "quiet", () => this.fail("Pick a kind or try again."))), this.type());
    form.onsubmit = event => {
      event.preventDefault();
      const label = read();
      if (label.error) error.textContent = label.error;
      else this.confirm(label);
    };
    this.show(node("h2", names[kind]), form);
  }
}
