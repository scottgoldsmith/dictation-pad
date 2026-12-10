import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js";

env.allowLocalModels = false;
env.useBrowserCache = true;          // model files are kept in Cache Storage for offline use
env.backends.onnx.wasm.numThreads = 1; // GitHub Pages can't enable multi-threading

let asr = null, current = null, loading = null, chain = Promise.resolve();
const files = {};

function load(model) {
  if (asr && current === model) { postMessage({ type: "ready" }); return; }
  current = model; asr = null;
  loading = pipeline("automatic-speech-recognition", model, {
    dtype: "q8",
    device: "wasm",
    progress_callback: (p) => {
      if (p.status === "progress" && p.total && /\.onnx$/.test(p.file)) {
        files[p.file] = { l: p.loaded, t: p.total };
        let l = 0, t = 0;
        for (const k in files) { l += files[k].l; t += files[k].t; }
        postMessage({ type: "progress", pct: t ? Math.min(99, Math.round((l / t) * 100)) : 0 });
      }
    },
  }).then((p) => { asr = p; postMessage({ type: "ready" }); })
    .catch((e) => postMessage({ type: "error", fatal: true, message: String((e && e.message) || e) }));
}

async function run(m) {
  try {
    await loading;
    if (!asr) throw new Error("model not loaded");
    const out = await asr(m.audio, { chunk_length_s: 30, stride_length_s: 5 });
    postMessage({ type: "result", id: m.id, text: (out && out.text) || "" });
  } catch (e) {
    postMessage({ type: "error", id: m.id, message: String((e && e.message) || e) });
  }
}

onmessage = (e) => {
  const m = e.data;
  if (m.type === "load") load(m.model);
  else if (m.type === "transcribe") chain = chain.then(() => run(m));
};
