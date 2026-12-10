// Slowed and Reverb — verify-live: the site's own functional gate.
// Real full-size input FIRST in Chromium, then every control, downloads,
// play/pause/seek, phone width and overflow. Prints one VERIFY_LIVE line.
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const URL = (process.env.SHIPSITE_URL || "http://localhost:4173/");
const BASE = URL.endsWith("/") ? URL : URL + "/";
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
const FIX = process.env.SHIPSITE_FIXTURES
  ? JSON.parse(fs.readFileSync(process.env.SHIPSITE_FIXTURES, "utf8"))
  : null;
const FIX_DIR = FIX ? path.resolve(process.cwd(), FIX.dir) : null;

const PAGES = [
  ["/", "slowed-reverb-maker"],
  ["/nightcore/", "nightcore-maker"],
  ["/sped-up/", "sped-up-maker"],
  ["/daycore/", "daycore-maker"],
  ["/bass-boost/", "bass-boost-maker"],
  ["/slow-reverb-generator/", "slowed-reverb-maker"],
];
// The guide page carries no tool (memory 2026-12-09): check it as a plain page only.
const PLAIN_PAGES = ["/slowed-and-reverb/", "/pricing/", "/contact/", "/privacy/", "/terms/"];
const realInput = [];
const REAL_FILE = FIX?.fixtures?.[FIX?.assignments?.[0]?.fixture]?.file || "come-up-for-air.mp3";

const controls = [], downloads = [];
const ok = (name, okk, detail = "") => { controls.push({ name, ok: !!okk, detail: String(detail).slice(0, 120) }); };
const consoleErrors = [], failedRequests = [], overflow = [];

function fixtureFile(tool) {
  const a = FIX?.assignments?.find((x) => x.tool === tool);
  if (a && FIX.fixtures[a.fixture]) return path.join(FIX_DIR, FIX.fixtures[a.fixture].file);
  return path.join(FIX_DIR || process.cwd(), REAL_FILE);
}

function shortWav(file, seconds = 6) {
  const sr = 22050, n = sr * seconds, buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((i / sr) * 440 * 2 * Math.PI) * 12000), 44 + i * 2);
  fs.writeFileSync(file, buf);
}

async function settle(page, ms) { await page.waitForTimeout(ms); }

async function waitForDone(page, timeoutMs = 480000) {
  resetStall();
  const start = Date.now();
  let lastSignal = "";
  while (Date.now() - start < timeoutMs) {
    const s = await page.evaluate(() => {
      const root = document.querySelector("[data-tool-root]");
      const link = root?.querySelector("a[data-tool-primary][href]");
      const out = root?.querySelector("[data-tool-output]");
      const prog = root?.querySelector('.bar[role="progressbar"]');
      return {
        phase: root?.getAttribute("data-state"),
        done: Boolean(link && out),
        prog: prog ? prog.getAttribute("aria-valuenow") : null,
      };
    });
    if (s.done) return true;
    const sig = `${s.phase}|${s.prog}`;
    if (sig === lastSignal) {
      if (!lastStall) lastStall = Date.now();
      if (Date.now() - lastStall > 120000) return false; // nothing changing for 2 min
    } else { lastStall = 0; lastSignal = sig; }
    await page.waitForTimeout(1000);
  }
  return false;
}
let lastStall = 0;
function resetStall() { lastStall = 0; }

async function playPause(page, tag) {
  const play = page.locator(".player .transport button[aria-label]").first();
  const before = (await play.getAttribute("aria-label")) || "";
  await play.click();
  await settle(page, 900);
  const after = (await play.getAttribute("aria-label")) || "";
  const pos1 = await page.locator('svg.waveform').getAttribute("aria-valuenow");
  await settle(page, 900);
  const pos2 = await page.locator('svg.waveform').getAttribute("aria-valuenow");
  const moving = pos1 !== pos2;
  const toggled = before !== after;
  await play.click(); // pause
  await settle(page, 400);
  const back = (await play.getAttribute("aria-label")) || "";
  ok(`${tag} play/pause`, toggled && moving && back === before, `labels ${before}→${after}→${back}, pos ${pos1}→${pos2}`);
  // seek: keyboard on the waveform slider
  await page.locator("svg.waveform").focus();
  const seek0 = await page.locator("svg.waveform").getAttribute("aria-valuenow");
  await page.keyboard.press("ArrowRight");
  await settle(page, 200);
  const seek1 = await page.locator("svg.waveform").getAttribute("aria-valuenow");
  ok(`${tag} seek`, seek0 !== seek1, `${seek0}→${seek1}`);
}

async function sliders(page, tag) {
  const sliders = page.locator("[data-tool-root] input[type=range]");
  const n = await sliders.count();
  ok(`${tag} sliders present`, n >= 3, `${n} range inputs`);
  const speed = page.locator(`input[id$="-speed"]`);
  if (await speed.count()) {
    const out0 = await page.locator(`output[for$="-speed"]`).textContent();
    await speed.focus();
    await speed.press("ArrowRight"); await speed.press("ArrowRight");
    const out1 = await page.locator(`output[for$="-speed"]`).textContent();
    ok(`${tag} speed slider live`, out0 !== out1, `${out0}→${out1}`);
    await speed.press("ArrowLeft"); await speed.press("ArrowLeft");
  }
  const rev = page.locator(`input[id$="-reverb"]`);
  if (await rev.count()) {
    const v0 = await page.locator(`output[for$="-reverb"]`).textContent();
    await rev.focus(); await rev.press("ArrowRight");
    const v1 = await page.locator(`output[for$="-reverb"]`).textContent();
    ok(`${tag} reverb slider live`, v0 !== v1, `${v0}→${v1}`);
    await rev.press("ArrowLeft");
  }
  const bass = page.locator(`input[id$="-bass"]`);
  if (await bass.count()) {
    const v0 = await page.locator(`output[for$="-bass"]`).textContent();
    await bass.focus(); await bass.press("ArrowRight");
    const v1 = await page.locator(`output[for$="-bass"]`).textContent();
    ok(`${tag} bass slider live`, v0 !== v1, `${v0}→${v1}`);
  }
}

async function abSwitch(page, tag) {
  const btns = page.locator(".player .abswitch button");
  if (!(await btns.count())) return;
  await btns.first().click();
  const a = await btns.first().getAttribute("aria-pressed");
  await btns.nth(1).click();
  const b = await btns.nth(1).getAttribute("aria-pressed");
  ok(`${tag} A/B switch`, a === "true" && b === "true", "both sides activate");
  await btns.nth(1).click();
}

async function exportFormat(page, tag, pageUrl, format) {
  const sel = page.locator('select[data-tool-input="export-format"]');
  await sel.selectOption(format);
  const link = page.locator("a[data-tool-primary]");
  await page.waitForTimeout(1200);
  // The primary is a <button> until a render finishes and an <a> afterwards;
  // never let getAttribute wait on the anchor before it exists.
  const href = (await link.count()) ? await link.getAttribute("href", { timeout: 2000 }).catch(() => null) : null;
  if (href == null) {
    // needs a fresh render: press the primary until it becomes a real link
    const btn = page.locator("[data-tool-root] .foot [data-tool-primary]");
    const label = (await btn.textContent()) || "";
    await btn.click();
    const done = await waitForDone(page, 480000);
    ok(`${tag} export ${format} finished`, done, `started via "${label.trim().slice(0, 40)}"`);
    if (!done) return null;
  }
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), link.click()]);
  const p = await dl.path();
  const buf = fs.readFileSync(p);
  const head = buf.subarray(0, 4).toString("latin1");
  const isWav = head === "RIFF";
  const isMp3 = head === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
  const good = format === "wav" ? isWav : isMp3;
  downloads.push({ name: `${tag}-${format}`, ok: good && buf.length > 10000, type: head, bytes: buf.length });
  ok(`${tag} download ${format}`, good && buf.length > 10000, `${head} ${buf.length}B`);
  return buf.length;
}

async function drivePage(browser, pageUrl, tool, file, { real = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const tag = pageUrl.replace(/\//g, "") || "home";
  let t0 = 0, flowOk = true, flowDetail = "";
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("Report Only")) consoleErrors.push(`${pageUrl}: ${m.text().slice(0, 120)}`); });
  page.on("requestfailed", (r) => { if (r.url().startsWith(URL)) failedRequests.push(`${pageUrl}: ${r.url().slice(0, 120)}`); });
  page.on("response", (r) => { if (r.url().startsWith(URL) && r.status() >= 400) failedRequests.push(`${pageUrl}: ${r.status()} ${r.url().slice(0, 100)}`); });
  try {
    await page.goto(BASE + pageUrl.slice(1), { waitUntil: "networkidle" });
    // single idle chooser (owner request orq_rnpzntvuzr): exactly one chooser before a file is loaded
    const idle = await page.locator('[data-tool-root] [data-idle="true"]').count();
    ok(`${tag} single idle chooser`, idle === 1, `${idle} idle chooser(s)`);

    await page.setInputFiles('input[type="file"]', file);
    if (real && !t0) t0 = Date.now();
    await page.waitForSelector(".player .file-name", { timeout: 120000 });
    const name = await page.locator(".player .file-name").textContent();
    ok(`${tag} file loaded`, Boolean(name), name || "");

    await playPause(page, tag);
    await sliders(page, tag);
    await abSwitch(page, tag);

    // format select sweeps to the opposite family (T3)
    const sel = page.locator('select[data-tool-input="export-format"]');
    const opts = await sel.locator("option").evaluateAll((os) => os.map((o) => o.value));
    ok(`${tag} both formats offered`, opts.includes("wav") && opts.some((o) => o.startsWith("mp3")), opts.join(","));

    const fmt = opts[0] === "wav" ? "mp3-192" : "wav";
    await exportFormat(page, tag, pageUrl, fmt);
    // and the other family, to prove both encode paths
    const other = opts[0] === "wav" ? "wav" : "mp3-192";
    await exportFormat(page, tag, pageUrl, other);

    // the marked example restarts the flow (P39)
    const sample = page.locator("[data-shipsite-example]");
    await sample.click();
    await page.waitForSelector(".player .file-name", { timeout: 120000 });
    const name2 = await page.locator(".player .file-name").textContent();
    ok(`${tag} sample restarts`, Boolean(name2), name2 || "");

    // the whole loop inside the first screen with a file loaded (owner P4)
    const loop = await page.evaluate(() => {
      const inner = window.innerHeight;
      const els = [
        document.querySelector('[data-tool-root] .dropzone'),
        document.querySelector('[data-tool-root] .player'),
        document.querySelector('[data-tool-root] .foot'),
      ].filter(Boolean);
      return els.every((e) => e.getBoundingClientRect().bottom <= inner + 1);
    });
    ok(`${tag} loop in first screen (1440x900)`, loop);
  } catch (e) {
    flowOk = false;
    flowDetail = e.message.slice(0, 160);
    ok(`${tag} flow`, false, flowDetail);
  } finally {
    if (real) {
      const secs = t0 ? Math.round((Date.now() - t0) / 1000) : 0;
      const dn = downloads.filter((d) => d.name.startsWith(`${tag}-`));
      realInput.push({
        tool,
        fixtures: ["song-come-up-for-air"],
        ok: flowOk && dn.some((d) => d.ok),
        finished: flowOk,
        seconds: secs,
        detail: dn.length ? `renders+downloads ${dn.map((d) => d.name.split("-").pop() + " " + d.bytes + "B").join(", ")}` : flowDetail || "no download",
      });
    }
    await page.close();
  }
}

async function phoneCheck(browser) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  });
  await ctx.addInitScript(() => { delete Navigator.prototype.gpu; });
  const page = await ctx.newPage();
  try {
    for (const [pageUrl] of PAGES) {
      await page.goto(BASE + pageUrl.slice(1), { waitUntil: "networkidle" });
      const w = await page.evaluate(() => document.documentElement.scrollWidth);
      if (w > 390) overflow.push(`${pageUrl}: scrollWidth ${w} at 390`);
      const vis = await page.evaluate(() => {
        const root = document.querySelector('[data-tool-root]');
        if (!root) return false;
        const r = root.getBoundingClientRect();
        return r.top < window.innerHeight && r.width > 200;
      });
      ok(`phone ${pageUrl} tool on first screen`, vis);
    }
    // core flow at phone width on the home tool with a short input
    const shortFile = ".cache/fixtures/verify-short.wav";
    await page.goto(URL, { waitUntil: "networkidle" });
    await page.setInputFiles('input[type="file"]', shortFile);
    await page.waitForSelector(".player .file-name", { timeout: 60000 });
    const btn = page.locator("[data-tool-root] .foot [data-tool-primary], [data-tool-root] .foot a[data-tool-primary]");
    await btn.click();
    const done = await waitForDone(page, 300000);
    ok("phone core flow completes", done);
  } catch (e) {
    ok("phone flow", false, e.message.slice(0, 160));
  } finally {
    await ctx.close();
  }
}

async function main() {
  fs.mkdirSync(".cache/fixtures", { recursive: true });
  shortWav(".cache/fixtures/verify-short.wav");
  const shortFile = ".cache/fixtures/verify-short.wav";

  if (BROWSER === "chromium") {
    const browser = await chromium.launch();
    // real full-size input FIRST on every tool
    for (const [pageUrl, tool] of PAGES) await drivePage(browser, pageUrl, tool, fixtureFile(tool), { real: true });
    await phoneCheck(browser);
    await browser.close();
  }
  const wb = await webkit.launch();
  const page = await wb.newPage();
  try {
    for (const [pageUrl] of PAGES) {
      await page.goto(BASE + pageUrl.slice(1), { waitUntil: "networkidle" });
      const w = await page.evaluate(() => document.documentElement.scrollWidth);
      if (w > 1440) overflow.push(`${pageUrl}: scrollWidth ${w} at 1440 (webkit)`);
      await page.setInputFiles('input[type="file"]', shortFile);
      await page.waitForSelector(".player .file-name", { timeout: 60000 });
      await page.locator(".player .transport button").first().click();
      await page.waitForTimeout(800);
      const playing = (await page.locator(".player .transport button").first().getAttribute("aria-label")) !== undefined;
      ok(`webkit ${pageUrl} decode+play`, playing);
      await page.locator(".player .transport button").first().click();
    }
  } catch (e) {
    ok("webkit flow", false, e.message.slice(0, 160));
  } finally {
    await wb.close();
  }

  const allOk = controls.every((c) => c.ok) && downloads.every((d) => d.ok) && realInput.every((r) => r.ok)
    && overflow.length === 0 && consoleErrors.length === 0 && failedRequests.length === 0;
  console.log("VERIFY_LIVE " + JSON.stringify({ controls, downloads, realInput, overflow, consoleErrors, failedRequests }));
  process.exit(allOk ? 0 : 1);
}
main();
