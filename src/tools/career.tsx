"use client";

import type { Block } from "@/lib/flow";
import { define } from "./define";
import { heading, lines, para, pdfFile } from "./business-more";

const field = (key: string, label: string, value = "") => ({ key, label, type: "text" as const, value });
const area = (key: string, label: string, value = "") => ({ key, label, type: "textarea" as const, value });

/** Lines starting with "-" become bullets; other lines are bold role titles. */
const entries = (text: string): Block[] =>
  text.split("\n").filter((l) => l.trim()).map((l): Block => (/^\s*[-•]/.test(l) ? { type: "text", runs: [{ text: l.replace(/^\s*[-•]\s*/, "") }], indent: 16, bullet: "•", gap: 1 } : { type: "text", runs: [{ text: l, bold: true }], gap: 3 }));

const section = (title: string, body: Block[]): Block[] => (body.length ? [heading(title.toUpperCase(), 12), { type: "rule" }, ...body] : []);

export default Object.fromEntries([
  define({
    slug: "resume-builder",
    fields: [
      field("name", "Full name"),
      field("title", "Headline", "Software developer"),
      field("contact", "Contact line", "city · email · phone · website"),
      area("summary", "Summary"),
      area("experience", "Experience (role lines, then - bullet lines)", "Developer, Example Co · 2024 to now\n- Built a feature used every day\n- Cut load time by half"),
      area("projects", "Projects"),
      area("education", "Education"),
      area("skills", "Skills (one group per line)"),
    ],
    action: "Create resume",
    note: "A single column layout that applicant tracking systems can read.",
    async run({ values }) {
      const v = (k: string) => String(values[k]).trim();
      if (!v("name")) throw new Error("Enter your name.");
      return {
        files: [await pdfFile("resume", [
          heading(v("name"), 24),
          para(`${v("title")}\n${v("contact")}`),
          ...section("Summary", v("summary") ? lines(v("summary")) : []),
          ...section("Experience", entries(v("experience"))),
          ...section("Projects", entries(v("projects"))),
          ...section("Education", entries(v("education"))),
          ...section("Skills", v("skills") ? lines(v("skills")) : []),
        ])],
      };
    },
  }),
  define({
    slug: "cover-letter-builder",
    fields: [
      field("name", "Your name"),
      field("contact", "Your contact line"),
      field("company", "Company"),
      field("role", "Role"),
      field("manager", "Hiring manager", "Hiring Manager"),
      area("why", "Why this company", "I admire how your team ships carefully made products."),
      area("proof", "What you bring (a short paragraph)", "In my last project I built a browser toolbox used to handle files privately."),
    ],
    action: "Create letter",
    async run({ values }) {
      const v = (k: string) => String(values[k]).trim();
      if (!v("name") || !v("company") || !v("role")) throw new Error("Enter your name, the company and the role.");
      const letter = [`Dear ${v("manager") || "Hiring Manager"},`, `I am applying for the ${v("role")} role at ${v("company")}. ${v("why")}`, v("proof"), "I would welcome the chance to talk about how I can help. Thank you for your time.", `Kind regards,\n${v("name")}`];
      return { files: [await pdfFile("cover-letter", [heading(v("name"), 18), para(v("contact")), para(new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })), ...letter.flatMap((p) => [...lines(p), para(" ")])])], text: letter.join("\n\n"), textName: "cover-letter.txt" };
    },
  }),
]);
