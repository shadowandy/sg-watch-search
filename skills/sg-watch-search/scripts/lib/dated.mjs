// Dated: the month the watch was bought from the manufacturer (warranty-card date),
// as "YYYY-MM", or "YYYY" when only the year is stated.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b';
const YEAR = '((?:19|20)\\d\\d)(?!\\d)';
const MM = '(0?[1-9]|1[0-2])(?!\\d)';

// Each form, tried in order at one position; `y`/`m` say which capture holds what.
const FORMS = [
  { re: new RegExp(`^${YEAR}\\s+${MONTH}`, 'i'), y: 1, m: 2 }, // 2026 Jun
  { re: new RegExp(`^${MONTH}\\.?,?\\s*${YEAR}`, 'i'), y: 2, m: 1 }, // October 2026
  { re: new RegExp(`^\\d{1,2}\\s+${MONTH}\\.?,?\\s*${YEAR}`, 'i'), y: 2, m: 1 }, // 3 Dec 2026 (day dropped)
  { re: new RegExp(`^${YEAR}\\s*[/.-]\\s*${MM}`), y: 1, m: 2, numeric: true }, // 2026/11
  { re: new RegExp(`^${MM}\\s*[/.-]\\s*${YEAR}`), y: 2, m: 1, numeric: true }, // 11/2026
  { re: new RegExp(`^${YEAR}`), y: 1 }, // 2021
];

// A label naming the purchase or warranty-card date. Warranty *end* wording ("valid till",
// "ending on") is deliberately absent. "Year" counts only with a colon ("Year : 2023 Oct",
// watchdistrict.store's "Series / Year:" and "Year / Series:"), so "5 Year Warranty 2031" does not.
// A leading serial ("AN Series / Nov 2019") is skipped; an estimate ("Est. 2019") is never dated.
const SERIAL = String.raw`(?:[\w.]+\s+seri(?:es|al)\s*\/\s*)?`;
const LABEL = new RegExp(
  String.raw`\b(?:(?:date\s+of\s+purchase|(?:originally\s+)?purchased|dated)(?:\s+on)?\s*[:\-–]?|year\s*(?:\/\s*series\s*)?:\s*${SERIAL})\s*\(?\s*`,
  'gi',
);

function monthNumber(m, numeric) {
  return String(numeric ? Number(m) : MONTHS.indexOf(m.slice(0, 3).toLowerCase()) + 1).padStart(2, '0');
}

// Parse a date at the start of `s`; `forms` limits which forms are allowed.
function parseAt(s, forms) {
  for (const f of forms) {
    const m = s.match(f.re);
    if (m) return f.m ? `${m[f.y]}-${monthNumber(m[f.m], f.numeric)}` : m[f.y];
  }
  return null;
}

// A word-month date anywhere in `line` (used for unlabelled titles).
function findInLine(line) {
  const words = FORMS.slice(0, 2);
  for (const m of line.matchAll(/\b(?=\w)/g)) {
    const d = parseAt(line.slice(m.index), words);
    if (d) return d;
  }
  return null;
}

// A labelled date anywhere wins; otherwise, with `title`, a Month YYYY on the first line.
export function extractDated(text, { title = true } = {}) {
  const s = String(text);
  for (const m of s.matchAll(LABEL)) {
    const d = parseAt(s.slice(m.index + m[0].length), FORMS);
    if (d) return d;
  }
  return title ? findInLine(s.split('\n', 1)[0]) : null;
}
