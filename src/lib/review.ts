/**
 * Builds a single HTML file that holds the pages and their comments. It needs no server:
 * reviewers pin comments, save a new copy and send it back.
 */
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const script = `
const data = JSON.parse(document.getElementById("data").textContent);
const main = document.querySelector("main");
const list = document.getElementById("list");
function draw() {
  main.textContent = "";
  list.textContent = "";
  data.pages.forEach((src, page) => {
    const box = document.createElement("figure");
    const img = new Image();
    img.src = src;
    img.alt = "Page " + (page + 1);
    img.onclick = (e) => {
      const r = img.getBoundingClientRect();
      const text = prompt("Comment on page " + (page + 1));
      if (!text) return;
      const by = document.getElementById("who").value || "Reviewer";
      data.comments.push({ page, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, text, by });
      draw();
    };
    box.append(img);
    data.comments.forEach((c, i) => {
      if (c.page !== page) return;
      const pin = document.createElement("span");
      pin.textContent = i + 1;
      pin.title = c.by + ": " + c.text;
      pin.style.left = c.x * 100 + "%";
      pin.style.top = c.y * 100 + "%";
      box.append(pin);
    });
    main.append(box);
  });
  data.comments.forEach((c, i) => {
    const li = document.createElement("li");
    li.textContent = (i + 1) + ". Page " + (c.page + 1) + " - " + c.by + ": " + c.text + " ";
    const remove = document.createElement("button");
    remove.textContent = "Remove";
    remove.onclick = () => { data.comments.splice(i, 1); draw(); };
    li.append(remove);
    list.append(li);
  });
}
document.getElementById("save").onclick = () => {
  document.getElementById("data").textContent = JSON.stringify(data).replace(/</g, "\\\\u003c");
  main.textContent = "";
  list.textContent = "";
  const html = "<!doctype html>\\n" + document.documentElement.outerHTML;
  draw();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  a.download = "reviewed.html";
  a.click();
};
draw();
`;

export function reviewPage(title: string, pages: string[]) {
  const data = JSON.stringify({ pages, comments: [] }).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<title>${escape(title)}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;background:#111;color:#eee;max-width:60rem;margin:0 auto;padding:1rem}figure{position:relative;margin:1rem 0}img{width:100%;display:block;cursor:crosshair;background:#fff}span{position:absolute;transform:translate(-50%,-50%);background:#e5533d;color:#fff;border-radius:99px;min-width:1.6rem;text-align:center;font-weight:700}li{margin:.4rem 0}button,input{font:inherit;padding:.4rem .8rem;border-radius:8px;border:1px solid #444;background:#222;color:#eee}header{display:flex;gap:.6rem;flex-wrap:wrap;align-items:center}</style></head>
<body><header><h1 style="flex:1;font-size:1.3rem">${escape(title)}</h1><input id="who" placeholder="Your name"><button id="save">Save copy with comments</button></header>
<p>Click anywhere on a page to leave a comment.</p><main></main><h2>Comments</h2><ul id="list" style="list-style:none;padding:0"></ul>
<script type="application/json" id="data">${data}</script>
<script>${script}</script></body></html>`;
}
