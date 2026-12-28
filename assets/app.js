/* Page wiring for the PH loan-program matcher. Rules live in matcher.js, terms in programs.js. No network. */
(function () {
  "use strict";
  var M = window.Matcher;
  var KEY = "omsme-ph-loan-program-matcher";
  var STEPS = 3;
  var $ = function (id) { return document.getElementById(id); };
  var all = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  var LABEL = { fits: "Fits", check: "Check first", no: "Not a fit" };
  var MARK = { ok: "✓", bad: "✗", ask: "?" };

  function defaultParams() {
    var p = {};
    M.PARAMS.forEach(function (m) { p[m.key] = m.def; });
    return p;
  }
  function defaults() {
    return {
      step: 1, done: false,
      q: { type: "", filipino: "", bmbe: "", rsbsa: "", pastDue: "", purpose: "", calamity: "" },
      v: { months: "", assets: "", amount: "", need: "", city: "", bmbeUntil: "", fsRate: "20", fsDays: "" },
      c: { started: false, woman: false, dti: false, mayor: false, brgy: false },
      t: {}, p: defaultParams()
    };
  }

  var state;
  try { state = JSON.parse(localStorage.getItem(KEY)); } catch (e) { state = null; }
  if (!state || !state.q || !state.v || !state.c || !state.p || !state.t) state = defaults();
  M.PARAMS.forEach(function (m) { if (typeof state.p[m.key] !== "string") state.p[m.key] = m.def; });

  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage off: still works this visit */ } }
  function text(id, s) { $(id).textContent = s; }
  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function link(href, txt) { var a = el("a", null, txt); a.href = href; a.rel = "noopener"; return a; }
  // "today" is taken at the moment of each render, never cached from page load.
  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function form() {
    var f = { today: today() };
    Object.keys(state.q).forEach(function (k) { f[k] = state.q[k]; });
    Object.keys(state.v).forEach(function (k) { f[k] = state.v[k]; });
    Object.keys(state.c).forEach(function (k) { f[k] = state.c[k]; });
    return f;
  }

  // Editable terms, built once from programs.js.
  (function buildParams() {
    var host = $("params"), grid = null, group = null;
    M.PARAMS.forEach(function (m) {
      if (m.group !== group) {
        group = m.group;
        host.appendChild(el("h3", null, group));
        grid = el("div", "pgrid");
        host.appendChild(grid);
      }
      var f = el("div", "field"), lab = el("label", null, m.label + " "), inp = el("input"), src = el("p", "fine src");
      lab.htmlFor = "p-" + m.key;
      lab.appendChild(el("span", "hint", m.unit === "pct" ? "%" : m.unit === "peso" ? "₱" : m.unit));
      inp.type = "text"; inp.inputMode = "decimal"; inp.id = "p-" + m.key; inp.autocomplete = "off";
      inp.setAttribute("data-p", m.key);
      if (m.src) { src.appendChild(link(m.src, "Source")); src.appendChild(document.createTextNode(", " + m.date + (m.note ? ". " + m.note : ""))); }
      else { src.appendChild(el("span", "st unv", "no source")); src.appendChild(document.createTextNode(" check current rules" + (m.note ? ". " + m.note : ""))); }
      inp.setAttribute("aria-describedby", "ps-" + m.key); src.id = "ps-" + m.key;
      f.appendChild(lab); f.appendChild(inp); f.appendChild(src); grid.appendChild(f);
    });
  })();

  function fill() {
    all("[data-q]").forEach(function (b) {
      b.setAttribute("aria-pressed", state.q[b.getAttribute("data-q")] === b.getAttribute("data-v") ? "true" : "false");
    });
    all("[data-k]").forEach(function (n) { n.value = state.v[n.getAttribute("data-k")] || ""; });
    all("[data-c]").forEach(function (n) { n.checked = !!state.c[n.getAttribute("data-c")]; });
    all("[data-p]").forEach(function (n) { n.value = state.p[n.getAttribute("data-p")]; });
  }

  // A value whose question is no longer asked is cleared, so it cannot steer the answer unseen.
  function clearDependents() {
    if (state.q.type !== "farm" && state.q.purpose !== "farm") state.q.rsbsa = "";
    if (state.q.bmbe !== "yes") state.v.bmbeUntil = "";
    var m = M.parseCount(state.v.months);
    if (m === null || Number.isNaN(m) || m >= 6) state.c.started = false;
  }
  function showDependents() {
    var m = M.parseCount(state.v.months);
    $("started-f").hidden = !(m !== null && !Number.isNaN(m) && m < 6);
    $("until-f").hidden = state.q.bmbe !== "yes";
    $("rsbsa-f").hidden = !(state.q.type === "farm" || state.q.purpose === "farm");
  }

  function showStep() {
    all("[data-step]").forEach(function (s) { s.hidden = Number(s.getAttribute("data-step")) !== state.step; });
    all("[data-go]").forEach(function (b) {
      if (Number(b.getAttribute("data-go")) === state.step) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
    });
    $("back").disabled = state.step === 1;
    text("next", state.step === STEPS ? (state.done ? "Update my list" : "See my programs") : "Next");
  }

  // Errors that belong to a step, from the same reader the rules use.
  var STEP_OF = [[1, /kind of business|months the business|whole number of months|assets/], [2, /BMBE/], [3, /loan amount|not an amount\.|at least ₱1|loan is for|Months you need|5-6/]];
  function stepErrors(step) {
    var errs = M.readQuery(form()).errors;
    return errs.filter(function (e) { return STEP_OF.some(function (s) { return s[0] === step && s[1].test(e); }); });
  }

  function echo(k) {
    var n = document.querySelector('[data-echo="' + k + '"]');
    if (!n) return;
    var raw = state.v[k];
    if (k === "months") {
      var m = M.parseCount(raw);
      n.textContent = m === null ? "" : Number.isNaN(m) ? "Type a whole number of months." : m >= 12 ? "= " + Math.floor(m / 12) + " year" + (m >= 24 ? "s" : "") + (m % 12 ? " " + (m % 12) + " month" + (m % 12 > 1 ? "s" : "") : "") : "";
      return;
    }
    var p = M.parsePesos(raw);
    n.textContent = String(raw || "").trim() === "" ? "" : p === null ? "Not an amount: use 150000 or 150,000." : "= " + M.formatPesos(p);
  }

  function programCard(r) {
    var card = el("article", "prog " + r.status), head = el("header"), body = el("div");
    head.appendChild(el("span", "rk", String(r.rank)));
    body.appendChild(el("h3", null, r.name));
    body.appendChild(el("p", "what", r.what));
    head.appendChild(body);
    head.appendChild(el("span", "st " + r.status, LABEL[r.status]));
    card.appendChild(head);

    if (r.status !== "no") {
      var dl = el("dl", "facts");
      var rows = r.facts.slice();
      rows.push(["Collateral", r.collateral]);
      rows.push(["Cost for you", r.cost ? (r.cost.exact ? "" : "at most ") + M.formatPesos(r.cost.max) + " — " + r.cost.basis : "not worked out: " + (state.v.need ? "no sourced rate" : "type how many months you need the money")]);
      if (r.gap !== null) rows.push(["Against 5-6", r.gap > 0n ? "you keep at least " + M.formatPesos(r.gap) : "no saving at this program's highest cost: ask the lender for its real charge"]);
      rows.push(["Where to go", r.where]);
      rows.forEach(function (f) {
        var row = el("div");
        row.appendChild(el("dt", null, f[0]));
        row.appendChild(el("dd", null, f[1]));
        dl.appendChild(row);
      });
      var srow = el("div"), dd = el("dd");
      srow.appendChild(el("dt", null, "Terms from"));
      dd.appendChild(link(r.src, "source")); dd.appendChild(document.createTextNode(", " + r.date));
      srow.appendChild(dd); dl.appendChild(srow);
      card.appendChild(dl);
    }
    var shown = r.status === "no" ? r.checks.filter(function (c) { return c.ok === false; }) : r.checks;
    var ul = el("ul", "conds");
    shown.forEach(function (c) {
      var kind = c.ok === true ? "ok" : c.ok === false ? "bad" : "ask";
      var li = el("li", kind), mk = el("span", "mk", MARK[kind]);
      mk.setAttribute("aria-label", kind === "ok" ? "Met" : kind === "bad" ? "Not met" : "To check");
      li.appendChild(mk); li.appendChild(el("span", null, c.text));
      ul.appendChild(li);
    });
    card.appendChild(ul);
    return card;
  }

  function blankSummary(k, v, sub) {
    text("best-k", k); text("best", v); text("best-sub", sub);
    ["r-amount", "r-fs", "r-bestcost", "r-gap", "r-count"].forEach(function (id) { text(id, "—"); });
    ["r-fs-n", "r-best-n", "r-why"].forEach(function (id) { text(id, ""); });
  }

  function render() {
    ["months", "assets", "amount"].forEach(echo);
    showDependents(); showStep();
    var box = $("errors"), res = $("results");
    if (!state.done) { box.hidden = true; res.hidden = true; blankSummary("Answer the three steps", "—", "Nothing you type leaves this browser."); return; }

    var out = M.match(form(), state.p);
    box.hidden = !out.errors.length;
    box.textContent = out.errors.join(" ");
    res.hidden = !!out.errors.length;
    if (out.errors.length) { blankSummary("Fix the inputs", "—", "See the message below."); return; }

    var best = out.best, bp = out.bestPriced, fs = out.fiveSix;
    text("best-k", best.status === "fits" ? "Start with" : "Nothing fits outright — ask first at");
    text("best", best.short);
    text("best-sub", best.where);
    text("r-amount", M.formatPesos(out.q.amount));
    text("r-fs", fs ? M.formatPesos(fs.cost) : "—");
    text("r-fs-n", fs ? "(" + fs.cycles + " cycle" + (fs.cycles > 1 ? "s" : "") + ", " + M.formatRate(fs.monthly) + " a month)" : "");
    text("r-bestcost", bp ? M.formatPesos(bp.cost.max) : "—");
    text("r-best-n", bp ? "(" + bp.short + ")" : "");
    text("r-gap", fs && bp ? (bp.gap > 0n ? M.formatPesos(bp.gap) : "none shown") : "—");
    text("r-count", out.counts.fits + " / " + out.counts.check);
    text("r-why", !out.q.need ? "Type how many months you need the money to compare costs."
      : !fs ? "Type the 5-6 cycle length in step 3 to see what you keep."
      : !bp ? "No program still in play has a sourced rate to compare."
      : "“At most” is the program's rate cap on the full amount; the 5-6 figure assumes you re-borrow each cycle. The real gap is usually larger.");

    $("changed").hidden = !out.changed.length;
    text("changed", out.changed.length ? "You changed these sourced terms, and the results use your figures: " + out.changed.join("; ") + "." : "");
    var bn = $("bmbe-note");
    bn.className = "note tone-" + out.bmbe.tone;
    bn.textContent = out.bmbe.text;

    var host = $("programs");
    host.textContent = "";
    out.results.forEach(function (r) { host.appendChild(programCard(r)); });

    var list = $("checklist");
    list.textContent = "";
    out.checklist.forEach(function (d) {
      var li = el("li"), lab = el("label"), cb = el("input"), body = el("span");
      cb.type = "checkbox"; cb.checked = !!state.t[d.id]; cb.setAttribute("data-t", d.id);
      body.appendChild(document.createTextNode(d.text));
      body.appendChild(el("span", "for", "For " + d.for.join(" · ")));
      lab.appendChild(cb); lab.appendChild(body); li.appendChild(lab); list.appendChild(li);
    });
  }

  function go(step, focus) {
    state.step = Math.max(1, Math.min(STEPS, step));
    save(); render();
    if (focus) document.querySelector('[data-step="' + state.step + '"] h3').focus();
  }
  function firstBadStep(upTo) {
    for (var s = 1; s <= upTo; s++) { var e = stepErrors(s); if (e.length) return { step: s, msg: e.join(" ") }; }
    return null;
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-q]");
    if (b) { state.q[b.getAttribute("data-q")] = b.getAttribute("data-v"); clearDependents(); fill(); save(); render(); return; }
    b = e.target.closest("[data-go]");
    if (b) {
      var to = Number(b.getAttribute("data-go")), bad = to > 1 ? firstBadStep(to - 1) : null;
      text("step-err", bad ? bad.msg : "");
      go(bad ? bad.step : to, true);
    }
  });
  document.addEventListener("input", function (e) {
    var n = e.target, k;
    if ((k = n.getAttribute("data-k"))) { state.v[k] = n.value; text("step-err", ""); if (k === "months") { clearDependents(); fill(); } }
    else if ((k = n.getAttribute("data-p"))) state.p[k] = n.value;
    else return;
    save(); render();
  });
  document.addEventListener("change", function (e) {
    var n = e.target, k;
    if (n.type === "date" && (k = n.getAttribute("data-k"))) { state.v[k] = n.value; save(); render(); return; }
    if (n.type !== "checkbox") return;
    if ((k = n.getAttribute("data-c"))) { state.c[k] = n.checked; save(); render(); }
    else if ((k = n.getAttribute("data-t"))) { state.t[k] = n.checked; save(); } // no re-render: keep focus on the box
  });
  $("back").addEventListener("click", function () { text("step-err", ""); go(state.step - 1, true); });
  $("next").addEventListener("click", function () {
    var bad = firstBadStep(state.step === STEPS ? STEPS : state.step);
    text("step-err", bad ? bad.msg : "");
    if (bad) { if (bad.step !== state.step) go(bad.step, true); return; }
    if (state.step < STEPS) { go(state.step + 1, true); return; }
    state.done = true; save(); render();
    if (!$("results").hidden) { $("ranked-h").focus(); $("ranked-h").scrollIntoView({ block: "start" }); }
  });
  $("reset").addEventListener("click", function () { var p = state.p; state = defaults(); state.p = p; text("step-err", ""); fill(); save(); render(); });
  $("params-reset").addEventListener("click", function () { state.p = defaultParams(); fill(); save(); render(); });
  $("print").addEventListener("click", function () { window.print(); });

  fill();
  render();
})();
