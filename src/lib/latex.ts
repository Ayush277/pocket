/** A preview of common LaTeX: structure, simple formatting, lists, tables and math. Math is typeset by `math`. */
export const latexSample = String.raw`\documentclass{article}
\title{A Short Note}
\author{Pocket}
\date{\today}
\begin{document}
\maketitle

\section{Introduction}
Write \textbf{bold}, \emph{emphasis} and \texttt{code}. Inline math looks like $e^{i\pi} + 1 = 0$.

\begin{equation}
\int_0^1 x^2 \, dx = \frac{1}{3}
\end{equation}

\subsection{A list}
\begin{itemize}
  \item First point
  \item Second point
\end{itemize}

\begin{tabular}{ll}
Item & Cost \\
Tea & 3 \\
\end{tabular}
\end{document}`;

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function latexToHtml(source: string, math: (tex: string, display: boolean) => string) {
  const kept: string[] = [];
  const keep = (html: string) => `\u0000${kept.push(html) - 1}\u0000`;
  const meta = (name: string) => new RegExp(String.raw`\\${name}\{([^}]*)\}`).exec(source)?.[1] ?? "";
  let text = source.replace(/(^|[^\\])%.*$/gm, "$1");
  const body = /\\begin\{document\}([\s\S]*?)(\\end\{document\}|$)/.exec(text);
  if (body) text = body[1];
  text = text
    .replace(/\\begin\{verbatim\}([\s\S]*?)\\end\{verbatim\}/g, (_, v) => keep(`<pre>${escape(v)}</pre>`))
    .replace(/\\begin\{(equation\*?|align\*?|gather\*?)\}([\s\S]*?)\\end\{\1\}/g, (_, env, m) => keep(math(/^equation/.test(env) ? m : `\\begin{${env.startsWith("align") ? "aligned" : "gathered"}}${m}\\end{${env.startsWith("align") ? "aligned" : "gathered"}}`, true)))
    .replace(/\$\$([\s\S]*?)\$\$|\\\[([\s\S]*?)\\\]/g, (_, a, b) => keep(math(a ?? b, true)))
    .replace(/(?<!\\)\$((?:\\.|[^$\\])+)\$|\\\(([\s\S]*?)\\\)/g, (_, a, b) => keep(math(a ?? b, false)));
  text = escape(text).replace(/\\begin\{tabular\}\{[^}]*\}([\s\S]*?)\\end\{tabular\}/g, (_, rows: string) => {
    const html = rows.replace(/\\hline/g, "").split(/\\\\/).filter((r) => r.trim()).map((r) => `<tr>${r.split(/(?<!\\)&amp;/).map((c) => `<td>${c.trim()}</td>`).join("")}</tr>`);
    return `\n\n<table>${html.join("")}</table>\n\n`;
  });
  const title = meta("title");
  const author = meta("author");
  const date = meta("date").replace("\\today", new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }));
  let section = 0;
  let sub = 0;
  text = text
    .replace(/\\maketitle/g, () => `\n\n<header style="text-align:center"><h1>${escape(title)}</h1><p>${escape(author)}</p><p>${escape(date)}</p></header>\n\n`)
    .replace(/\\(section|subsection)(\*?)\{([^}]*)\}/g, (_, kind, star, name) => {
      if (kind === "section") sub = 0;
      const n = star ? "" : kind === "section" ? `${++section} ` : `${section}.${++sub} `;
      return `\n\n<h${kind === "section" ? 2 : 3}>${n}${name}</h${kind === "section" ? 2 : 3}>\n\n`;
    })
    .replace(/\\begin\{(itemize|enumerate)\}/g, (_, k) => `\n\n<${k === "itemize" ? "ul" : "ol"}>`)
    .replace(/\\end\{(itemize|enumerate)\}/g, (_, k) => `</li></${k === "itemize" ? "ul" : "ol"}>\n\n`)
    .replace(/(<(?:ul|ol)>)\s*\\item/g, "$1<li>")
    .replace(/\\item/g, "</li><li>")
    .replace(/\\begin\{(quote|abstract)\}/g, "\n\n<blockquote>")
    .replace(/\\end\{(quote|abstract)\}/g, "</blockquote>\n\n");
  for (let i = 0; i < 3; i++)
    text = text.replace(/\\(textbf|textit|emph|texttt|underline)\{([^{}]*)\}/g, (_, k, v) => {
      const tag = ({ textbf: "strong", textit: "em", emph: "em", texttt: "code", underline: "u" } as Record<string, string>)[k];
      return `<${tag}>${v}</${tag}>`;
    });
  text = text
    .replace(/\\\\/g, "<br>")
    .replace(/\\(newpage|clearpage)/g, '\n\n<hr style="break-after:page">\n\n')
    .replace(/\\(documentclass|usepackage|title|author|date)(\[[^\]]*\])?\{[^}]*\}/g, "")
    .replace(/\\([%$#_{}]|&amp;)/g, "$1")
    .replace(/---/g, "—")
    .replace(/--/g, "–")
    .replace(/``|''/g, '"');
  const html = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (/^<(h\d|ul|ol|table|header|blockquote|hr)/.test(p) ? p : `<p>${p}</p>`))
    .join("\n");
  // Put back the parts that were set aside.
  return html.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]);
}
