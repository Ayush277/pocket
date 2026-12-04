// pdf.js, tesseract and the ONNX runtime load files by URL, so serve them from our own origin.
import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";

const fresh = (dir) => {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
};

const pdf = "node_modules/pdfjs-dist";
fresh("public/pdfjs");
cpSync(`${pdf}/legacy/build/pdf.worker.min.mjs`, "public/pdfjs/pdf.worker.min.mjs");
for (const dir of ["cmaps", "standard_fonts", "wasm"]) cpSync(`${pdf}/${dir}`, `public/pdfjs/${dir}`, { recursive: true });

fresh("public/vendor/tesseract/lang");
cpSync("node_modules/tesseract.js/dist/worker.min.js", "public/vendor/tesseract/worker.min.js");
for (const f of readdirSync("node_modules/tesseract.js-core").filter((f) => /lstm\.wasm\.js$/.test(f)))
  cpSync(`node_modules/tesseract.js-core/${f}`, `public/vendor/tesseract/${f}`);
cpSync("node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", "public/vendor/tesseract/lang/eng.traineddata.gz");

fresh("public/vendor/ort");
for (const ext of ["mjs", "wasm"])
  cpSync(`node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.${ext}`, `public/vendor/ort/ort-wasm-simd-threaded.asyncify.${ext}`);
