// Offline checkout harness (.shipsite/plan/offline-checkout.json contract).
// Runs the site's own backend/pay.mjs startCheckout mapping with a mock
// provider and a stub D1 binding — no network, no credentials, no real
// payment. Asserts the exact plan → product/period/amount mapping and that
// unknown plans, wrong periods and missing prices are rejected. Missing
// sandbox bindings are reported at the end, separately.
import { readFileSync } from "node:fs";
import { handlePayApi } from "../backend/pay.mjs";

const contract = JSON.parse(
  readFileSync(new URL("../.shipsite/plan/offline-checkout.json", import.meta.url), "utf8"),
);

const TEST_ORIGIN = "https://preview.localhost.test";
const BASE_VARS = {
  SHIPSITE_ENVIRONMENT: "preview",
  NEXT_PUBLIC_SITE_URL: TEST_ORIGIN,
  SHIPSITE_PROJECT_ID: "prj_test",
  WAFFO_STORE_ID: "STO_test",
  PAYMENT_PROVIDER: "waffo",
  PAYMENT_TEST_MERCHANT_ID: "mch_test",
  PAYMENT_TEST_PRIVATE_KEY: "test-only-key",
  WAFFO_PRODUCT_PRO: "PROD_test_monthly",
  WAFFO_PRODUCT_PRO_ANNUAL: "PROD_test_annual",
};

let captured;
const stubDb = () => ({
  prepare() {
    return { bind: () => ({ first: async () => null, run: async () => {} }) };
  },
  async batch(statements) {
    captured.push({ batch: statements.length });
    return statements.map(() => ({ success: true }));
  },
});

const mockProvider = {
  checkout: {
    anonymous: {
      async create(req) {
        captured.push({ create: req });
        return { sessionId: "sess_test_1", checkoutUrl: "https://pay.provider.test/hosted/sess_test_1" };
      },
    },
  },
};

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function checkout(plan, extraVars = {}) {
  captured = [];
  const env = {
    ...BASE_VARS,
    ...extraVars,
    DB: stubDb(),
    __offlinePayProvider: mockProvider,
  };
  const res = await handlePayApi(
    new Request(`${TEST_ORIGIN}/api/pay/checkout?plan=${plan}`),
    env,
    new URL(`${TEST_ORIGIN}/api/pay/checkout?plan=${plan}`),
  );
  return { res, captured };
}

// 1. Exact mapping: each contract plan charges its own product, period and amount.
const contractPlans = contract.plans || [];
for (const p of contractPlans) {
  const planId = p.planId;
  const { res, captured } = await checkout(planId);
  const req = captured.find((c) => c.create)?.create;
  const batched = captured.filter((c) => c.batch).length === 1; // order + event inserts together
  const productVar = planId === "pro" ? "WAFFO_PRODUCT_PRO" : "WAFFO_PRODUCT_PRO_ANNUAL";
  const ok =
    res.status === 302 &&
    !!req &&
    batched &&
    req.productId === BASE_VARS[productVar] &&
    req.metadata?.shipsite_project_id === BASE_VARS.SHIPSITE_PROJECT_ID &&
    req.metadata?.shipsite_tier_id === "pro" &&
    req.metadata?.shipsite_period === (p.interval === "month" ? "monthly" : "annual") &&
    p.amountUsd === (planId === "pro" ? 4 : 40);
  check(
    `mapping ${planId} → ${p.amountUsd} USD / ${p.interval}`,
    ok,
    `status ${res.status}, product ${req ? req.productId : "none"}, period ${req ? req.metadata.shipsite_period : "none"}`,
  );
}

// 2. Rejections, per the contract's reject list.
const wrongInterval = contractPlans[0] ? `${contractPlans[0].planId}-weekly` : "pro-weekly";
{
  const { res } = await checkout(wrongInterval);
  check(`reject wrong period (${wrongInterval})`, res.status === 404, `status ${res.status}`);
}
{
  const { res } = await checkout("totally-unknown");
  check("reject unknown plan", res.status === 404, `status ${res.status}`);
}
{
  const { res } = await checkout("pro", { WAFFO_PRODUCT_PRO: "" });
  check("reject missing price", res.status === 503, `status ${res.status}`);
}
{
  const { res } = await checkout("pro", {
    PAYMENT_TEST_MERCHANT_ID: "",
    PAYMENT_TEST_PRIVATE_KEY: "",
  });
  check("reject missing sandbox binding", res.status === 503, `status ${res.status}`);
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
