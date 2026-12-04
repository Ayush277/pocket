import type { Option, Values } from "@/components/tool/Runner";
import { ask } from "@/lib/ai/client";
import type { ModelName } from "@/lib/ai/models";
import { decodeAudio, duration, mono } from "@/lib/audio";

export const speechFields: Option[] = [
  { key: "model", label: "Model", type: "select", value: "whisper-tiny", options: [["whisper-tiny", "Faster (41 MB)"], ["whisper-base", "More accurate (78 MB)"]] },
  { key: "language", label: "Spoken language", type: "select", value: "english", options: [["", "Detect"], ["english", "English"], ["hindi", "Hindi"], ["spanish", "Spanish"], ["french", "French"], ["german", "German"], ["portuguese", "Portuguese"], ["chinese", "Chinese"], ["japanese", "Japanese"], ["arabic", "Arabic"], ["bengali", "Bengali"], ["tamil", "Tamil"]] },
  { key: "translate", label: "Translate into English", type: "checkbox", value: false },
];

export async function transcribe(file: File, values: Values, progress: (m: string) => void) {
  progress("Reading the sound");
  const pcm = await decodeAudio(file, 16000);
  if (duration(pcm) > 60 * 60) throw new Error("Recordings up to one hour can be transcribed.");
  return ask({ task: "transcribe", model: values.model as ModelName, audio: mono(pcm).slice(), language: String(values.language), translate: Boolean(values.translate) }, progress);
}
