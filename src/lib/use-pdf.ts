"use client";

import { useEffect, useState } from "react";
import { openForReading, type Reader } from "./pdf";
import { remember } from "./recent";

/** Opens one PDF for on-screen tools and closes it when replaced. */
export function usePdf(slug: string) {
  const [file, setFile] = useState<File>();
  const [reader, setReader] = useState<{ doc: Reader; close: () => unknown }>();
  const [error, setError] = useState("");
  useEffect(() => () => void reader?.close(), [reader]);
  async function open(picked: File) {
    setError("");
    try {
      const next = await openForReading(picked);
      setFile(picked);
      setReader(next);
      remember([picked], slug);
      return next.doc;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  return { file, doc: reader?.doc, open, error, setError };
}
