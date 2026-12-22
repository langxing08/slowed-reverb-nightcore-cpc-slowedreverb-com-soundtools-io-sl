// Server-only trial_task settlement (platform measurement contract).
//
// One trial_task row per logical job, written by the Worker itself into the
// existing shipsite_events table at the job's final settlement:
//   id     = "evs_" + first 16 lowercase hex of SHA-256 over the UTF-8 JSON
//            array ["trial_task", projectId, stableJobId]  (INSERT OR IGNORE,
//            so a replay of the same job settles once)
//   props  = { access, outcome, cost_micros, allowance, hit, covered_from }
//
// Field rules (unknowns stay null, nothing inferred from lane, page copy,
// price or the current plan):
//   access       "free" | "paid" — from the entitlement actually reserved,
//                packs included; never from the page a visitor came from.
//   outcome      "ok" only when the delivery was usable; "error" otherwise.
//   cost_micros  the actual total cost in USD millionths, retries included.
//   allowance    the free tier's per-30-day limit; null when none exists.
//   hit          1 once per account when it reaches that limit, else 0.
//   covered_from ISO timestamp only when measurement has been continuous and
//                complete under this policy since then; otherwise null.
//
// Browsers may never write this event: "trial_task" is in the
// SERVER_ONLY_EVENTS set in backend/site.mjs, which refuses it with 400.
// This site renders audio entirely on the visitor's device, so today there is
// no server-side job whose settlement carries reliable evidence; the module
// exists so any server-side settlement writes exactly this shape, and no row
// is invented from a browser's word alone.
import { sha256Hex } from "./util.mjs";

const NAME = "trial_task";

export function trialTaskEventId(projectId, stableJobId) {
  return sha256Hex(JSON.stringify([NAME, projectId, stableJobId])).then((hex) => "evs_" + hex.slice(0, 16));
}

function accessValue(access) {
  return access === "free" || access === "paid" ? access : null;
}

function microsValue(costMicros) {
  if (typeof costMicros !== "number" || !Number.isFinite(costMicros) || costMicros < 0) return null;
  return Math.round(costMicros);
}

function isoOrNull(value) {
  return typeof value === "string" && value && !Number.isNaN(Date.parse(value)) ? value : null;
}

/**
 * Settle one logical job as a trial_task row. Returns { ok, id, recorded }.
 * Never throws for a settlement problem: a missing project binding or an
 * unusable job id is reported, and the caller logs it — a row is only ever
 * written from server-held facts.
 */
export async function settleTrialTask(env, job) {
  const projectId = typeof env?.SHIPSITE_PROJECT_ID === "string" ? env.SHIPSITE_PROJECT_ID.trim() : "";
  if (!projectId) return { ok: false, reason: "project_missing" };
  const stableJobId = typeof job?.stableJobId === "string" ? job.stableJobId.trim() : "";
  if (!stableJobId) return { ok: false, reason: "job_id_missing" };
  if (!env?.DB) return { ok: false, reason: "db_unavailable" };

  const usable = job.delivered === true && job.ok !== false;
  const props = {
    access: accessValue(job.access),
    outcome: usable ? "ok" : "error",
    cost_micros: microsValue(job.costMicros),
    allowance: microsValue(job.allowance),
    hit: job.hit === 1 ? 1 : 0,
    covered_from: isoOrNull(job.coveredFrom),
  };
  const id = await trialTaskEventId(projectId, stableJobId);
  const now = isoOrNull(job.settledAt) || new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO shipsite_events (id, name, path, props, occurred_at)
     VALUES (?1, 'trial_task', NULL, ?2, ?3)
     ON CONFLICT (id) DO NOTHING`,
  )
    .bind(id, JSON.stringify(props), now)
    .run();
  return { ok: true, id, recorded: true };
}
