// @vitest-environment node
// Pip's blink and Greeting's follow arm (Questerm ticket 76), as the rig's
// sources and the 3D Pip's clip tables key them, checked without the CLI:
// every blink closes the eyes top-down under lids that stay put, the blinks
// fall 3 to 6 s apart with a double now and then, and Greeting's other arm
// follows the wave, in the rig and in the 3D port alike.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { CLIP_TABLES } from "./model/clip-tables.ts";
import { FPS, parseChannel } from "./model/clips.ts";
import { RIG_UNIT } from "./model/parts.ts";
import { PIP_DIR } from "./record.ts";

const RML = readFileSync(join(PIP_DIR, "rig", "pip.rml"), "utf8");
/** Half an eye's height: a blink moves the eyes down by this times its closed share. */
const EYE_HALF = 78;
/** The gaps between blinks: 3 to 6 s, or a double's second blink within half a second. */
const GAP = { min: 3, max: 6, double: 0.5 } as const;

interface Key {
  frame: number;
  value: number;
}

/** A timeline's text, by its name and id. */
function timeline(name: string, id: string): string {
  const named = RML.indexOf(`name="${name}" id="${id}"`);
  if (named < 0) throw new Error(`no timeline ${name}`);
  const start = RML.lastIndexOf("<LinearAnimation", named);
  return RML.slice(start, RML.indexOf("</LinearAnimation>", start));
}

/** One keyed property's keys, in a timeline's keyed object. */
function keys(text: string, objectId: string, property: string): Key[] {
  const object = text.indexOf(`<KeyedObject objectId="${objectId}">`);
  if (object < 0) throw new Error(`no keyed object ${objectId}`);
  const from = text.indexOf(`<KeyedProperty property="${property}">`, object);
  const end = text.indexOf("</KeyedObject>", object);
  if (from < 0 || from > end)
    throw new Error(`${objectId} keys no ${property}`);
  const body = text.slice(from, text.indexOf("</KeyedProperty>", from));
  return [
    ...body.matchAll(/<KeyFrameDouble value="([-\d.]+)" frame="(\d+)"/g),
  ].map((m) => ({ value: Number(m[1]), frame: Number(m[2]) }));
}

/** The times blinks start: a key at 1 followed by one below it. */
function starts(times: readonly { t: number; v: number }[]): number[] {
  return times.flatMap((k, i) => {
    const next = times[i + 1];
    return k.v === 1 && next !== undefined && next.v < 1 ? [k.t] : [];
  });
}

/** The gaps between blinks in a loop of `length`, the last one round to the first. */
function gaps(at: readonly number[], length: number): number[] {
  return at.map((t, i) => (at[i + 1] ?? (at[0] ?? 0) + length) - t);
}

function checkGaps(found: readonly number[], double: boolean): void {
  for (const gap of found)
    expect(
      gap < GAP.double || (gap >= GAP.min - 1e-9 && gap <= GAP.max + 1e-9),
      `a gap of ${gap.toFixed(3)} s`,
    ).toBe(true);
  expect(found.some((gap) => gap < GAP.double)).toBe(double);
}

/** The span of the Blink node, `id`, its children included. */
function blinkNode(id: string): [number, number] {
  const open = RML.indexOf(`<Node name="Blink" id="${id}">`);
  if (open < 0) throw new Error(`no node ${id}`);
  const tags = /<Node\b[^>]*?(\/?)>|<\/Node>/g;
  tags.lastIndex = open;
  let depth = 0;
  for (let m = tags.exec(RML); m !== null; m = tags.exec(RML)) {
    if (m[0] === "</Node>") depth--;
    else if (m[1] !== "/") depth++;
    if (depth === 0) return [open, m.index];
  }
  throw new Error(`node ${id} is never closed`);
}

describe("the rig's blink", () => {
  const blink = timeline("Blink", "0:22");
  const length = Number(/duration="(\d+)"/.exec(blink)?.[1]) / FPS;
  const scale = keys(blink, "0:121", "scaleY");
  const y = keys(blink, "0:121", "y");

  test("closes the eyes top-down: y moves down by half an eye times the closed share, so each eye's bottom stays put", () => {
    expect(y.map((k) => k.frame)).toEqual(scale.map((k) => k.frame));
    scale.forEach((k, i) => {
      expect(y[i]?.value).toBeCloseTo(EYE_HALF * (1 - k.value), 2);
    });
  });

  test("closes in at most 4 frames, all but shut, and reopens softly", () => {
    const at = scale.map((k) => ({ t: k.frame, v: k.value }));
    for (const start of starts(at)) {
      const i = at.findIndex((k) => k.t === start);
      const shut = at[i + 1];
      expect(shut && shut.t - start).toBeLessThanOrEqual(4);
      expect(shut?.v).toBeLessThan(0.1);
      const open = at.slice(i + 1).find((k) => k.v === 1);
      expect(open && open.t - start).toBeGreaterThan(8);
    }
  });

  test("falls 3 to 6 s apart round the loop, with a double now and then", () => {
    const at = starts(scale.map((k) => ({ t: k.frame / FPS, v: k.value })));
    expect(at.length).toBeGreaterThan(2);
    checkGaps(gaps(at, length), true);
  });

  test("leaves the lids, and the arches that carve a smile, outside the Blink node, so a blink never carries them down", () => {
    const [from, to] = blinkNode("0:121");
    const lids = RML.indexOf('<Shape name="Lids" id="0:603">');
    expect(lids).toBeGreaterThan(0);
    expect(lids > from && lids < to).toBe(false);
    // The eyes and their rims still close inside it, clipped to the lids.
    expect(RML.slice(from, to)).toContain(
      '<Shape x="-100" y="0" name="Eye Left">',
    );
    expect(RML.slice(from, to)).toContain('sourceId="0:603"');
  });

  test("holds the eyes open, top-down offset and all, in Eyes Open", () => {
    const open = timeline("Eyes Open", "0:29");
    expect(keys(open, "0:121", "scaleY")).toEqual([{ value: 1, frame: 0 }]);
    expect(keys(open, "0:121", "y")).toEqual([{ value: 0, frame: 0 }]);
  });
});

describe("Greeting's follow arm", () => {
  const follow = keys(timeline("Greeting", "0:320"), "0:132", "rotation");

  test("lifts the other arm a little while the hand waves, and settles it back at rest", () => {
    expect(follow[0]).toEqual({ value: 0, frame: 0 });
    expect(follow.at(-1)?.value).toBe(0);
    const lifted = follow.slice(1, -1).map((k) => k.value);
    expect(lifted.length).toBeGreaterThan(2);
    for (const v of lifted) {
      expect(v).toBeLessThan(0);
      expect(v).toBeGreaterThan(-0.3);
    }
  });

  test("is the 3D Pip's too, frame for frame (radians as degrees)", () => {
    const port = parseChannel(
      CLIP_TABLES.greeting?.channels["ArmRight.r.z"] ?? "",
    );
    expect(port.map((k) => Math.round(k.t * FPS))).toEqual(
      follow.map((k) => k.frame),
    );
    port.forEach((k, i) => {
      expect(k.v[0]).toBeCloseTo(((follow[i]?.value ?? 0) * 180) / Math.PI, 1);
    });
  });
});

describe("the 3D Pip's blinks", () => {
  const shapeOf = (keyed: readonly { t: number }[]) =>
    keyed.map((k) => Math.round(k.t * FPS));

  test.each([
    ["idle", true],
    ["thinking", false],
    ["sleep", false],
  ] as const)(
    "%s closes the eyes top-down as the rig does, 3 to 6 s apart round its loop",
    (clip, double) => {
      const table = CLIP_TABLES[clip];
      if (table === undefined) throw new Error(`no clip ${clip}`);
      const scale = parseChannel(table.channels["Eyes.s.y"] ?? "");
      const down = parseChannel(table.channels["Eyes.t.y"] ?? "");
      expect(shapeOf(down)).toEqual(shapeOf(scale));
      scale.forEach((k, i) => {
        expect(down[i]?.v[0]).toBeCloseTo(
          -EYE_HALF * (1 - (k.v[0] ?? 1)) * RIG_UNIT,
          3,
        );
      });
      const at = starts(scale.map((k) => ({ t: k.t, v: k.v[0] ?? 1 })));
      // A loop shorter than 6 s blinks once, its length apart.
      checkGaps(gaps(at, table.length), double);
      // Each blink is the rig's: the same frames from its start.
      const rig = keys(timeline("Blink", "0:22"), "0:121", "scaleY");
      const first = rig.findIndex(
        (k, i) => k.value === 1 && (rig[i + 1]?.value ?? 1) < 1,
      );
      const rigShape = rig
        .slice(first, first + 4)
        .map((k) => k.frame - (rig[first]?.frame ?? 0));
      const begin = scale.findIndex((k) => k.t === at[0]);
      const ours = shapeOf(scale.slice(begin, begin + 4));
      expect(ours.map((f) => f - (ours[0] ?? 0))).toEqual(rigShape);
      expect(scale[begin + 1]?.v[0]).toBe(rig[first + 1]?.value);
    },
  );
});
