// The API passes a size-checked PNG via stdin. Keep language data local and never cache uploads.
const { createWorker, OEM } = require("tesseract.js");
const { langPath, gzip } = require("@tesseract.js-data/eng");
const { readFileSync } = require("node:fs");

async function extract() {
  const image = readFileSync(0);
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    langPath,
    gzip,
    cacheMethod: "none",
  });
  try {
    const { data } = await worker.recognize(image);
    process.stdout.write(data.text);
  } finally {
    await worker.terminate();
  }
}

extract().catch((err) => {
  process.stderr.write((err && err.message ? err.message : String(err)) + "\n");
  process.exitCode = 1;
});
