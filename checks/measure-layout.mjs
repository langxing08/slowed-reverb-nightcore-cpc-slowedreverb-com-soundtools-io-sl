// Layout measurements for the slowed + reverb site, run against a deployed
// URL (SHIPSITE_URL) or a local build (dist/) when no URL is given.
// Prints one MEASURE line per question; exits non-zero when one fails.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";

const root = "dist";
const mime = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp",
  ".avif": "image/avif", ".mp3": "audio/mpeg", ".json": "application/json",
  ".txt": "text/plain", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon",
};
const results = [];
const measure = (name, ok, value, unit, detail) => {
  results.push({ name, ok, value, unit, detail });
  console.log("MEASURE " + JSON.stringify({ name, ok, value, unit, detail }));
};

function serve() {
  const srv = createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    let f = join(root, p);
    if (!existsSync(f) || statSync(f).isDirectory()) f = join(root, p, "index.html");
    try {
      const b = readFileSync(f);
      res.writeHead(200, { "content-type": mime[extname(f)] || "application/octet-stream" });
      res.end(b);
    } catch {
      res.writeHead(404); res.end("no");
    }
  });
  return new Promise((res) => srv.listen(4699, "127.0.0.1", () => res(srv)));
}

const base = process.env.SHIPSITE_URL || "http://127.0.0.1:4699";
const srv = process.env.SHIPSITE_URL ? null : await serve();

const browser = await chromium.launch();
let fails = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));

  // --- block left edges, desktop: every top-level block's content must share one edge
  for (const route of ["/pricing/", "/"]) {
    await page.goto(base + route, { waitUntil: "networkidle" });
    const blocks = await page.evaluate(() => {
      const main = document.querySelector("main");
      return Array.from(main.children).map((el) => {
        const first = el.querySelector("h1, h2, p, li, img, canvas, form, input, .dropzone, details") || el;
        const r = first.getBoundingClientRect();
        const b = el.getBoundingClientRect();
        return { tag: el.tagName.toLowerCase(), cls: el.className.split(" ").slice(0, 2).join("."), box: Math.round(b.left), content: Math.round(r.left), top: Math.round(b.top + scrollY) };
      });
    });
    const contents = blocks.map((b) => b.content);
    const spread = Math.max(...contents) - Math.min(...contents);
    measure(route + " block left edges", spread <= 2, contents.join("/"), "px",
      "spread " + spread + "px — " + blocks.map((b) => `${b.cls || b.tag}@${b.top}:${b.content}`).join(" | "));
    if (spread > 2) fails += 1;
  }

  // --- split figure + prose measure, home style-notes
  await page.goto(base + "/", { waitUntil: "networkidle" });
  const split = await page.evaluate(() => {
    const s = document.querySelector(".split");
    if (!s) return null;
    const grid = getComputedStyle(s);
    const cols = s.children;
    const prose = cols[0].getBoundingClientRect();
    const fig = s.querySelector("figure");
    const img = fig?.querySelector("img");
    const ir = img?.getBoundingClientRect();
    const sr = s.getBoundingClientRect();
    const wrap = s.closest(".container").getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(s.closest(".container")).paddingLeft);
    return {
      col1: grid.gridTemplateColumns.split(" ")[0],
      proseW: Math.round(prose.width), imgW: ir ? Math.round(ir.width) : 0,
      figW: fig ? Math.round(fig.getBoundingClientRect().width) : 0,
      figRight: fig ? Math.round(fig.getBoundingClientRect().right) : 0,
      gridRight: Math.round(wrap.right - pad),
      naturalW: img ? img.naturalWidth : 0,
    };
  });
  if (split) {
    const fills = split.figW > 0 && Math.abs(split.figRight - split.gridRight) <= 2;
    measure("split figure fills column", fills && split.imgW > 300,
      `${split.imgW}px img in ${split.figW}px col`, "px",
      `col1 ${split.col1} (${split.proseW}px), natural ${split.naturalW}px, figRight ${split.figRight} vs gridRight ${split.gridRight}`);
    if (!fills) fails += 1;
  } else { measure("split figure fills column", false, "no .split", "", ""); fails += 1; }

  // --- first-screen loop at 1440x900: tool card bottom inside the viewport
  await page.goto(base + "/", { waitUntil: "networkidle" });
  const loop = await page.evaluate(() => {
    const tool = document.querySelector(".tool-card");
    const r = tool ? tool.getBoundingClientRect() : null;
    const dz = document.querySelector(".dropzone");
    const dzr = dz ? dz.getBoundingClientRect() : null;
    const btn = document.querySelector("[data-tool-primary]");
    const br = btn ? btn.getBoundingClientRect() : null;
    return { cardBottom: r ? Math.round(r.bottom) : 0, dzTop: dzr ? Math.round(dzr.top) : 0, btnBottom: br ? Math.round(br.bottom) : 0 };
  });
  measure("home 1440 loop on screen", loop.cardBottom > 0 && loop.cardBottom <= 900 && loop.btnBottom <= 900,
    `card bottom ${loop.cardBottom}, primary bottom ${loop.btnBottom}`, "px", "viewport 900px");
  if (!(loop.cardBottom > 0 && loop.cardBottom <= 900 && loop.btnBottom <= 900)) fails += 1;

  // --- phone 390: overflow + th wrap on pricing
  const mob = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (const route of ["/pricing/", "/", "/contact/", "/terms/"]) {
    await mob.goto(base + route, { waitUntil: "networkidle" });
    const w = await mob.evaluate(() => document.documentElement.scrollWidth);
    measure(route + " 390 no overflow", w <= 390, w, "px", "viewport 390");
    if (w > 390) fails += 1;
  }
  await mob.goto(base + "/pricing/", { waitUntil: "networkidle" });
  const th = await mob.evaluate(() => {
    const els = Array.from(document.querySelectorAll(".data-table th"));
    return els.map((e) => ({ t: e.textContent.trim().slice(0, 22), h: Math.round(e.getBoundingClientRect().height) }));
  });
  const maxTh = Math.max(...th.map((t) => t.h));
  measure("pricing th wraps tight", maxTh <= 76, maxTh + "px", "px", th.map((t) => `${t.t}=${t.h}`).join(", "));
  if (maxTh > 76) fails += 1;

  mkdirSync("shots", { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.screenshot({ path: "shots/home-1440.jpg", type: "jpeg", quality: 70, fullPage: false });
  await page.screenshot({ path: "shots/home-1440-full.jpg", type: "jpeg", quality: 60, fullPage: true });
  await mob.goto(base + "/", { waitUntil: "networkidle" });
  await mob.screenshot({ path: "shots/home-390.jpg", type: "jpeg", quality: 70, fullPage: false });
  await mob.goto(base + "/pricing/", { waitUntil: "networkidle" });
  await mob.screenshot({ path: "shots/pricing-390.jpg", type: "jpeg", quality: 70, fullPage: false });

  measure("console errors", errors.length === 0, errors.length, "count", errors.slice(0, 3).join(" | "));
  if (errors.length) fails += 1;
} finally {
  await browser.close();
  if (srv) srv.close();
}
process.exit(fails === 0 ? 0 : 1);
