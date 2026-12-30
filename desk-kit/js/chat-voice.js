const Listener = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
const LANGUAGE = "en-GB";
// Listen in the language of the phone, when the search can read it. Everything is still read aloud in the language it is written in.
const HEARD = navigator.languages?.find((one) => /^(?:en|es|fr|pt|de|id|sw|ru|ar|hi|th|zh)\b/.test(one)) || LANGUAGE;
const HEARS = /^en\b/.test(HEARD) ? LANGUAGE : HEARD;
const TROUBLE = {
  "not-allowed": "This page may not use the microphone. Type instead.",
  "service-not-allowed": "Voice input is unavailable. Type instead.",
  "audio-capture": "No microphone found. Type instead.",
  network: "Voice input needs a connection. Type instead.",
  unsupported: "This browser can’t turn speech into text. Type instead, or use Chrome or Safari.",
  "no-speech": "Nothing heard. Try again or type.",
};

// Only exact, locally bundled sentences may select a clip. No user text in the URL.
let lines;
// Asked once per visit. Leaving the page forgets it.
let agreed = false;
async function clipFor(text) {
  lines ||= fetch(new URL("../voice/available.json", import.meta.url), { mode: "same-origin" })
    .then(response => response.ok ? response.json() : null)
    .catch(() => null);
  const data = await lines;
  const list = data?.lines || data || {};
  const id = Array.isArray(list) ? list.find(line => line.text === text)?.id
    : Object.keys(list).find(key => list[key] === text || list[key]?.text === text);
  return typeof id === "string" && /^[a-z0-9_-]+$/i.test(id) ? new URL("../voice/" + id + ".mp3", import.meta.url) : null;
}

// A device lists its voices in any order. Prefer the ones people download for their sound,
// then the same region as the text, and leave the novelty voices for last.
const PLAIN = /\b(?:albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|fred|good news|grandma|grandpa|jester|junior|kathy|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox)\b/i;
export function bestVoice(voices, lang) {
  const tag = one => one.toLowerCase().replace("_", "-");
  const score = ({ name = "", voiceURI = "", lang: spoken }) => (/premium/i.test(name + voiceURI) ? 8 : /enhanced|natural|siri/i.test(name + voiceURI) ? 6 : 0)
    + (tag(spoken) === tag(lang) ? 2 : 0) - (PLAIN.test(name) ? 10 : 0);
  return voices.filter(one => one.localService && tag(one.lang).split("-")[0] === tag(lang).split("-")[0])
    .reduce((best, one) => !best || score(one) > score(best) ? one : best, undefined);
}

export class Speech {
  listener = null;
  pending = 0;
  playing = null;

  constructor(search, press) {
    Object.assign(this, {search, press});
    press.ariaPressed = "false";
    const stop = () => { this.cancelInput(); this.quiet(); };
    this.stop = stop;
    search.box.addEventListener("input", stop);
    addEventListener("keydown", ({key}) => { if (key === "Escape") stop(); });
    addEventListener("pagehide", stop);
    addEventListener("pack-speech", e => { if (e.detail !== this) stop(); });
  }

  claim() { dispatchEvent(new CustomEvent("pack-speech", {detail:this})); }

  note(text) { this.search.told.textContent = text; }

  cancelInput() {
    this.pending++;
    const listener = this.listener;
    this.listener = null;
    this.press.ariaPressed = "false";
    if (listener) this.note("");
    if (listener) {
      try { listener.abort(); } catch { /* Already stopped. */ }
    }
    if (this.start?.isConnected) this.note("");
  }

  async toggle() {
    if (this.listener) {
      try { this.listener.stop(); } catch { this.cancelInput(); this.note(TROUBLE["no-speech"]); }
      return;
    }
    this.quiet();
    this.claim();
    this.search.close();
    if (!Listener) { this.note(TROUBLE.unsupported); return; }
    const token = ++this.pending;
    let listener, local = false;
    try { listener = new Listener(); } catch { this.note(TROUBLE["service-not-allowed"]); return; }
    try {
      if ("processLocally" in listener && await Listener.available?.({ langs: [HEARS], processLocally: true }) === "available") {
        listener.processLocally = true;
        local = listener.processLocally === true;
      }
    } catch { /* Ask before using the browser's default recognition service. */ }
    if (this.pending !== token) return;
    if (local) { this.listen(listener, true, token); return; }
    if (navigator.onLine === false) { this.note(TROUBLE.network); return; }
    if (agreed) { this.listen(listener, false, token); return; }
    this.note("Tap Start, then speak. Your browser may send the audio to its provider.");
    this.start = control("Start listening", () => {
      agreed = true;
      this.press.focus();
      this.listen(listener, false, token);
    });
    this.start.dataset.testid = "start-listening";
    this.start.className = "primary";
    this.search.told.append(this.start);
    this.start.focus();
  }

  listen(listener, local, token) {
    if (token !== this.pending || this.listener) return;
    Object.assign(listener, { lang: HEARS, interimResults: true, maxAlternatives: 6 });
    this.listener = listener;
    this.press.ariaPressed = "true";
    this.note(local ? "Listening… Your voice stays on this device. Tap again to stop." : "Listening… Speak now. Tap again to stop.");
    let transcripts = [];
    // Some browsers start listening but never return any words.
    const silent = setTimeout(() => {
      if (this.listener !== listener || transcripts[0]) return;
      finish("unsupported");
      try { listener.abort(); } catch { /* Already stopped. */ }
    }, 15000);
    listener.addEventListener("result", ({ results }) => {
      if (this.listener !== listener) return;
      const clean = words => words.replace(/\s+/g, " ").trim();
      transcripts = results.length === 1 ? [...results[0]].map(item => clean(item.transcript))
        : [clean([...results].map(([best]) => best.transcript).join(" "))];
      if (!this.search.review) this.search.box.value = transcripts[0] || "";
    });
    const finish = async error => {
      if (this.listener !== listener) return;
      clearTimeout(silent);
      this.listener = null;
      this.press.ariaPressed = "false";
      // A network error while online means the browser has no speech service.
      if (error === "network" && navigator.onLine) error = "unsupported";
      if (error || !transcripts[0]) {
        this.note(TROUBLE[error || "no-speech"] || "Voice input stopped. Type instead.");
        return;
      }
      const words = await this.search.clearest(transcripts);
      if (token !== this.pending) return;
      // Show editable text and suggestions. Only the traveller may choose one.
      await this.search.take(words);
    };
    listener.addEventListener("error", event => finish(event.error || "aborted"));
    listener.addEventListener("end", () => finish());
    try { listener.start(); } catch { finish("service-not-allowed"); }
  }

  quiet() {
    const job = this.playing;
    if (!job) return;
    this.playing = null;
    job.press.textContent = job.label;
    job.cancelWait?.();
    job.audio?.pause();
    if (job.utterance) globalThis.speechSynthesis?.cancel();
  }

  async play(job) {
    this.claim();
    this.quiet();
    this.cancelInput();
    this.playing = job;
    const { part, press, deviceOnly, status } = job;
    const text = part.textContent.trim();
    press.textContent = "Stop";
    status.textContent = "";
    const end = message => {
      if (this.playing !== job) return;
      // A finished utterance must not trigger a second cancellation in WebKit.
      job.utterance = null;
      this.quiet();
      status.textContent = message || "";
    };
    const failed = () => end("Audio unavailable. Read the text above.");
    const device = () => {
      if (this.playing !== job || job.utterance) return;
      const lang = part.lang || LANGUAGE;
      const synth = globalThis.speechSynthesis;
      const voices = synth?.getVoices() || [];
      // Chrome may fill its voice list only after the first request.
      if (synth && !voices.length && !job.waited && synth.addEventListener) {
        job.waited = true;
        const resume = () => {
          if (!job.cancelWait) return;
          job.cancelWait();
          device();
        };
        const ready = () => { if (synth.getVoices().length) resume(); };
        const timer = setTimeout(resume, 1800);
        job.cancelWait = () => {
          clearTimeout(timer);
          synth.removeEventListener("voiceschanged", ready);
          job.cancelWait = null;
        };
        synth.addEventListener("voiceschanged", ready);
        ready();
        return;
      }
      const voice = bestVoice(voices, lang);
      // Never let a browser choose a remote voice when the local voice is missing.
      if (!voice || !globalThis.SpeechSynthesisUtterance) { failed(); return; }
      try {
        job.utterance = Object.assign(new SpeechSynthesisUtterance(text), { lang, voice, onend: () => end(), onerror: failed });
        synth.speak(job.utterance);
      } catch { failed(); }
    };
    if (deviceOnly) { device(); return; }
    const clip = await clipFor(text);
    if (this.playing !== job) return;
    if (!clip || !globalThis.Audio) { device(); return; }
    try {
      const audio = job.audio = new Audio(clip.href);
      audio.onended = () => end();
      await audio.play();
      if (this.playing === job) status.textContent = "The agent’s voice is AI-made.";
      // Once the clip starts, never switch voices midway.
      audio.onerror = failed;
    } catch { device(); }
  }
}

function control(text, click) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.addEventListener("click", click);
  return b;
}

// Dictation is a draft. Only the runtime's existing Send and consent controls can send it.
export function mountChatVoice() {
  const box = document.querySelector("#ns-input");
  const bar = box?.closest(".ns-inputbar");
  const messages = document.querySelector("#ns-msgs");
  if (!bar || !messages || bar.querySelector(".chat-talk")) return;
  if (!box.hasAttribute("aria-label") && !box.hasAttribute("aria-labelledby")) box.setAttribute("aria-label", "Message your agent");
  const told = document.createElement("div");
  told.className = "chat-note";
  told.setAttribute("role", "status");
  const talk = control("Talk", () => speech.toggle());
  talk.className = "chat-talk";
  talk.title = "Speak your message";
  const read = control("Listen", () => {
    if (speech.playing) return speech.quiet();
    if (reply?.isConnected && !read.hidden) {
      speech.play({part:reply, press:read, label:"Listen", deviceOnly:true, status:told});
    }
  });
  read.hidden = true;
  read.className = "chat-listen";
  let reply;
  const speech = new Speech({
    box, told, review:true,
    close() { told.textContent = ""; },
    clearest: words => words[0],
    take(words) {
      if (busy() || box.disabled) return;
      box.value = [box.value.trimEnd(), words].filter(Boolean).join(" ");
      box.dispatchEvent(new Event("input", { bubbles:true }));
      box.focus();
      told.textContent = "Check your words, then press Send.";
    }
  }, talk);
  const busy = () => bar.dataset.turnActive === "true";
  const stop = () => { speech.stop(); told.textContent = ""; };
  const cancel = () => { stop(); read.hidden = true; reply = null; };
  box.addEventListener("input", () => { told.textContent = ""; });
  bar.querySelector("#ns-newchat").addEventListener("click", cancel);
  const update = () => {
    talk.disabled = busy() || box.disabled;
    if (talk.disabled) return cancel();
    const last = messages.lastElementChild;
    if (!last?.matches(".ns-msg.bot") || last.dataset.welcome || last.classList.contains("ns-consent") ||
        !last.textContent.trim() || last.querySelector("input,button,textarea,select")) return;
    reply = last;
    read.hidden = false;
  };
  new MutationObserver(update).observe(bar, {attributes:true, attributeFilter:["data-turn-active"]});
  new MutationObserver(update).observe(box, {attributes:true, attributeFilter:["disabled"]});
  box.after(talk);
  bar.append(read,told);
}
