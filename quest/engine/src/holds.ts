// What a file holds, for the beats that read it (ticket 87): `file`, `json`,
// `match` and `no-match`, and the evidence line a check shows. Main reads
// the file's bytes as they are now, in the lesson's work folder; these
// decide what they mean. Pure: nothing here reads the disk or starts a
// process.
import { sha1Hex } from "#crypto";
import { isGlob, type ReadVerify } from "./content.ts";
import { C } from "./copy.ts";
import { cellWidth, cut, graphemes, isEmoji, strip, width } from "./text.ts";

// What a reading beat's verify came to: a pass with the evidence it shows,
// or the not-yet line a miss gets.
export type Judged =
  | { pass: true; evidence: string | null; hint?: undefined }
  | { pass: false; hint: string; evidence?: undefined };

// A file's text: UTF-16 with a byte-order mark (Windows PowerShell 5.1
// writes it), or UTF-8 with or without one.
function textOf(buf: Buffer) {
  return buf[0] === 0xff && buf[1] === 0xfe
    ? buf.subarray(2).toString("utf16le")
    : buf.toString("utf8").replace(/^\uFEFF/, "");
}

// What a binary file is, in place of its bytes: a PNG's width and height,
// or any other's size. Null for text, which holds no NUL byte (UTF-16 with a
// byte-order mark is text).
const PNG = Buffer.from("89504e470d0a1a0a", "hex");
function binaryOf(buf: Buffer) {
  if (
    (buf[0] === 0xff && buf[1] === 0xfe) ||
    !buf.subarray(0, 8000).includes(0)
  )
    return null;
  if (
    buf.length >= 24 &&
    buf.subarray(0, 8).equals(PNG) &&
    buf.toString("latin1", 12, 16) === "IHDR"
  )
    return C.pngImage(buf.readUInt32BE(16), buf.readUInt32BE(20));
  return C.binaryData(
    buf.length < 1024
      ? `${String(buf.length)} bytes`
      : `${String(Math.round(buf.length / 1024))} KB`,
  );
}

// Text from the learner's file as one screen row, at most `max` columns:
// escape sequences and control characters go (a tab or line break becomes a
// space), and each emoji after the first becomes *, so a row holds one. A
// longer row is cut and ends in …, the way the render cuts one; the reset
// `cut` adds goes, since the row may sit inside a sentence.
// The escape and bell characters as a pattern writes them.
const X1B = "\\x1b";
const X07 = "\\x07";
const ESC = new RegExp(
  `${X1B}(?:\\[[0-?]*[ -/]*[@-~]|\\][^${X07}${X1B}]*(?:${X07}|${X1B}\\\\)?|.)?`,
  "gs",
);
function oneRow(s: string, max = 60) {
  let emoji = 0;
  const flat = s
    .replace(ESC, "")
    .replace(/[\t\n\v\f\r]+/g, " ")
    .replace(/\p{Cc}/gu, "")
    .trim();
  // One grapheme past `max` is enough to tell that the row needs the cut.
  const row = graphemes(flat)
    .slice(0, max + 1)
    .map((g) => (isEmoji(g) && emoji++ ? "*" : g))
    .join("");
  return max === Infinity ? row : strip(cut(row, max));
}

// A matched line as one screen row that shows what matched: a row too wide
// keeps the part around the match, with … at each end it cut, so a flag
// late in a long line still shows (d264-icap's T6 cut `.mcp.json`'s args at
// `"--isolated", …`, before the `--no-usage-statistics` its beat matched).
// A match that fits the start of the row shows as oneRow cuts it.
function matchRow(s: string, re: RegExp, max = 60) {
  const row = oneRow(s, Infinity);
  const m = re.exec(row);
  if (!m || width(row) <= max) return oneRow(s, max);
  const parts = graphemes(row);
  const wide = (a: number, b: number) =>
    parts.slice(a, b).reduce((w, g) => w + cellWidth(g), 0);
  const start = graphemes(row.slice(0, m.index)).length;
  const end = start + graphemes(m[0]).length;
  if (wide(0, end) <= max - 1) return oneRow(s, max);
  // The match in the middle of the room the two … leave; a match wider than
  // that room shows from its start.
  let a = Math.max(
    0,
    start - Math.max(0, Math.floor((max - 2 - wide(start, end)) / 2)),
  );
  if (wide(a, parts.length) <= max - 1) {
    while (a > 0 && wide(a - 1, parts.length) <= max - 1) a--;
    return `…${parts.slice(a).join("")}`;
  }
  const lead = a > 0 ? "…" : "";
  let b = a;
  let room = max - 1 - lead.length;
  for (; b < parts.length; b++) {
    const g = cellWidth(parts[b] as string);
    if (g > room) break;
    room -= g;
  }
  return `${lead}${parts.slice(a, b).join("")}…`;
}

// A list row that keeps both of its ends:its first word (a log line's
// reason) and as much of its end (a path's file name) as fits, joined by …,
// so two rows that differ only near the end still read apart (d264-i2's
// `path_glob_match /…/.claude/rules/cli.md`).
function bothEnds(s: string, max = 60) {
  const row = oneRow(s, Infinity);
  if (width(row) <= max) return row;
  const parts = graphemes(row);
  const space = parts.indexOf(" ");
  const keep = space > 0 && space < max / 3 ? space + 1 : Math.floor(max / 3);
  const head = parts.slice(0, keep).join("");
  let room = max - width(head) - 1;
  const tail: string[] = [];
  for (let i = parts.length - 1; i >= keep; i--) {
    const g = parts[i] as string;
    if (cellWidth(g) > room) break;
    room -= cellWidth(g);
    tail.unshift(g);
  }
  return `${head}…${tail.join("")}`;
}

// The line a file shows of itself: its first line that says something, not
// in a leading front matter block and not only ---, { or [, which open one.
// A file that is all front matter shows its first line inside, and one
// whose every line only opens a block shows that line.
const OPENS = ["---", "{", "["];
function firstOf(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const end = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  const says = (l: string) => !OPENS.includes(l);
  const line = lines.slice(end + 1).find(says) ?? lines.find(says) ?? lines[0];
  return line === undefined ? null : oneRow(line);
}

// What a file is, to tell whether it changed (verify.mjs stampOf builds it
// with this; grewFrom reads it back): its time, its size and the start of
// its SHA-1. A fresh beat keeps the stamp its step opened with.
const sha = (buf: Buffer) => sha1Hex(buf).slice(0, 12);
export const stampFor = (mtimeMs: number, buf: Buffer) =>
  `${String(Math.trunc(mtimeMs))}:${String(buf.length)}:${sha(buf)}`;

// How many bytes the file stamped `stamp` held, when it only grew since:
// what it held then is the start of `buf`. 0 when it was rewritten, or the
// stamp holds nothing (no file then).
export function grewFrom(stamp: string | null | undefined, buf: Buffer) {
  const [, size, hash] = (stamp ?? "").split(":");
  const n = Number(size);
  return n > 0 && n <= buf.length && sha(buf.subarray(0, n)) === hash ? n : 0;
}

// The lines a match reads: all of them, or past the file's first `from`
// bytes only the lines written or added to since the stamp.
function linesOf(buf: Buffer, text: string, from: number) {
  const lines = text.split(/\r?\n/);
  if (!from) return lines;
  const before = textOf(buf.subarray(0, from)).length;
  let start = 0;
  return lines.filter((line) => {
    const added = start >= before || start + line.length > before;
    start = text.indexOf("\n", start) + 1 || text.length;
    return added;
  });
}

// The line a done beat shows of its file, to show what the learner made.
export function evidenceOf(buf: Buffer | null | undefined) {
  if (!buf) return null;
  return binaryOf(buf) ?? firstOf(textOf(buf));
}

// What a check's evidence file shows on its passing look. A plain list, a
// `.txt` file, shows each line that says something (263), as one screen row,
// so a list a Check line names shows every entry; any other file shows the
// one line evidenceOf picks. As for one line, a leading front matter block
// goes, and so does a line that only opens one. A longer list shows its
// first EVIDENCE_ROWS and how many more lines it holds. A beat whose
// evidence line names a pattern (`evidence: <path> <regex>`) shows the
// first line that matches it instead, so a repair shows the line it fixed
// (d264-i7's Y5 showed `<!doctype html>`); with no line matching, the file
// shows as it would without one.
export const EVIDENCE_ROWS = 8;
export function checkEvidenceOf(
  buf: Buffer | null | undefined,
  path: string | null | undefined,
  line?: string | null,
) {
  if (!buf) return null;
  const binary = binaryOf(buf);
  if (binary) return binary;
  const text = textOf(buf);
  if (line) {
    const re = new RegExp(line);
    const hit = text.split(/\r?\n/).find((l) => re.test(l));
    if (hit !== undefined) return matchRow(hit, re);
  }
  if (!path?.toLowerCase().endsWith(".txt")) return firstOf(text);
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const end = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  const rows = lines
    .slice(end + 1)
    .filter((l) => !OPENS.includes(l))
    .map((l) => bothEnds(l))
    .filter(Boolean);
  const shown = rows.slice(0, EVIDENCE_ROWS);
  const last = shown.pop();
  if (last === undefined) return firstOf(text);
  const more = rows.length - EVIDENCE_ROWS;
  return [...shown, more > 0 ? C.andMore(last, more) : last].join("\n");
}

// The value at a dotted key path, or `undefined` where any part is missing.
// An array's parts are its indexes, so `length` is no key of one.
function at(value: unknown, key: string) {
  let v = value;
  for (const part of key.split(".")) {
    if (v === null || typeof v !== "object") return undefined;
    if (
      Array.isArray(v)
        ? !/^\d+$/.test(part) || Number(part) >= v.length
        : !Object.hasOwn(v, part)
    )
      return undefined;
    // An array's index or an object's own key, as checked above.
    v = (v as Record<string, unknown>)[part];
  }
  return v;
}
const shown = (v: unknown) =>
  oneRow(typeof v === "string" ? v : JSON.stringify(v));

// Whether `buf` (null: no file) passes a reading beat's verify, with the
// evidence a pass shows or the not-yet line a miss gets. A fresh match reads
// only what was added past `from` (grewFrom); a no-match reads the whole file
// when nothing was added, so a line it forbids that is still there counts.
export function judge(
  verify: ReadVerify,
  buf: Buffer | null | undefined,
  from = 0,
): Judged {
  const { path } = verify;
  if (!buf)
    return {
      pass: false,
      hint: isGlob(path) ? C.noMatch(path) : C.noFile(path),
    };
  const binary = binaryOf(buf);
  if (binary)
    return verify.kind === "file"
      ? { pass: true, evidence: binary }
      : { pass: false, hint: C.notText(path, binary) };
  const text = textOf(buf);
  if (verify.kind === "file") {
    // Done once it holds any line. A list shows its first line that says
    // something and how many more lines it holds, so a short list shows.
    const count = text.split(/\r?\n/).filter((l) => l.trim()).length;
    if (!count) return { pass: false, hint: C.fileEmpty(path) };
    const first = firstOf(text);
    return {
      pass: true,
      evidence: count > 1 ? C.andMore(String(first), count - 1) : first,
    };
  }
  if (verify.kind === "match" || verify.kind === "no-match") {
    const re = new RegExp(verify.regex);
    const hit = linesOf(
      buf,
      text,
      verify.kind === "no-match" && from === buf.length ? 0 : from,
    ).find((l) => re.test(l));
    const line = hit === undefined ? null : matchRow(hit, re);
    // A matched line shows without a list's trailing comma (r27 E12).
    if (verify.kind === "match")
      return line === null
        ? { pass: false, hint: from ? C.noNewLine(path) : C.noLine(path) }
        : { pass: true, evidence: line.replace(/,\s*$/, "") };
    return line === null
      ? { pass: true, evidence: null }
      : { pass: false, hint: C.stillHas(path, line) };
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    // JSON.parse throws a SyntaxError.
    const message = error instanceof Error ? error.message : String(error);
    return {
      pass: false,
      hint: C.notJson(path, oneRow(message, Infinity)),
    };
  }
  if (!verify.key) return { pass: true, evidence: evidenceOf(buf) };
  const found = at(value, verify.key);
  if (found === undefined)
    return { pass: false, hint: C.noKey(path, verify.key) };
  // A value given as text equals a string with that text, or any other
  // value written that way in JSON: `=success`, `=false`, `=3`.
  if (
    verify.value !== null &&
    verify.value !== (typeof found === "string" ? found : JSON.stringify(found))
  ) {
    return {
      pass: false,
      hint: C.notValue(path, verify.key, shown(found), verify.value),
    };
  }
  // The key with its value, so the line says what holds it (r27 E12).
  return { pass: true, evidence: `${verify.key} = ${shown(found)}` };
}
