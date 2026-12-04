import type { ComponentType } from "react";
import type { CategorySlug } from "@/registry/categories";

type Module = { default: Record<string, ComponentType> };
type Loader = () => Promise<Module>;

const group = (...parts: Loader[]): Loader => async () => ({ default: Object.assign({}, ...(await Promise.all(parts.map((p) => p()))).map((m) => m.default)) });

/** Each category is its own chunk, loaded when one of its tools is opened. */
export const loaders: Record<CategorySlug, Loader> = {
  pdf: group(() => import("./pdf"), () => import("./pdf-pages"), () => import("./pdf-convert"), () => import("./pdf-inspect"), () => import("./pdf-studio"), () => import("./pdf-ocr")),
  images: group(() => import("./images"), () => import("./images-more"), () => import("./images-ai")),
  data: group(() => import("./data"), () => import("./data-more")),
  developer: group(() => import("./developer"), () => import("./developer-more")),
  text: group(() => import("./text"), () => import("./text-more")),
  design: group(() => import("./design"), () => import("./design-more"), () => import("./share")),
  files: group(() => import("./filetools"), () => import("./files-more"), () => import("./share")),
  utilities: group(() => import("./utilities"), () => import("./utilities-more"), () => import("./workflow")),
  business: group(() => import("./business"), () => import("./business-more")),
  social: group(() => import("./social"), () => import("./social-more")),
  security: group(() => import("./security"), () => import("./security-more")),
  video: group(() => import("./video"), () => import("./media")),
  audio: () => import("./audio"),
  career: () => import("./career"),
};
