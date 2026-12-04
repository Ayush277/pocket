import type { ComponentType } from "react";
import { Runner, type Spec } from "@/components/tool/Runner";

/** A tool component that also exposes its description, so workflows can run it without the screen. */
export type SpecTool = ComponentType & { spec?: Spec };

export const define = (spec: Spec) => {
  const Tool: SpecTool = () => <Runner spec={spec} />;
  Tool.spec = spec;
  return [spec.slug, Tool] as const;
};
