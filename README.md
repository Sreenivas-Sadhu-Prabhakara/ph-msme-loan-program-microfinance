# PH MSME loan-program and microfinance matcher

A free, single-page wizard for Philippine micro and small entrepreneurs. Three short steps (your business, your
papers, the loan) give a **ranked list of the formal loan programs that fit**: each with its limit, charge,
collateral rule, the papers to bring and where to go. It also shows **what the same money would cost from a 5-6
lender**. Part of **Open MSME**, free tools for micro and small businesses in India and the Philippines.

## What it does

- Tests your answers against each program's conditions. Every condition is shown with a ✓ (met), ✗ (not met) or
  ? (the tool cannot see it, or has no sourced figure for it). A program is **Fits**, **Check first** or **Not a fit**,
  and a ruled-out program always names the condition that failed.
- Programs covered: **P3** (through a partner lender); **SB Corp direct loans**: ERF (calamity), WEF (women),
  BEF (expansion) and RISE UP micro; **LANDBANK**; **DBP**; **ACPC farm and fishery credit**; and **accredited
  microfinance lenders' own loans**.
- Checks **BMBE** status from the valid-until date on the certificate against today's date. If you have no
  certificate, it says whether one may be open to you (assets excluding land, licensed professionals excluded).
- **True-cost gap against a 5-6 lender**: the 5-6 cost (every started cycle charged in full) set against each
  program's **highest possible** cost (its rate cap on the full amount, with no credit for paying it down). So
  "you keep at least" is a floor, except that documentary stamp tax and insurance premiums are not counted.
- One merged checklist of papers, saved as you tick it. Print / Save PDF. Every term is editable, with its source.

## Who it's for

Micro and small entrepreneurs in the Philippines who want formal credit instead of a 5-6 lender, and the Negosyo
Center staff, cooperative officers and microfinance loan officers who help them.

## Named rules it implements

| Rule / figure | Used as | Source (read on) |
|---|---|---|
| BMBE: total assets, excluding land, not more than ₱3,000,000; licensed professionals' services excluded (RA 9178 s. 3(a)) | BMBE advice | [RA 9178, lawphil](https://lawphil.net/statutes/repacts/ra2002/ra_9178_2002.html) (29 Dec 2026) |
| LANDBANK, DBP, SB Corp and PCFC to set up a special credit window for registered BMBEs (RA 9178 s. 9) | LANDBANK / DBP note for BMBE holders | same (29 Dec 2026) |
| BMBE certificate from DTI Negosyo Centers only, valid 2 years, fee at most ₱1,000 (RA 10644, Go Negosyo Act) | BMBE validity and advice | [RA 10644, lawphil](https://lawphil.net/statutes/repacts/ra2014/ra_10644_2014.html) (law_check, 22 Dec 2026) |
| P3 through partner lenders: up to ₱300,000 per micro borrower; up to 2.5% a month all-in (savings, CBU, insurance outside the cap); 6 months' track record, or a start-up with training or a starter kit; assets up to ₱15M net of land; DTI registration, mayor's permit or barangay business permit; ID, barangay clearance | P3 rules and cost | [SB Corp slides, Microfinance Council plenary, Aug 2026](https://microfinancecouncil.org/wp-content/uploads/2026/08/Plenary_SBCorp_Rebecca-Ancanan.pdf) (29 Dec 2026) |
| One 2026 guide still gives ₱200,000 for P3 | ₱200,000 to ₱300,000 is "Check first" | [businessdiary.com.ph](https://businessdiary.com.ph/59085/complete-guide-to-sb-corp-p3-loans-for-small-businesses-2026/) (law_check, 22 Dec 2026) |
| SB Corp direct loans: assets up to ₱100M excluding land; Filipino-owned; no past-due SB Corp loan; for RISE UP, ERF and WEF, above ₱100,000 a valid BMBE certificate or mayor's permit (at or below, barangay permits and a certification also do); BEF asks for a mayor's permit (charter pp. 32-33) | SB Corp checks and checklist | [SB Corp Citizen's Charter 2026, 1st ed.](https://sbcorp.gov.ph/wp-content/uploads/2026/03/Small-Business-Corporation_CC_2026-1st-Edition.pdf) (29 Dec 2026) |
| ERF: calamity-hit area; ₱30,000 to ₱300,000; 0% for 12 months, then 1% a month on diminishing balance; 2% fee; up to 3 years; no collateral | ERF rules and cost | same |
| WEF micro: women-owned; at least 1 year (no Filipino-ownership rule stated in its section, so that is shown as "?"); ₱30,000 to ₱300,000; same rate; 2% fee; no collateral | WEF rules and cost | same |
| BEF: ₱50,000 to ₱3M, up to 80% of project cost; mainly under 1 year in operation; same rate; 3% fee; no collateral | BEF rules and cost | same |
| RISE UP micro: at least 1 year in operation (limit and rate not in the section read) | RISE UP rules; limit and rate user-set | same |
| ACPC credit asks for RSBSA registration; KAYA: ages 18 to 30, up to ₱500,000, 0% plus service fee up to 3.5% (undated page) | farm credit rule; figures only as a hint | [ACPC KAYA page](https://acpc.gov.ph/kapital-access-for-young-agripreneurs-kaya/) (29 Dec 2026) |
| Accredited microfinance NGOs are listed by the Microfinance NGO Regulatory Council (RA 10693) | where to check an MFI | [SEC MNRC list](https://www.sec.gov.ph/mnrc-list/list-of-microfinance-ngos-with-mnrc-accreditation/) (29 Dec 2026) |
| LANDBANK, DBP, ACPC and MFI loan limits and rates | **not settled**: ship empty, user-set, marked "no source" | none found (law_check, 22 Dec 2026) |
| "5-6" = borrow ₱5, repay ₱6 (20% a cycle) | default 5-6 charge, editable; cycle length must be typed | definition, not a rule |

A bill to cap P3 at 1% a month is not law (law_check, 22 Dec 2026). The tool does not use it.

## Install and run

A static page: no build step, no dependencies, no network calls.

```sh
python3 -m http.server 8137    # then open http://localhost:8137/
npm test                       # node --test: the rules, parsing and cost arithmetic
```

All program terms are in one file, `assets/programs.js`. The rules are in `assets/matcher.js` (pure functions,
no DOM) and the page wiring is in `assets/app.js`.

## Scope and accuracy

- **Not a loan offer, not approval, not advice.** "Fits" means fits on what you told us. The lender decides.
- Programs with no sourced 2026 terms (LANDBANK, DBP, ACPC, MFIs, RISE UP's limit and rate) **never show better than
  "Check first"**, and get no cost until you type the lender's rate. Programs not covered at all: cooperatives' own
  loans, Pag-IBIG, SSS, GSIS, OFW Negosyo Fund, other SB Corp programs and private banks.
- **Costs**: integer centavos, half up. The program cost is an upper bound (the cap, flat on the full amount). The 5-6
  cost assumes you re-borrow the full amount each cycle and counts a month as 30 days. Documentary stamp tax, savings,
  CBU and insurance deductions are not counted. For an effective annual rate use the Open MSME
  [flat-vs-reducing APR exposer](https://sreenivas-sadhu-prabhakara.github.io/flat-vs-reducing-apr-exposer/).
- **Privacy**: answers stay in this browser's `localStorage` (key `omsme-ph-loan-program-matcher`). Anyone using the
  same browser profile on this device can read them; "Start over" clears the answers. Nothing is sent anywhere.
- Edits to program terms are saved locally and listed above the results whenever they differ from the source.

MIT licensed.
