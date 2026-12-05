"use client";

import { ArrowRight, Check, Download, FileUp, HelpCircle, Play, Pointer, Settings2, Type, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT, type Key } from "@/lib/i18n";
import { update, useStore } from "@/lib/store";
import { BorderBeam } from "../vengeance/border-beam";

type Stage = "pick" | "type" | "options" | "use" | "run" | "busy" | "done" | "error";
const position: Record<Stage, number> = { pick: 0, type: 0, options: 1, use: 1, run: 2, busy: 2, error: 2, done: 3 };

/** Works out, from what is on screen, what the visitor should do next and which control does it. */
function read(root: HTMLElement, takesFiles: boolean, typed: boolean): [Stage, HTMLElement | null] {
  const find = (q: string) => root.querySelector<HTMLElement>(q);
  if (find("[data-busy]")) return ["busy", null];
  if (find("[role=alert]")) return ["error", find("[role=alert]")];
  if (find("[data-result], [data-output]")) return ["done", find("[data-guide=download]") ?? find("[data-result] button:not(:disabled), [data-output] button")];
  const chosen = find("[data-chosen]");
  const text = typed || [...root.querySelectorAll("textarea:not([readonly])")].some((t) => (t as HTMLTextAreaElement).value.trim());
  const picked = (chosen ? Number(chosen.dataset.chosen) > 0 : Boolean(find("[data-picked]"))) || text;
  const run = find("[data-run]") as HTMLButtonElement | null;
  if (!picked) {
    // A main text box wins over the file button: typing or pasting is the quicker way in.
    const main = find("textarea[name=input]");
    if (main) return ["type", main];
    const pick = find("[data-guide=pick]");
    if (takesFiles && pick) return ["pick", pick];
    const box = find("textarea:not([readonly]), input[type=text], input:not([type])");
    if (box) return ["type", box];
  }
  if (run) return run.disabled ? ["options", find("[data-guide=pick]")] : ["run", run];
  const main = [...root.querySelectorAll<HTMLButtonElement>("button.btn-primary:not([data-guide=pick])")].filter((b) => !b.disabled).pop();
  return main ? ["run", main] : ["use", null];
}

function Demo({ stage }: { stage: Stage }) {
  return (
    <span aria-hidden className="demo" key={stage}>
      {stage === "type" && <><Type className="demo-type size-6" /><span className="demo-caret" /></>}
      {stage === "pick" && <><FileUp className="demo-drop size-6" /><span className="demo-tray" /></>}
      {(stage === "options" || stage === "use") && [1.3, 2.2, 3.1].map((top, i) => <span key={top} className="demo-line" style={{ top: `${top}rem` }}><span className="demo-knob" style={{ animationDelay: `${i * -0.7}s` }} /></span>)}
      {(stage === "run" || stage === "error") && <><span className="demo-button" /><span className="demo-ripple" /><Pointer className="demo-finger size-6 fill-background" /></>}
      {stage === "busy" && <span className="demo-spin" />}
      {stage === "done" && <><Download className="demo-save size-6" /><span className="demo-tray" /></>}
    </span>
  );
}

export function Guide({ takesFiles, children }: { takesFiles: boolean; children: React.ReactNode }) {
  const t = useT();
  const { guide } = useStore();
  const wrap = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLElement | null>(null);
  const [stage, setStage] = useState<Stage>(takesFiles ? "pick" : "use");
  const [away, setAway] = useState(false);

  useEffect(() => {
    const root = wrap.current!;
    let frame = 0;
    let typed = false;
    const sight = new IntersectionObserver(([e]) => setAway(!e.isIntersecting), { rootMargin: "-72px 0px -96px 0px" });
    const look = () => {
      frame = 0;
      if (root.querySelector("[data-loading]")) return;
      const [next, element] = read(root, takesFiles, typed);
      setStage(next);
      if (element === target.current) return;
      target.current?.removeAttribute("data-guide-on");
      sight.disconnect();
      target.current = element;
      setAway(false);
      if (!element) return;
      if (guide && next !== "error") element.setAttribute("data-guide-on", "");
      sight.observe(element);
    };
    const later = () => void (frame ||= requestAnimationFrame(look));
    const input = (e: Event) => {
      if ((e.target as HTMLInputElement).type !== "file") typed = true;
      later();
    };
    const watcher = new MutationObserver(later);
    watcher.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "data-chosen", "data-picked", "data-busy"] });
    root.addEventListener("input", input);
    later();
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      sight.disconnect();
      root.removeEventListener("input", input);
      target.current?.removeAttribute("data-guide-on");
      target.current = null;
    };
  }, [takesFiles, guide]);

  const steps: [Key, typeof FileUp][] = [takesFiles && stage !== "type" ? ["stepFile", FileUp] : ["stepType", Type], ["stepOptions", Settings2], ["stepRun", Play], ["stepSave", Download]];
  const at = position[stage];
  const hint: Key = (({ pick: "hintFile", type: "hintType", options: "hintOptions", use: "hintUse", run: "hintRun", busy: "hintBusy", done: "hintDone", error: "hintError" }) as const)[stage];

  const reveal = () => target.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  // From the floating bar one tap does the next step; anything that only needs reading or typing is scrolled to.
  const act = () => {
    const element = target.current;
    if (!element) return;
    reveal();
    if (element instanceof HTMLButtonElement) element.click();
    else element.focus({ preventScroll: true });
  };
  const label = stage === "pick" ? t("chooseMany") : stage === "type" ? t("stepType") : stage === "run" ? t("stepRun") : stage === "done" ? t("stepSave") : t("showMe");

  return (
    <div className="space-y-5">
      {guide ? (
        <section aria-label={t("guide")} className="card relative rounded-2xl p-4">
          <BorderBeam />
          <div className="flex items-start gap-2">
            <ol className="grid flex-1 grid-cols-4">
              {steps.map(([key, Icon], i) => {
                const done = i < at || stage === "done";
                return (
                  <li key={key} aria-current={i === at ? "step" : undefined} className="relative flex flex-col items-center gap-1.5">
                    {i > 0 && <span aria-hidden className="absolute right-1/2 top-4 h-0.5 w-full bg-border"><span className="step-line" style={{ transform: `scaleX(${i <= at ? 1 : 0})` }} /></span>}
                    <span className={`relative grid size-8 place-items-center rounded-full border transition duration-300 ${i === at ? "scale-110 border-brand bg-brand text-brand-foreground" : done ? "border-brand bg-card text-brand" : "bg-card text-muted-foreground"}`}>
                      {done ? <Check key="done" className="pop size-4" /> : <Icon className="size-4" />}
                    </span>
                    <span className={`text-[11px] ${i === at ? "font-semibold" : "text-muted-foreground"}`}>{t(key)}</span>
                  </li>
                );
              })}
            </ol>
            <button type="button" onClick={() => update(() => ({ guide: false }))} aria-label={t("hide")} title={t("hide")} className="-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent"><X className="size-4" /></button>
          </div>
          <div className="mt-4 flex items-center gap-3 border-t pt-3">
            <Demo stage={stage} />
            <p key={hint} aria-live="polite" className="slide-in flex-1 text-sm">{t(hint)}</p>
            {stage !== "busy" && stage !== "use" && <button type="button" onClick={reveal} className="btn shrink-0 max-sm:hidden">{t("showMe")}</button>}
          </div>
        </section>
      ) : (
        <button type="button" onClick={() => update(() => ({ guide: true }))} className="btn !rounded-full text-xs"><HelpCircle className="size-4" /> {t("guide")}</button>
      )}

      <div ref={wrap}>{children}</div>

      {guide && away && stage !== "busy" && stage !== "use" && (
        <div className="pop fixed inset-x-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-md items-center gap-3 rounded-2xl border bg-card/90 p-2 pl-3 shadow-2xl backdrop-blur-xl lg:bottom-6">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-brand-foreground">{at + 1}</span>
          <p className="min-w-0 flex-1 truncate text-sm">{t(hint)}</p>
          <button type="button" onClick={act} className="btn btn-primary shrink-0">{label} <ArrowRight className="size-4" /></button>
        </div>
      )}
    </div>
  );
}
