"use client";

import { bytesBlob, baseName } from "@/lib/files";
import { define } from "./define";

const once = (target: EventTarget, name: string, ms = 15000) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => done(new Error("The video stopped responding.")), ms);
    const ok = () => done();
    const bad = () => done(new Error("Your browser cannot play this video format."));
    function done(error?: Error) {
      clearTimeout(timer);
      target.removeEventListener(name, ok);
      target.removeEventListener("error", bad);
      if (error) reject(error);
      else resolve();
    }
    target.addEventListener(name, ok);
    target.addEventListener("error", bad);
  });

export default Object.fromEntries([
  define({
    slug: "video-to-gif",
    files: { kinds: ["video"], title: "Drop a video" },
    action: "Make GIF",
    fields: [
      { key: "start", label: "Start (seconds)", type: "number", value: 0, min: 0, step: 0.1 },
      { key: "length", label: "Length (seconds)", type: "number", value: 3, min: 0.2, max: 20, step: 0.1 },
      { key: "fps", label: "Frames per second", type: "range", value: 10, min: 2, max: 20 },
      { key: "width", label: "Width (px)", type: "number", value: 480, min: 64, max: 960 },
    ],
    async run({ files: [file], values, progress }) {
      const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
      const video = document.createElement("video");
      const url = URL.createObjectURL(file);
      try {
        video.muted = true;
        video.preload = "auto";
        const loaded = once(video, "loadeddata");
        video.src = url;
        await loaded;
        if (!video.videoWidth) throw new Error("This file has no picture.");
        const duration = Number.isFinite(video.duration) ? video.duration : Infinity;
        const start = Math.max(0, Number(values.start) || 0);
        if (start >= duration) throw new Error(`The video is only ${duration.toFixed(1)} seconds long.`);
        const length = Math.min(20, Math.max(0.2, Number(values.length) || 3), duration - start);
        const fps = Number(values.fps);
        const width = Math.min(960, Math.max(64, Number(values.width) || 480), video.videoWidth);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(width);
        canvas.height = Math.round((video.videoHeight * width) / video.videoWidth);
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        const gif = GIFEncoder();
        const frames = Math.max(1, Math.round(length * fps));
        for (let i = 0; i < frames; i++) {
          progress(`Frame ${i + 1} of ${frames}`);
          const time = Math.min(start + i / fps, duration - 0.01);
          if (Math.abs(video.currentTime - time) > 0.001) {
            const seeked = once(video, "seeked");
            video.currentTime = time;
            await seeked;
          }
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const palette = quantize(data, 256);
          gif.writeFrame(applyPalette(data, palette), canvas.width, canvas.height, { palette, delay: 1000 / fps });
          await new Promise((r) => setTimeout(r));
        }
        gif.finish();
        return { files: [{ name: `${baseName(file.name)}.gif`, blob: bytesBlob(gif.bytes(), "image/gif") }], note: `${frames} frames` };
      } finally {
        video.removeAttribute("src");
        URL.revokeObjectURL(url);
      }
    },
  }),
]);
