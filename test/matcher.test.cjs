"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../assets/matcher.js");
const Pg = require("../assets/programs.js");

const pesos = (s) => M.parsePesos(s);
const defTexts = () => Object.fromEntries(Pg.PARAMS.map((m) => [m.key, m.def]));
const base = {
  type: "retail", purpose: "wc", filipino: "yes", calamity: "no", rsbsa: "", pastDue: "no",
  bmbe: "no", bmbeUntil: "", woman: false, started: false, dti: true, mayor: true, brgy: false,
  city: "Iloilo City", today: "2026-12-29",
  amount: "150,000", assets: "800000", months: "24", need: "6", fsRate: "20", fsDays: "30"
};
const run = (over, params) => M.match(Object.assign({}, base, over), Object.assign(defTexts(), params || {}));
const by = (out, id) => out.results.find((r) => r.id === id);

// Mislead 1: a typed number read wrongly (trap 25).
test("amounts: commas only as well-formed thousands groups", () => {
  assert.equal(pesos("150,000"), 15000000n);
  assert.equal(pesos("1,50,000"), 15000000n);        // Indian grouping
  assert.equal(pesos("₱3,000,000.50"), 300000050n);
  assert.equal(pesos("1,5"), null);                  // decimal comma refused, not 15
  assert.equal(pesos("300,00"), null);               // misplaced group refused, not 30,000
  assert.equal(pesos("1,00,00"), null);
  assert.equal(pesos("12,34,567"), 123456700n);
  assert.equal(pesos("-5"), null);
  assert.equal(pesos("0.005"), 1n);                  // half up to the centavo
  assert.equal(pesos("0.004"), 0n);
  const out = run({ amount: "1,5" });
  assert.match(out.errors.join(" "), /“1,5” is not an amount/);
  assert.equal(out.results, undefined, "no ranking is shown on a bad amount");
});

test("required answers are refused loudly, never defaulted", () => {
  assert.match(run({ amount: "" }).errors.join(" "), /loan amount/);
  assert.match(run({ months: "" }).errors.join(" "), /months the business has been running/);
  assert.match(run({ months: "1.5" }).errors.join(" "), /whole number/);
  assert.match(run({ fsDays: "0" }).errors.join(" "), /5-6 cycle/);
  assert.match(run({ bmbe: "yes", bmbeUntil: "2026-02-30" }).errors.join(" "), /not a real date/);
  assert.match(run({}, { p3Rate: "2,5" }).errors.join(" "), /Highest charge/);
});

// Mislead 2: the true-cost gap overstated. Program cost is an upper bound, 5-6 cost a lower bound.
test("5-6 cost: every started cycle is charged; hand-worked figures", () => {
  // ₱150,000 for 6 months at 20% per 30-day cycle: 6 cycles × ₱30,000 = ₱180,000.
  let f = M.fiveSix(pesos("150000"), M.parseRate("20"), 30, 6);
  assert.equal(f.cycles, 6);
  assert.equal(f.cost, pesos("180000"));
  assert.equal(f.monthly, M.parseRate("20"));
  // 7 months = 210 days on a 60-day cycle: 4 started cycles, ₱120,000.
  f = M.fiveSix(pesos("150000"), M.parseRate("20"), 60, 7);
  assert.equal(f.cycles, 4);
  assert.equal(f.cost, pesos("120000"));
  assert.equal(f.monthly, M.parseRate("10"));
});

test("P3 cost is the 2.5% cap, flat on the full amount, and the gap matches a hand calculation", () => {
  const out = run({});
  const p3 = by(out, "p3");
  assert.equal(p3.cost.max, pesos("22500"));           // 150,000 × 2.5% × 6
  assert.equal(p3.cost.exact, false);
  assert.match(p3.cost.basis, /^At most/);
  assert.equal(out.fiveSix.cost, pesos("180000"));
  assert.equal(p3.gap, pesos("157500"));
});

test("SB Corp cost: fee only inside the interest-free year, fee + 1% flat after it", () => {
  let erf = by(run({ calamity: "yes", amount: "200000", need: "12" }), "erf");
  assert.equal(erf.cost.max, pesos("4000"));            // 2% fee
  assert.equal(erf.cost.exact, true);
  erf = by(run({ calamity: "yes", amount: "200000", need: "18" }), "erf");
  assert.equal(erf.cost.max, pesos("16000"));           // 4,000 + 200,000 × 1% × 6
  assert.equal(erf.cost.exact, false);
  assert.match(erf.cost.basis, /diminishing balance, so the real interest is lower/);
  const bef = by(run({ months: "6", amount: "1000000", need: "24" }), "bef");
  assert.equal(bef.cost.max, pesos("150000"));          // 3% = 30,000 + 1,000,000 × 1% × 12
});

test("rounding is half up to the centavo", () => {
  assert.equal(M.share(25n, M.parseRate("2")), 1n);     // ₱0.25 × 2% = 0.5 centavo -> 1
  assert.equal(M.share(24n, M.parseRate("2")), 0n);
  assert.equal(M.flat(100001n, M.parseRate("2.5"), 1), 2500n);
});

test("no gap is shown without a 5-6 cycle length or a need period", () => {
  let out = run({ fsDays: "" });
  assert.equal(out.fiveSix, null);
  assert.equal(by(out, "p3").gap, null);
  out = run({ need: "" });
  assert.equal(by(out, "p3").cost, null);
  assert.equal(by(out, "p3").gap, null);
});

// Mislead 3: "eligible" on terms nobody sourced, or on a figure in dispute.
test("programs with no sourced terms never reach Fits, and do not show a made-up cost", () => {
  const out = run({ type: "farm", purpose: "farm", rsbsa: "yes" });
  for (const id of ["lbp", "dbp", "acpc", "mfi", "rise"]) {
    assert.notEqual(by(out, id).status, "fits", id);
    assert.equal(by(out, id).cost, null, id + " has no rate, so no cost");
  }
  for (const m of Pg.PARAMS.filter((m) => !m.src)) assert.equal(m.def, "", m.key + " is unsourced, so it ships empty");
  for (const m of Pg.PARAMS.filter((m) => m.src)) assert.ok(m.date, m.key + " has a date beside its source");
  // a rate typed by the user is used, but labelled as theirs
  const lbp = by(run({}, { lbpMax: "500,000", lbpRate: "1.5" }), "lbp");
  assert.equal(lbp.status, "check");
  assert.equal(lbp.cost.max, pesos("13500"));            // 150,000 × 1.5% × 6
  assert.match(lbp.cost.basis, /Not a sourced rate/);
  assert.equal(by(run({ amount: "600000" }, { lbpMax: "500,000" }), "lbp").status, "no");
});

test("P3: above the older ₱200,000 figure is Check first; above ₱300,000 is out; at ₱300,000 exactly still in", () => {
  assert.equal(by(run({ amount: "200,000" }), "p3").status, "fits");
  assert.equal(by(run({ amount: "200,000.01" }), "p3").status, "check");
  assert.equal(by(run({ amount: "300,000" }), "p3").status, "check");
  const out = by(run({ amount: "300,000.01" }), "p3");
  assert.equal(out.status, "no");
  assert.match(out.checks.find((c) => c.ok === false).text, /stops at ₱300,000/);
});

test("P3 start-up rule: under 6 months needs training or a starter kit", () => {
  assert.equal(by(run({ months: "5" }), "p3").status, "check");
  assert.equal(by(run({ months: "5", started: true }), "p3").status, "fits");
  assert.equal(by(run({ months: "6" }), "p3").status, "fits");
});

test("a blank asset figure is never read as zero", () => {
  const out = run({ assets: "" });
  assert.equal(by(out, "p3").status, "check");
  assert.match(by(out, "p3").checks.map((c) => c.text).join(" "), /You left assets blank/);
  assert.equal(by(run({ assets: "15,000,000" }), "p3").status, "fits");     // inclusive
  assert.equal(by(run({ assets: "15,000,000.01" }), "p3").status, "no");
});

// Mislead 4: an expired or mistyped BMBE certificate counted as valid; today taken from the query.
test("BMBE certificate: valid-until date against today", () => {
  const P = M.defaultParams();
  const q = (until, today) => ({ bmbe: "yes", bmbeUntil: until, today: today || "2026-12-29" });
  assert.equal(M.bmbeState(q("2026-12-29"), P).valid, true);         // last day still valid
  assert.equal(M.bmbeState(q("2026-12-28"), P).kind, "expired");
  assert.equal(M.bmbeState(q("2027-01-20"), P).kind, "soon");
  assert.equal(M.bmbeState(q("2028-06-01"), P).kind, "ok");
  assert.equal(M.bmbeState(q("2030-01-01"), P).kind, "toolong");
  assert.equal(M.bmbeState(q("2030-01-01"), P).valid, false);
  assert.equal(M.bmbeState(q(""), P).kind, "nodate");
  assert.equal(M.bmbeState(q("2027-06-01", "2027-07-01"), P).kind, "expired"); // same cert, a later day
});

test("SB Corp papers: expired BMBE does not count; above ₱100,000 barangay papers do not do", () => {
  const papers = (o) => by(run(Object.assign({ calamity: "yes", mayor: false }, o)), "erf").checks.find((c) => /BMBE|permit/.test(c.text));
  assert.equal(papers({ bmbe: "yes", bmbeUntil: "2027-08-01" }).ok, true);
  assert.equal(papers({ bmbe: "yes", bmbeUntil: "2026-08-01" }).ok, null);
  assert.match(papers({ brgy: true, amount: "150,000" }).text, /Above ₱100,000/);
  assert.match(papers({ brgy: true, amount: "100,000" }).text, /barangay permits/);
  assert.equal(papers({ mayor: true }).ok, true);
});

test("BMBE advice: land is outside the test, licensed professionals are excluded, limit inclusive", () => {
  assert.match(run({ assets: "3,000,000" }).bmbe.text, /within the ₱3,000,000 BMBE limit/);
  assert.match(run({ assets: "3,000,000.01" }).bmbe.text, /over the ₱3,000,000 BMBE limit/);
  assert.match(run({ type: "professional", assets: "500000" }).bmbe.text, /excludes services by licensed professionals/);
  assert.match(run({ bmbe: "yes", bmbeUntil: "2026-01-01" }).bmbe.text, /ran out on 1 January 2026/);
});

// Mislead 5: an empty or all-negative answer reading as "nothing for you"; a reason hidden.
test("every ruled-out program names the failed condition, and something is always left to try", () => {
  const out = run({ amount: "50,000,000", assets: "200,000,000", filipino: "no" });
  for (const r of out.results.filter((r) => r.status === "no")) assert.ok(r.checks.some((c) => c.ok === false && c.text.length > 10), r.id);
  assert.ok(out.best, "a lender to ask remains");
  assert.deepEqual(out.results.filter((r) => r.status !== "no").map((r) => r.id), ["lbp", "dbp", "mfi"]); // limits unknown: ask, never "fits"
  assert.equal(out.counts.fits, 0);
});

test("ranking: fits first, then cheapest, then the fixed order", () => {
  const out = run({ calamity: "yes", woman: true, need: "12" });
  const order = out.results.map((r) => r.status);
  assert.deepEqual(order, [...order].sort((a, b) => ({ fits: 0, check: 1, no: 2 })[a] - ({ fits: 0, check: 1, no: 2 })[b]));
  // inside the interest-free year the SB Corp fee (₱3,000) is below P3's cap (₱45,000)
  assert.equal(out.results[0].id, "erf");
  assert.equal(by(out, "erf").status, "fits");
  assert.equal(out.bestPriced.id, "erf");
  // a cheaper program that only "checks first" does not set the headline when one fits
  const mixed = run({ calamity: "yes", mayor: false, brgy: true, amount: "80,000", need: "10", fsDays: "40" });
  assert.equal(by(mixed, "p3").status, "fits");
  assert.equal(by(mixed, "erf").status, "check");
  assert.equal(mixed.bestPriced.id, "p3");
  assert.equal(mixed.bestPriced.gap, pesos("108000"));   // 128,000 (8 cycles) − 20,000
  assert.deepEqual(out.results.map((r) => r.rank), out.results.map((_, i) => i + 1));
});

test("farm credit only for farming, and asks for RSBSA first", () => {
  assert.equal(by(run({}), "acpc").status, "no");
  const a = by(run({ type: "farm", rsbsa: "no" }), "acpc");
  assert.equal(a.status, "check");
  assert.match(a.checks.map((c) => c.text).join(" "), /Municipal or City Agriculture Office/);
});

test("checklist covers only programs still in play, and follows the ₱100,000 paper rule", () => {
  let out = run({ calamity: "no", woman: false, months: "24" });
  assert.ok(!out.checklist.some((d) => d.id === "calamity"), "ERF is out, so its paper is not asked");
  out = run({ calamity: "yes", amount: "80,000" });
  assert.match(out.checklist.find((d) => d.id === "sbPermit").text, /^Barangay permits/);
  assert.ok(out.checklist.find((d) => d.id === "disclosure").for.length >= 3);
});

test("changing a sourced figure is reported", () => {
  const out = run({}, { p3Max: "500,000" });
  assert.match(out.changed.join(" "), /Largest P3 loan per borrower \(source says 300,000\)/);
  assert.deepEqual(run({}).changed, []);
});

test("every default term round-trips through its edit text", () => {
  const P = M.defaultParams();
  for (const m of Pg.PARAMS) assert.equal(M.parseParam(m.key, M.paramString(m, P[m.key])), P[m.key], m.key);
});

// Review (MSME-671): bugs found by the reviewer, each pinned by a test.
test("review: when every program is ruled out the headline says so (the page used to throw and keep the old result)", () => {
  const out = run({ amount: "5,000,000" }, { riseMax: "1,000,000", lbpMax: "2,000,000", dbpMax: "3,000,000", mfiMax: "150,000" });
  assert.deepEqual(out.errors, []);
  assert.equal(out.counts.fits + out.counts.check, 0);
  assert.equal(out.best, null);
  assert.match(out.lead.k, /Nothing fits/);
  assert.match(out.lead.sub, /condition that rules it out/);
  const ok = run({});
  assert.equal(ok.lead.k, "Start with");
  assert.equal(ok.lead.v, ok.best.short);
});

test("review: BEF asks for a mayor's permit, so a BMBE certificate or barangay papers alone do not make it fit", () => {
  const noMayor = run({ months: "6", mayor: false, brgy: true, bmbe: "yes", bmbeUntil: "2027-08-01", amount: "80,000" });
  const bef = by(noMayor, "bef");
  assert.equal(bef.status, "check");
  assert.match(bef.checks.find((c) => c.ok === null).text, /mayor's permit/);
  assert.equal(by(noMayor, "erf").checks.find((c) => /BMBE/.test(c.text)).ok, true, "ERF still takes the BMBE certificate");
  const paper = noMayor.checklist.find((d) => d.for.includes("SB Corp BEF") && /permit/i.test(d.text));
  assert.match(paper.text, /^Mayor's permit/);
  assert.equal(by(run({ months: "6", mayor: true }), "bef").status, "fits");
});

test("review: WEF's section states no Filipino-ownership rule, so it is a question, not a rule-out", () => {
  const out = run({ woman: true, filipino: "no", amount: "80,000" });
  assert.equal(by(out, "wef").status, "check");
  assert.match(by(out, "wef").checks.find((c) => /Filipino/.test(c.text)).text, /does not state/);
  assert.equal(by(out, "erf").status, "no", "ERF states the rule, so it still rules out");
});
