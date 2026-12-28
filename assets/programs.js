/* Every loan term this tool uses, in ONE place, each with its source and the date we read it.
   A term with an empty default ("") is one we could not source: the tool treats it as "not set",
   never as zero, and a program that depends on it can only reach "Check first".
   Edit a figure here (or in the page's "Program terms" panel) when the rules change. */
(function (root) {
  "use strict";

  var SLIDES = "https://microfinancecouncil.org/wp-content/uploads/2026/08/Plenary_SBCorp_Rebecca-Ancanan.pdf";
  var CHARTER = "https://sbcorp.gov.ph/wp-content/uploads/2026/03/Small-Business-Corporation_CC_2026-1st-Edition.pdf";
  var RA9178 = "https://lawphil.net/statutes/repacts/ra2002/ra_9178_2002.html";
  var RA10644 = "https://lawphil.net/statutes/repacts/ra2014/ra_10644_2014.html";
  var GUIDE = "https://businessdiary.com.ph/59085/complete-guide-to-sb-corp-p3-loans-for-small-businesses-2026/";
  var KAYA = "https://acpc.gov.ph/kapital-access-for-young-agripreneurs-kaya/";
  var MNRC = "https://www.sec.gov.ph/mnrc-list/list-of-microfinance-ngos-with-mnrc-accreditation/";

  // unit: peso | pct (per cent, up to 4 decimals) | months | days.
  // src "" = unsourced: shown as "check current rules — set by you".
  var PARAMS = [
    // P3 through partner lenders
    { key: "p3Max", group: "P3 (through a partner lender)", label: "Largest P3 loan per borrower", unit: "peso", def: "300,000", src: SLIDES, date: "Aug 2026", note: "SB Corp slides, Microfinance Council plenary. One 2026 guide still says ₱200,000." },
    { key: "p3OldMax", group: "P3 (through a partner lender)", label: "Older figure still quoted", unit: "peso", def: "200,000", src: GUIDE, date: "2026", note: "Amounts above this and up to the largest loan are shown as “Check first”." },
    { key: "p3Rate", group: "P3 (through a partner lender)", label: "Highest charge, all-in, per month", unit: "pct", def: "2.5", src: SLIDES, date: "Aug 2026", note: "Savings or CBU, insurance premium and other deductions that do not go to the lender are outside this cap." },
    { key: "p3Assets", group: "P3 (through a partner lender)", label: "Largest asset size, net of land", unit: "peso", def: "15,000,000", src: SLIDES, date: "Aug 2026", note: "" },
    { key: "p3Months", group: "P3 (through a partner lender)", label: "Track record needed", unit: "months", def: "6", src: SLIDES, date: "Aug 2026", note: "A start-up qualifies if the lender, the LGU or a government agency gave training or a starter kit." },

    // SB Corp direct (retail) loans: SB Corp Citizen's Charter 2026, 1st edition
    { key: "sbAssets", group: "SB Corp direct loans", label: "Largest asset size, excluding land", unit: "peso", def: "100,000,000", src: CHARTER, date: "Mar 2026", note: "Same for RISE UP, ERF, BEF and WEF." },
    { key: "sbPapers", group: "SB Corp direct loans", label: "Loan size that needs a BMBE certificate or mayor's permit", unit: "peso", def: "100,000", src: CHARTER, date: "Mar 2026", note: "Above this. At or below it, barangay permits and a barangay certification also do. RISE UP, ERF and WEF; BEF asks for a mayor's permit." },
    { key: "sbFree", group: "SB Corp direct loans", label: "Interest-free months (ERF, BEF, WEF)", unit: "months", def: "12", src: CHARTER, date: "Mar 2026", note: "" },
    { key: "sbRate", group: "SB Corp direct loans", label: "Interest after that, per month, diminishing balance", unit: "pct", def: "1", src: CHARTER, date: "Mar 2026", note: "" },
    { key: "sbTerm", group: "SB Corp direct loans", label: "Longest term (ERF, BEF, WEF)", unit: "months", def: "36", src: CHARTER, date: "Mar 2026", note: "" },
    { key: "erfMin", group: "SB Corp direct loans", label: "ERF (calamity) smallest loan", unit: "peso", def: "30,000", src: CHARTER, date: "Mar 2026", note: "" },
    { key: "erfMax", group: "SB Corp direct loans", label: "ERF (calamity) largest loan", unit: "peso", def: "300,000", src: CHARTER, date: "Mar 2026", note: "" },
    { key: "erfFee", group: "SB Corp direct loans", label: "ERF one-time processing fee", unit: "pct", def: "2", src: CHARTER, date: "Mar 2026", note: "" },
    { key: "wefMin", group: "SB Corp direct loans", label: "WEF (women) micro smallest loan", unit: "peso", def: "30,000", src: CHARTER, date: "Mar 2026", note: "" },
    { key: "wefMax", group: "SB Corp direct loans", label: "WEF (women) micro largest loan", unit: "peso", def: "300,000", src: CHARTER, date: "Mar 2026", note: "" },
    { key: "wefFee", group: "SB Corp direct loans", label: "WEF one-time processing fee", unit: "pct", def: "2", src: CHARTER, date: "Mar 2026", note: "" },
    { key: "wefMonths", group: "SB Corp direct loans", label: "WEF track record needed", unit: "months", def: "12", src: CHARTER, date: "Mar 2026", note: "" },
    { key: "befMin", group: "SB Corp direct loans", label: "BEF (expansion) smallest loan", unit: "peso", def: "50,000", src: CHARTER, date: "Mar 2026", note: "" },
    { key: "befMax", group: "SB Corp direct loans", label: "BEF (expansion) largest loan", unit: "peso", def: "3,000,000", src: CHARTER, date: "Mar 2026", note: "Also at most 80% of the project cost in your business plan." },
    { key: "befFee", group: "SB Corp direct loans", label: "BEF one-time processing fee", unit: "pct", def: "3", src: CHARTER, date: "Mar 2026", note: "" },
    { key: "riseMonths", group: "SB Corp direct loans", label: "RISE UP micro track record needed", unit: "months", def: "12", src: CHARTER, date: "Mar 2026", note: "" },
    { key: "riseMax", group: "SB Corp direct loans", label: "RISE UP micro largest loan", unit: "peso", def: "", src: "", date: "", note: "Not stated in the charter section we read." },
    { key: "riseRate", group: "SB Corp direct loans", label: "RISE UP micro charge per month", unit: "pct", def: "", src: "", date: "", note: "Not stated in the charter section we read." },

    // BMBE (RA 9178 as amended by RA 10644)
    { key: "bmbeAssets", group: "BMBE certificate", label: "Largest total assets, excluding land", unit: "peso", def: "3,000,000", src: RA9178, date: "2002", note: "RA 9178 section 3(a). Counts assets bought with loans." },
    { key: "bmbeMonths", group: "BMBE certificate", label: "Certificate lasts", unit: "months", def: "24", src: RA10644, date: "2014", note: "Renewable, at a DTI Negosyo Center." },

    // Not settled on 22 December 2026: user-set
    { key: "lbpMax", group: "Set these yourself (no source found)", label: "LANDBANK MSME loan, largest", unit: "peso", def: "", src: "", date: "", note: "" },
    { key: "lbpRate", group: "Set these yourself (no source found)", label: "LANDBANK MSME loan, charge per month", unit: "pct", def: "", src: "", date: "", note: "" },
    { key: "dbpMax", group: "Set these yourself (no source found)", label: "DBP MSME loan, largest", unit: "peso", def: "", src: "", date: "", note: "" },
    { key: "dbpRate", group: "Set these yourself (no source found)", label: "DBP MSME loan, charge per month", unit: "pct", def: "", src: "", date: "", note: "" },
    { key: "acpcMax", group: "Set these yourself (no source found)", label: "ACPC farm credit, largest", unit: "peso", def: "", src: "", date: "", note: "An undated ACPC page says KAYA (ages 18 to 30) lends up to ₱500,000 at 0% plus a service fee of up to 3.5%." },
    { key: "acpcRate", group: "Set these yourself (no source found)", label: "ACPC farm credit, charge per month", unit: "pct", def: "", src: "", date: "", note: "" },
    { key: "mfiMax", group: "Set these yourself (no source found)", label: "Your microfinance lender, largest", unit: "peso", def: "", src: "", date: "", note: "Ask the lender for its disclosure statement." },
    { key: "mfiRate", group: "Set these yourself (no source found)", label: "Your microfinance lender, charge per month", unit: "pct", def: "", src: "", date: "", note: "" }
  ];

  // Documents, by id. The lender's own list is final.
  var DOCS = {
    id: "Government-issued ID with photo",
    brgyClear: "Barangay clearance",
    bizReg: "DTI business name registration, mayor's permit or barangay business permit (any one)",
    mfiGood: "Certification of good standing from your microfinance lender, if you have borrowed before",
    photos: "Three photos of the business signage, stock and fixed assets",
    account: "Bank or e-money account in the name of the owner or the business",
    sales: "Proof of sales",
    sbPermitLow: "For ₱100,000 or less: barangay permits for last year and this year with a barangay certification of at least one year in operation, or a valid BMBE certificate, or a valid mayor's permit",
    sbPermitHigh: "Above ₱100,000: a valid BMBE certificate or a valid mayor's permit",
    mayorPermit: "Mayor's permit (PEZA registration for a PEZA locator)",
    plan: "Business plan showing the total project cost",
    calamity: "Proof the business is in an area hit by the calamity (ask SB Corp what it accepts)",
    rsbsa: "Proof of RSBSA registration",
    bmbe: "BMBE certificate of authority, if you have one",
    disclosure: "The lender's disclosure statement of the full charge (ask for it before you sign)"
  };

  var P = {
    p3: {
      name: "P3 — Pondo sa Pagbabago at Pag-asenso", short: "P3 through a partner lender", lender: "partner",
      what: "SB Corp's microfinance money, lent to you by a partner microfinance lender, cooperative or rural bank — not by SB Corp directly.",
      where: "A P3 partner lender near {city}. The DTI Negosyo Center or SB Corp can tell you which lenders near you carry P3.",
      collateral: "Not stated for the end borrower; set by the partner lender's own policy.",
      docs: ["id", "brgyClear", "bizReg", "mfiGood", "disclosure"], src: SLIDES, date: "Aug 2026"
    },
    erf: {
      name: "SB Corp ERF — Enterprise Rehabilitation Financing (micro)", short: "SB Corp ERF", lender: "sbcorp",
      what: "A direct SB Corp loan for businesses hit by a natural or man-made calamity.",
      where: "SB Corp: apply through its online application or a Regional Lending Office (North Luzon, South Luzon, Visayas or Mindanao group).",
      collateral: "None (charter: “N/A”).",
      docs: ["id", "photos", "account", "sales", "sbPermit", "calamity", "disclosure"], src: CHARTER, date: "Mar 2026"
    },
    wef: {
      name: "SB Corp WEF — Women's Enterprise Fund (micro)", short: "SB Corp WEF", lender: "sbcorp",
      what: "A direct SB Corp loan for women-owned businesses with at least a year's track record.",
      where: "SB Corp: apply through its online application or a Regional Lending Office.",
      collateral: "None.",
      docs: ["id", "photos", "account", "sales", "sbPermit", "disclosure"], src: CHARTER, date: "Mar 2026"
    },
    bef: {
      name: "SB Corp BEF — Business Expansion Financing", short: "SB Corp BEF", lender: "sbcorp",
      what: "A direct SB Corp loan mainly for businesses under a year old or adding a new product line, up to 80% of the project cost.",
      where: "SB Corp: apply through its online application or a Regional Lending Office.",
      collateral: "None (charter: “N/A”).",
      docs: ["id", "photos", "account", "sales", "mayorPermit", "plan", "disclosure"], src: CHARTER, date: "Mar 2026"
    },
    rise: {
      name: "SB Corp RISE UP — Micro Multi-Purpose Lending Facility", short: "SB Corp RISE UP", lender: "sbcorp",
      what: "A direct SB Corp multi-purpose loan for micro businesses running at least a year.",
      where: "SB Corp: apply through its online application or a Regional Lending Office.",
      collateral: "Not stated in the charter section we read: ask.",
      docs: ["id", "photos", "account", "sales", "sbPermit", "disclosure"], src: CHARTER, date: "Mar 2026"
    },
    lbp: {
      name: "LANDBANK MSME lending", short: "LANDBANK", lender: "gfi",
      what: "A government bank. RA 9178 section 9 tells it to keep a special credit window for registered BMBEs.",
      where: "The nearest LANDBANK branch to {city}. Ask for its MSME and BMBE lending programs.",
      collateral: "Not known to this tool: ask.",
      docs: ["id", "bizReg", "bmbe", "disclosure"], src: RA9178, date: "2002"
    },
    dbp: {
      name: "DBP MSME lending", short: "DBP", lender: "gfi",
      what: "A government bank. RA 9178 section 9 tells it to keep a special credit window for registered BMBEs.",
      where: "The nearest DBP branch to {city}. Ask for its MSME and BMBE lending programs.",
      collateral: "Not known to this tool: ask.",
      docs: ["id", "bizReg", "bmbe", "disclosure"], src: RA9178, date: "2002"
    },
    acpc: {
      name: "ACPC farm and fishery credit (for example ANYO, KAYA)", short: "ACPC farm credit", lender: "conduit",
      what: "Agricultural Credit Policy Council loans, lent through partner banks, cooperatives and lenders, for registered farmers and fisherfolk.",
      where: "Your Municipal or City Agriculture Office in {city} (for RSBSA) and an ACPC partner lender.",
      collateral: "Not known to this tool: ask. The KAYA page says no collateral.",
      docs: ["id", "rsbsa", "disclosure"], src: KAYA, date: "undated"
    },
    mfi: {
      name: "An accredited microfinance NGO, microfinance bank or cooperative — its own loans", short: "Microfinance lender", lender: "mfi",
      what: "Small group or individual loans with weekly collection. Check an NGO is on the MNRC list of accredited microfinance NGOs.",
      where: "A microfinance NGO on the MNRC accredited list (sec.gov.ph), a rural or microfinance bank, or a cooperative near {city}.",
      collateral: "Usually none for group loans: ask.",
      docs: ["id", "brgyClear", "bizReg", "disclosure"], src: MNRC, date: "list checked 29 Dec 2026"
    }
  };
  var ORDER = ["p3", "erf", "wef", "bef", "rise", "lbp", "dbp", "acpc", "mfi"];

  var api = { PARAMS: PARAMS, DOCS: DOCS, PROGRAMS: P, ORDER: ORDER, SOURCES: { SLIDES: SLIDES, CHARTER: CHARTER, RA9178: RA9178, RA10644: RA10644, MNRC: MNRC, KAYA: KAYA, GUIDE: GUIDE } };
  if (typeof module === "object" && module.exports) module.exports = api; else root.Programs = api;
})(this);
