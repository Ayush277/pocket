import { asset } from "./site";

const url = (path: string) => new URL(asset(path), location.origin).href;

/** The text recognition engine and its English data are served by this site, not a third party. */
export async function ocrWorker(progress: (m: string) => void, label: () => string = () => "Reading") {
  const { createWorker } = await import("tesseract.js");
  progress("Loading the recognition engine");
  return createWorker("eng", 1, {
    workerPath: url("/vendor/tesseract/worker.min.js"),
    corePath: url("/vendor/tesseract"),
    langPath: url("/vendor/tesseract/lang"),
    workerBlobURL: false,
    logger: (m) => m.status === "recognizing text" && progress(`${label()} ${Math.round(m.progress * 100)}%`),
  });
}
