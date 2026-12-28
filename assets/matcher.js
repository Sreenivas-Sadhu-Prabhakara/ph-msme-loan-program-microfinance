/* PH MSME loan-program matcher — pure logic, no DOM, no network.
   Money is BigInt centavos (1/100 peso). Rates are BigInt per cent with 4 decimals
   (2.5% = 25000n). No binary float touches money. Rounding: half up, to the centavo.
   Browser global (window.Matcher) or CommonJS. */
(function (root) {
  "use strict";
  var Pg = (typeof module === "object" && module.exports) ? require("./programs.js") : root.Programs;

  var RS = 10000n;        // rate scale: 4 decimals of a per cent
  var PCT = 100n * RS;    // 100% in rate units
  var DAYS_PER_MONTH = 30; // a month of need is counted as 30 days against a 5-6 cycle

  // ---- parsing --------------------------------------------------------------------------
  // Non-negative decimal string -> BigInt scaled by 10^dp. "" -> 0n, bad -> null.
  // A comma is read only as a thousands separator, 100,000 or the Indian 1,00,000;
  // "1,5", "300,00" or "1,00,00" are refused, never read as 15, 30000 or 10000.
  function parseScaled(text, dp) {
    var t = String(text == null ? "" : text).trim().replace(/^₱\s*/, "");
    if (t === "") return 0n;
    var m = /^([\d,]*)(?:\.(\d*))?$/.exec(t);
    if (!m) return null;
    var whole = m[1];
    if (whole.indexOf(",") >= 0) {
      if (!/^\d{1,3}(,\d{3})+$/.test(whole) && !/^\d{1,2}(,\d{2})*,\d{3}$/.test(whole)) return null;
      whole = whole.replace(/,/g, "");
    }
    if (whole === "" && !m[2]) return null;
    var frac = m[2] || "";
    var v = BigInt((whole || "0") + (frac + "0".repeat(dp)).slice(0, dp));
    if (frac.length > dp && frac.charCodeAt(dp) >= 53) v += 1n; // next digit 5..9: half up
    return v;
  }
  function parsePesos(t) { return parseScaled(t, 2); }
  function parseRate(t) { return parseScaled(t, 4); }
  function parseCount(t) { // whole number; "" -> null (not given); bad -> NaN
    var s = String(t == null ? "" : t).trim();
    if (s === "") return null;
    return /^\d{1,5}$/.test(s) ? Number(s) : NaN;
  }
  function blank(t) { return String(t == null ? "" : t).trim() === ""; }

  function divRound(n, d) { return (2n * n + d) / (2n * d); } // n >= 0, d > 0

  // ---- formatting -----------------------------------------------------------------------
  function group3(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function formatPesos(c) {
    if (c === null || c === undefined) return "—";
    var neg = c < 0n, a = neg ? -c : c, w = a / 100n, f = a % 100n;
    return (neg ? "−" : "") + "₱" + group3(w.toString()) + (f ? "." + f.toString().padStart(2, "0") : "");
  }
  function formatRate(r) {
    var w = r / RS, f = (r % RS).toString().padStart(4, "0").replace(/0+$/, "");
    return w.toString() + (f ? "." + f : "") + "%";
  }
  function paramString(meta, v) {
    if (v === null) return "";
    if (meta.unit === "peso") return formatPesos(v).replace("₱", "");
    if (meta.unit === "pct") return formatRate(v).replace("%", "");
    return String(v);
  }

  // ---- parameters -----------------------------------------------------------------------
  var META = {};
  Pg.PARAMS.forEach(function (m) { META[m.key] = m; });
  // text -> value; "" -> null (not set), invalid -> undefined
  function parseParam(key, text) {
    var m = META[key];
    if (blank(text)) return null;
    if (m.unit === "peso") { var p = parsePesos(text); return p === null ? undefined : p; }
    if (m.unit === "pct") { var r = parseRate(text); return r === null || r > PCT ? undefined : r; }
    var n = parseCount(text); return Number.isNaN(n) ? undefined : n;
  }
  function defaultParams() {
    var o = {};
    Pg.PARAMS.forEach(function (m) { o[m.key] = parseParam(m.key, m.def); });
    return o;
  }
  // Which sourced defaults the user changed, and which terms are bad text.
  function paramIssues(texts) {
    var changed = [], invalid = [];
    Pg.PARAMS.forEach(function (m) {
      var v = parseParam(m.key, texts[m.key]);
      if (v === undefined) invalid.push(m.label);
      else if (m.src && v !== parseParam(m.key, m.def)) changed.push(m.label + " (source says " + (m.def || "nothing") + ")");
    });
    return { changed: changed, invalid: invalid };
  }

  // ---- money arithmetic -----------------------------------------------------------------
  function share(amount, rate) { return divRound(amount * rate, PCT); }             // amount × rate%
  function flat(amount, rate, months) { return divRound(amount * rate * BigInt(months), PCT); }
  function fiveSix(amount, rate, cycleDays, needMonths) {
    var cycles = Math.ceil((needMonths * DAYS_PER_MONTH) / cycleDays); // every started cycle is charged in full
    return { cycles: cycles, cost: divRound(amount * rate * BigInt(cycles), PCT), monthly: divRound(rate * BigInt(DAYS_PER_MONTH), BigInt(cycleDays)) };
  }

  // ---- dates ----------------------------------------------------------------------------
  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null;
  }
  function daysBetween(a, b) { return Math.round((b - a) / 86400000); }
  function longDate(d) {
    return d.getUTCDate() + " " + ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][d.getUTCMonth()] + " " + d.getUTCFullYear();
  }
  // BMBE certificate state on `today`, from the valid-until date printed on it.
  function bmbeState(q, P) {
    if (q.bmbe !== "yes") return { valid: false, kind: "none" };
    var until = parseDate(q.bmbeUntil), today = parseDate(q.today);
    if (!until) return { valid: false, kind: "nodate" };
    var left = daysBetween(today, until);
    if (left < 0) return { valid: false, kind: "expired", until: until };
    var maxDays = Math.ceil((P.bmbeMonths || 24) * 30.5) + 1;
    if (left > maxDays) return { valid: false, kind: "toolong", until: until }; // likely a typo: not counted until fixed
    return { valid: true, kind: left <= 60 ? "soon" : "ok", until: until, left: left };
  }

  // ---- the query ------------------------------------------------------------------------
  var TYPES = { retail: 1, food: 1, making: 1, services: 1, professional: 1, farm: 1 };
  var PURPOSES = { wc: 1, equip: 1, farm: 1, other: 1 };
  var TRI = { yes: 1, no: 1, "": 1 };
  // Raw form strings -> typed query, or a list of plain-language errors.
  function readQuery(f) {
    var e = [], q = {};
    q.type = f.type; q.purpose = f.purpose;
    if (!TYPES[q.type]) e.push("Pick what kind of business it is.");
    if (!PURPOSES[q.purpose]) e.push("Pick what the loan is for.");
    ["filipino", "calamity", "rsbsa", "pastDue"].forEach(function (k) { q[k] = f[k] || ""; if (!TRI[q[k]]) e.push("Unknown answer for " + k + "."); });
    q.bmbe = f.bmbe === "yes" ? "yes" : "no";
    q.bmbeUntil = q.bmbe === "yes" ? (f.bmbeUntil || "") : "";
    if (q.bmbeUntil && !parseDate(q.bmbeUntil)) e.push("The BMBE valid-until date is not a real date.");
    q.woman = !!f.woman; q.started = !!f.started; q.dti = !!f.dti; q.mayor = !!f.mayor; q.brgy = !!f.brgy;
    q.city = String(f.city || "").trim().slice(0, 80);
    q.today = f.today;
    if (!parseDate(q.today)) e.push("Today's date is missing.");

    q.amount = parsePesos(f.amount);
    if (blank(f.amount)) e.push("Type the loan amount you need.");
    else if (q.amount === null) e.push("“" + f.amount + "” is not an amount. Type pesos like 150000 or 150,000.");
    else if (q.amount < 100n) e.push("The loan amount must be at least ₱1.");
    q.assets = blank(f.assets) ? null : parsePesos(f.assets);
    if (q.assets === null && !blank(f.assets)) e.push("“" + f.assets + "” is not an amount for the assets.");
    q.months = parseCount(f.months);
    if (q.months === null) e.push("Type how many months the business has been running (0 if not started).");
    else if (Number.isNaN(q.months)) e.push("“" + f.months + "” is not a whole number of months.");
    q.need = parseCount(f.need);
    if (Number.isNaN(q.need) || q.need === 0 || q.need > 120) e.push("Months you need the money: a whole number from 1 to 120, or leave it blank.");
    q.fsRate = parseRate(f.fsRate);
    if (q.fsRate === null || q.fsRate === 0n || q.fsRate > PCT) e.push("The 5-6 charge per cycle must be a per cent above 0 and at most 100.");
    q.fsDays = parseCount(f.fsDays);
    if (Number.isNaN(q.fsDays) || q.fsDays === 0 || q.fsDays > 3650) e.push("The 5-6 cycle must be a whole number of days from 1 to 3650, or blank.");
    return { q: q, errors: e };
  }

  // ---- rules ----------------------------------------------------------------------------
  function ck(ok, text) { return { ok: ok, text: text }; }
  function inRange(q, min, max, short) {
    if (max === null) return ck(null, "The largest " + short + " loan is not known to this tool. Ask the lender, then type it under Program terms.");
    if (min !== null && q.amount < min) return ck(false, short + " starts at " + formatPesos(min) + "; you asked for " + formatPesos(q.amount) + ".");
    if (q.amount > max) return ck(false, short + " stops at " + formatPesos(max) + "; you asked for " + formatPesos(q.amount) + ".");
    return ck(true, formatPesos(q.amount) + " is within " + (min !== null ? formatPesos(min) + " to " : "the limit of ") + formatPesos(max) + ".");
  }
  function assetCheck(q, max, short) {
    if (max === null) return ck(null, "Asset limit for " + short + " not set.");
    if (q.assets === null) return ck(null, short + " takes businesses with assets (excluding land) of " + formatPesos(max) + " or less. You left assets blank.");
    return q.assets <= max ? ck(true, "Assets " + formatPesos(q.assets) + " are within the " + formatPesos(max) + " limit (land excluded).")
      : ck(false, "Assets " + formatPesos(q.assets) + " are over the " + formatPesos(max) + " limit for " + short + ".");
  }
  function filipinoCheck(q) {
    return q.filipino === "yes" ? ck(true, "Filipino-owned.")
      : q.filipino === "no" ? ck(false, "Must be Filipino-owned: fully for a sole proprietor or partnership, at least 60% for a corporation.")
      : ck(null, "Must be Filipino-owned (fully, or at least 60% for a corporation). You did not say.");
  }
  function trackCheck(q, need, short) {
    return q.months >= need ? ck(true, q.months + " months in operation meets the " + need + "-month track record.")
      : ck(false, short + " needs at least " + need + " months in operation; you have " + q.months + ".");
  }
  function sbPapers(q, P, bm) {
    if (bm.valid) return ck(true, "Valid BMBE certificate.");
    if (q.mayor) return ck(true, "Valid mayor's permit.");
    var lim = P.sbPapers;
    if (lim !== null && q.amount <= lim) return ck(null, q.brgy
      ? "At " + formatPesos(q.amount) + ", barangay permits for last year and this year plus a barangay certification of at least a year in operation also do: have them ready."
      : "Get a mayor's permit, a BMBE certificate, or barangay permits for last year and this year with a barangay certification of a year in operation.");
    return ck(null, "Above " + formatPesos(lim) + " SB Corp asks for a valid BMBE certificate or a valid mayor's permit. Get one first.");
  }
  // BEF's own checklist (charter pp. 32-33) asks for a mayor's permit, with no BMBE or barangay alternative.
  function befPapers(q) {
    return q.mayor ? ck(true, "Valid mayor's permit.")
      : ck(null, "BEF asks for a mayor's permit (PEZA registration for a PEZA locator). Get one first.");
  }
  function pastDueCheck(q) {
    return q.pastDue === "no" ? ck(true, "No past-due loan, as you said.")
      : q.pastDue === "yes" ? ck(null, "SB Corp turns down borrowers with a past-due SB Corp loan or an unresolved major negative credit finding. Settle it first.")
      : ck(null, "SB Corp turns down borrowers with a past-due SB Corp loan or unresolved bad credit findings. You did not say.");
  }
  function termCheck(q, P) {
    if (q.need === null || P.sbTerm === null || q.need <= P.sbTerm) return null;
    return ck(null, "You need the money for " + q.need + " months; SB Corp terms run up to " + P.sbTerm + " months.");
  }
  function userSetNote(short) {
    return ck(null, "This tool has no sourced terms for " + short + ". Anything shown is what you typed under Program terms: confirm it with the lender.");
  }
  function bizReg(q) {
    return q.dti || q.mayor || q.brgy ? ck(true, "You have a business registration or permit.")
      : ck(null, "Get one first: DTI business name registration, a mayor's permit or a barangay business permit.");
  }

  // Each returns { checks, cost, facts }.
  var RULES = {
    p3: function (q, P) {
      var c = [];
      if (P.p3Max === null) c.push(ck(null, "Largest P3 loan not set."));
      else if (q.amount > P.p3Max) c.push(ck(false, "P3 stops at " + formatPesos(P.p3Max) + " per borrower; you asked for " + formatPesos(q.amount) + "."));
      else if (P.p3OldMax !== null && q.amount > P.p3OldMax) c.push(ck(null, formatPesos(q.amount) + " is within SB Corp's " + formatPesos(P.p3Max) + ", but above the " + formatPesos(P.p3OldMax) + " one 2026 guide still gives. Confirm with the lender."));
      else c.push(ck(true, formatPesos(q.amount) + " is within the " + formatPesos(P.p3Max) + " P3 limit."));
      c.push(assetCheck(q, P.p3Assets, "P3"));
      if (P.p3Months === null) c.push(ck(null, "P3 track record not set."));
      else if (q.months < P.p3Months) c.push(q.started
        ? ck(true, "Under " + P.p3Months + " months, but you got training or a starter kit, which P3 accepts for a start-up.")
        : ck(null, "Under " + P.p3Months + " months: P3 takes a start-up only with training or a starter kit from the lender, the LGU or a government agency. Ask the lender."));
      else c.push(ck(true, q.months + " months in operation meets the " + P.p3Months + "-month track record."));
      c.push(bizReg(q));
      c.push(filipinoCheck(q));
      return { checks: c, cost: q.need === null || P.p3Rate === null ? null : { max: flat(q.amount, P.p3Rate, q.need), exact: false,
        basis: "At most: the " + formatRate(P.p3Rate) + "-a-month all-in cap on the full amount for " + q.need + " months. The real charge can be lower. Savings, CBU and insurance deducted are on top." },
        facts: [["Limit", P.p3Max === null ? "not set" : "up to " + formatPesos(P.p3Max)], ["Charge", P.p3Rate === null ? "not set" : "at most " + formatRate(P.p3Rate) + " a month, all-in"]] };
    },
    erf: function (q, P, bm) { return sb(q, P, bm, "erf", "ERF", [P.erfMin, P.erfMax, P.erfFee], function (c) {
      c.unshift(q.calamity === "yes" ? ck(true, "The business is in an area hit by a calamity.")
        : q.calamity === "no" ? ck(false, "ERF is only for businesses hit by a natural or man-made calamity.")
        : ck(null, "ERF is only for businesses hit by a calamity. You did not say."));
    }); },
    wef: function (q, P, bm) { return sb(q, P, bm, "wef", "WEF", [P.wefMin, P.wefMax, P.wefFee], function (c) {
      // the charter's WEF section states no Filipino-ownership rule: ask, never rule out on it
      if (q.filipino === "no") c[2] = ck(null, "The WEF section of SB Corp's charter does not state a Filipino-ownership rule, though SB Corp's other loans have one. Ask SB Corp.");
      c.unshift(q.woman ? ck(true, "Woman-owned business.") : ck(false, "WEF is only for women-owned businesses."));
      if (P.wefMonths !== null) c.splice(1, 0, trackCheck(q, P.wefMonths, "WEF"));
    }); },
    bef: function (q, P, bm) { return sb(q, P, bm, "bef", "BEF", [P.befMin, P.befMax, P.befFee], function (c) {
      c.unshift(q.months < 12 ? ck(true, "Under a year in operation, which BEF is mainly for.")
        : ck(null, "Running a year or more: SB Corp considers BEF for extra working capital case by case, or if you add a new product or service line."));
    }, [["Share of project", "SB Corp lends up to 80% of the project cost in your business plan; you put in the rest"]]); },
    rise: function (q, P, bm) {
      var c = [inRange(q, null, P.riseMax, "RISE UP")];
      if (P.riseMonths !== null) c.push(trackCheck(q, P.riseMonths, "RISE UP"));
      c.push(assetCheck(q, P.sbAssets, "SB Corp"), filipinoCheck(q), sbPapers(q, P, bm), pastDueCheck(q));
      var t = termCheck(q, P); if (t) c.push(t);
      if (P.riseMax === null || P.riseRate === null) c.push(userSetNote("the RISE UP micro limit and rate"));
      return { checks: c, cost: userCost(q, P.riseRate, "RISE UP"), facts: [["Limit", P.riseMax === null ? "not set — ask SB Corp" : "up to " + formatPesos(P.riseMax) + " (set by you)"], ["Charge", P.riseRate === null ? "not set — ask SB Corp" : formatRate(P.riseRate) + " a month (set by you)"]] };
    },
    lbp: function (q, P, bm) { return gfi(q, P, bm, P.lbpMax, P.lbpRate, "LANDBANK"); },
    dbp: function (q, P, bm) { return gfi(q, P, bm, P.dbpMax, P.dbpRate, "DBP"); },
    acpc: function (q, P) {
      var c = [];
      c.push(q.type === "farm" || q.purpose === "farm" ? ck(true, "Farming or fishing.") : ck(false, "ACPC credit is for farming, fishing and agri-fishery enterprises."));
      c.push(q.rsbsa === "yes" ? ck(true, "Registered in the RSBSA.")
        : ck(null, "ACPC loans ask for RSBSA registration. Enrol first at your Municipal or City Agriculture Office" + (q.rsbsa === "no" ? "." : " (you did not say whether you are).")));
      c.push(inRange(q, null, P.acpcMax, "ACPC"));
      c.push(userSetNote("ACPC farm credit"));
      return { checks: c, cost: userCost(q, P.acpcRate, "ACPC"), facts: userFacts(P.acpcMax, P.acpcRate) };
    },
    mfi: function (q, P) {
      var c = [inRange(q, null, P.mfiMax, "the lender's"), bizReg(q), userSetNote("microfinance lenders' own loans")];
      return { checks: c, cost: userCost(q, P.mfiRate, "the lender"), facts: userFacts(P.mfiMax, P.mfiRate) };
    }
  };
  function sb(q, P, bm, id, short, t, extra, moreFacts) {
    var c = [inRange(q, t[0], t[1], short), assetCheck(q, P.sbAssets, "SB Corp"), filipinoCheck(q), id === "bef" ? befPapers(q) : sbPapers(q, P, bm), pastDueCheck(q)];
    var term = termCheck(q, P); if (term) c.push(term);
    extra(c);
    var cost = null;
    if (q.need !== null && t[2] !== null && P.sbRate !== null && P.sbFree !== null) {
      var fee = share(q.amount, t[2]), paid = Math.max(0, q.need - P.sbFree);
      cost = { max: fee + flat(q.amount, P.sbRate, paid), exact: paid === 0,
        basis: paid === 0 ? "The " + formatRate(t[2]) + " processing fee only: the first " + P.sbFree + " months are interest-free. Documentary stamp tax is extra."
          : "At most: the " + formatRate(t[2]) + " fee plus " + formatRate(P.sbRate) + " a month on the full amount for the " + paid + " months after the " + P.sbFree + " interest-free months. SB Corp charges it on the diminishing balance, so the real interest is lower. Documentary stamp tax is extra." };
    }
    var facts = [["Limit", formatPesos(t[0]) + " to " + formatPesos(t[1])],
      ["Charge", "0% for the first " + P.sbFree + " months, then " + formatRate(P.sbRate) + " a month on the diminishing balance; " + formatRate(t[2]) + " one-time fee"]];
    return { checks: c, cost: cost, facts: facts.concat(moreFacts || []) };
  }
  function gfi(q, P, bm, max, rate, short) {
    var c = [inRange(q, null, max, short), bizReg(q)];
    if (bm.valid) c.push(ck(true, "You hold a valid BMBE certificate: ask " + short + " for its BMBE credit window (RA 9178 section 9)."));
    c.push(userSetNote(short));
    return { checks: c, cost: userCost(q, rate, short), facts: userFacts(max, rate) };
  }
  function userCost(q, rate, short) {
    if (q.need === null || rate === null) return null;
    return { max: flat(q.amount, rate, q.need), exact: false, basis: "Flat on the full amount at the " + formatRate(rate) + " a month you typed for " + short + ", for " + q.need + " months. Not a sourced rate." };
  }
  function userFacts(max, rate) {
    return [["Limit", max === null ? "not known — ask the lender" : "up to " + formatPesos(max) + " (set by you)"], ["Charge", rate === null ? "not known — ask the lender" : formatRate(rate) + " a month (set by you)"]];
  }

  function statusOf(checks) {
    if (checks.some(function (c) { return c.ok === false; })) return "no";
    if (checks.some(function (c) { return c.ok === null; })) return "check";
    return "fits";
  }
  var RANK = { fits: 0, check: 1, no: 2 };

  function docText(id, q, P) {
    if (id !== "sbPermit") return Pg.DOCS[id];
    return P.sbPapers !== null && q.amount <= P.sbPapers
      ? "Barangay permits for last year and this year with a barangay certification of at least a year in operation, or a valid BMBE certificate, or a valid mayor's permit"
      : "A valid BMBE certificate or a valid mayor's permit";
  }

  // ---- the whole answer -----------------------------------------------------------------
  function match(form, paramTexts) {
    var read = readQuery(form), q = read.q, errors = read.errors.slice();
    var P = {}, issues = paramIssues(paramTexts);
    Pg.PARAMS.forEach(function (m) { P[m.key] = parseParam(m.key, paramTexts[m.key]); });
    if (issues.invalid.length) errors.push("Fix these program terms (not a number): " + issues.invalid.join("; ") + ".");
    if (errors.length) return { errors: errors };

    var bm = bmbeState(q, P);
    var fs = q.need !== null && q.fsDays !== null ? fiveSix(q.amount, q.fsRate, q.fsDays, q.need) : null;
    var results = Pg.ORDER.map(function (id, i) {
      var r = RULES[id](q, P, bm), def = Pg.PROGRAMS[id];
      var status = statusOf(r.checks);
      var gap = fs && r.cost ? fs.cost - r.cost.max : null;
      return { id: id, order: i, name: def.name, short: def.short, what: def.what, collateral: def.collateral,
        where: def.where.replace("{city}", q.city || "you"), src: def.src, date: def.date,
        status: status, checks: r.checks, cost: r.cost, gap: gap, facts: r.facts, docs: def.docs };
    });
    results.sort(function (a, b) {
      if (RANK[a.status] !== RANK[b.status]) return RANK[a.status] - RANK[b.status];
      var ac = a.cost ? a.cost.max : null, bc = b.cost ? b.cost.max : null;
      if (ac !== null && bc !== null && ac !== bc) return ac < bc ? -1 : 1;
      if ((ac === null) !== (bc === null)) return ac === null ? 1 : -1;
      return a.order - b.order;
    });
    results.forEach(function (r, i) { r.rank = i + 1; });

    // One checklist for every program still in play.
    var seen = {}, checklist = [];
    results.forEach(function (r) {
      if (r.status === "no") return;
      r.docs.forEach(function (d) {
        if (d === "bmbe" && q.bmbe !== "yes") return;
        if (!seen[d]) { seen[d] = { id: d, text: docText(d, q, P), for: [] }; checklist.push(seen[d]); }
        seen[d].for.push(r.short);
      });
    });

    var open = results.filter(function (r) { return r.status !== "no"; });
    var priced = open.filter(function (r) { return r.cost; });
    var best = open[0] || null;
    return {
      lead: best ? { k: best.status === "fits" ? "Start with" : "Nothing fits outright — ask first at", v: best.short, sub: best.where }
        : { k: "Nothing fits on what you told us", v: "No program", sub: "Each card below names the condition that rules it out. Check any program terms you typed." },
      errors: [], q: q, results: results, checklist: checklist, bmbe: bmbeAdvice(q, P, bm), fiveSix: fs,
      // the headline gap uses the best-ranked program with a cost, so a "fits" program beats a cheaper "check first" one
      best: best, bestPriced: priced[0] || null,
      counts: { fits: results.filter(function (r) { return r.status === "fits"; }).length, check: results.filter(function (r) { return r.status === "check"; }).length },
      changed: issues.changed
    };
  }

  function bmbeAdvice(q, P, bm) {
    var city = q.city ? " in " + q.city : "";
    var lim = P.bmbeAssets, fee = "The DTI may charge at most ₱1,000 and the certificate lasts " + (P.bmbeMonths || 24) + " months.";
    var pro = q.type === "professional";
    if (bm.kind === "ok") return { tone: "ok", text: "BMBE certificate valid until " + longDate(bm.until) + " (" + bm.left + " days left)." + (pro ? " RA 9178 does not cover services by licensed professionals: check what the certificate covers." : "") };
    if (bm.kind === "soon") return { tone: "warn", text: "BMBE certificate runs out on " + longDate(bm.until) + ", in " + bm.left + " days. Renew it at a DTI Negosyo Center" + city + " before you apply." };
    if (bm.kind === "toolong") return { tone: "warn", text: "You typed a valid-until date of " + longDate(bm.until) + ", more than " + (P.bmbeMonths || 24) + " months away. A BMBE certificate lasts " + (P.bmbeMonths || 24) + " months: check the date on the certificate. It is not counted until the date is right." };
    if (bm.kind === "expired") return { tone: "bad", text: "BMBE certificate ran out on " + longDate(bm.until) + ". It is not counted here. Renew it at a DTI Negosyo Center" + city + "." };
    if (bm.kind === "nodate") return { tone: "warn", text: "Type the valid-until date printed on your BMBE certificate. Until then it is not counted as valid." };
    if (pro) return { tone: "info", text: "No BMBE certificate: RA 9178 excludes services by licensed professionals in their profession, so a BMBE certificate is not open to this business." };
    if (lim === null) return { tone: "info", text: "BMBE asset limit not set." };
    if (q.assets === null) return { tone: "info", text: "No BMBE certificate. If your total assets, excluding land, are " + formatPesos(lim) + " or less, you may apply at a DTI Negosyo Center" + city + ". " + fee };
    if (q.assets <= lim) return { tone: "info", text: "Your assets of " + formatPesos(q.assets) + " are within the " + formatPesos(lim) + " BMBE limit. You may apply for a BMBE certificate at a DTI Negosyo Center" + city + ": it frees operating income from income tax and helps with SB Corp papers. " + fee };
    return { tone: "info", text: "Your assets of " + formatPesos(q.assets) + " are over the " + formatPesos(lim) + " BMBE limit, so a BMBE certificate is not open to this business." };
  }

  var api = {
    parsePesos: parsePesos, parseRate: parseRate, parseCount: parseCount, parseParam: parseParam, paramString: paramString,
    defaultParams: defaultParams, paramIssues: paramIssues, formatPesos: formatPesos, formatRate: formatRate,
    flat: flat, share: share, fiveSix: fiveSix, bmbeState: bmbeState, readQuery: readQuery, match: match,
    META: META, PARAMS: Pg.PARAMS, DAYS_PER_MONTH: DAYS_PER_MONTH
  };
  if (typeof module === "object" && module.exports) module.exports = api; else root.Matcher = api;
})(this);
