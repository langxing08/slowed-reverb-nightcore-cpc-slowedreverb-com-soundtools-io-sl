// Copies the LAME 3.100 SIMD WebAssembly build that @mediabunny/mp3-encoder's
// worker runs into public/mp3/lame.esm.js, so lib/audio/engine.ts can run the
// same encoder on the main thread (the site serves it from its own origin at
// /mp3/lame.esm.js). Read from the installed package every build, so the
// bytes stay version-locked to the dependency. The package ships the module
// as CommonJS (`exports.default`); the browser needs an ES module, so it is
// wrapped in its own CJS context and re-exported as default.
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";

const src = join(process.cwd(), "node_modules/@mediabunny/mp3-encoder/dist/modules/build/lame.js");
const dest = join(process.cwd(), "public/mp3/lame.esm.js");

const cjs = readFileSync(src, "utf8");
const esm =
  "var module = { exports: {} };\nvar exports = module.exports;\n" +
  cjs +
  "\nexport default module.exports.default !== undefined ? module.exports.default : module.exports;\n";
const esmHash = createHash("sha256").update(esm).digest("hex");
const prev = statSync(dest, { throwIfNoEntry: false });
if (prev && createHash("sha256").update(readFileSync(dest)).digest("hex") === esmHash) {
  console.log("mp3 lame.esm.js up to date");
  process.exit(0);
}
mkdirSync(dirname(dest), { recursive: true });
writeFileSync(dest, esm);
console.log(`wrote LAME wasm module -> public/mp3/lame.esm.js (${esm.length} bytes, sha256 ${esmHash})`);
