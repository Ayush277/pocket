/** On-device models, fetched from Hugging Face the first time they are used and then cached. */
export const models = {
  modnet: { id: "Xenova/modnet", size: "7 MB", license: "Apache-2.0" },
  ormbg: { id: "onnx-community/ormbg-ONNX", size: "44 MB", license: "Apache-2.0" },
  upscale: { id: "Xenova/swin2SR-classical-sr-x2-64", size: "22 MB", license: "Apache-2.0" },
  "whisper-tiny": { id: "Xenova/whisper-tiny", size: "41 MB", license: "Apache-2.0" },
  "whisper-base": { id: "Xenova/whisper-base", size: "78 MB", license: "Apache-2.0" },
} as const;
export type ModelName = keyof typeof models;

export type Request =
  | { task: "matte"; model: ModelName; image: { data: Uint8ClampedArray; width: number; height: number } }
  | { task: "upscale"; model: ModelName; image: { data: Uint8ClampedArray; width: number; height: number } }
  | { task: "transcribe"; model: ModelName; audio: Float32Array; language: string; translate: boolean };

export type Chunk = { text: string; start: number; end: number };
export type Responses = {
  matte: { mask: Uint8Array; width: number; height: number };
  upscale: { data: Uint8ClampedArray; width: number; height: number };
  transcribe: { text: string; chunks: Chunk[] };
};
