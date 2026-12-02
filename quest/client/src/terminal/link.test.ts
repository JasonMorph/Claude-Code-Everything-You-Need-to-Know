// A built-in terminal's link (terminal/link.ts) and Insert (active.ts).
import { afterEach, describe, expect, test, vi } from "vitest";
import { pasteInto, setActive } from "./active";
import {
  CHUNK_BYTES,
  PROTOCOL,
  TAKEN,
  insertable,
  linkTerminal,
  type LinkEnd,
} from "./link";

class FakeSocket extends EventTarget {
  static OPEN = 1;
  static made: FakeSocket[] = [];
  readyState = 0;
  binaryType = "blob";
  sent: unknown[] = [];
  closed = false;
  constructor(
    readonly url: string,
    readonly protocols: string[],
  ) {
    super();
    FakeSocket.made.push(this);
  }
  send(data: unknown) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
  }
  open() {
    this.readyState = 1;
    this.dispatchEvent(new Event("open"));
  }
  message(data: unknown) {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.dispatchEvent(new CloseEvent("close", { code }));
  }
}

afterEach(() => {
  FakeSocket.made = [];
});

function link() {
  const output: Uint8Array[] = [];
  const ends: LinkEnd[] = [];
  const lessons: (string | null)[] = [];
  const l = linkTerminal({
    id: 2,
    cols: 100,
    rows: 30,
    secret: "s3cret",
    host: "127.0.0.1:4747",
    onOutput: (bytes) => output.push(bytes),
    onOpened: (lesson) => lessons.push(lesson),
    onEnd: (end) => ends.push(end),
    WebSocket: FakeSocket as unknown as typeof WebSocket,
  });
  const socket = FakeSocket.made.at(-1);
  if (!socket) throw new Error("no socket");
  return { l, socket, output, ends, lessons };
}

describe("a terminal's link", () => {
  test("asks for its terminal at its size, offering the secret beside the app's protocol", () => {
    const { socket } = link();
    expect(socket.url).toBe(
      "ws://127.0.0.1:4747/api/terminal?id=2&cols=100&rows=30",
    );
    expect(socket.protocols).toEqual([PROTOCOL, "s3cret"]);
    expect(socket.binaryType).toBe("arraybuffer");
  });

  test("sends typed text as bytes and sizes as text, only once open", () => {
    const { l, socket } = link();
    l.send("early");
    expect(socket.sent).toEqual([]);
    socket.open();
    l.send("ls\r");
    l.resize(120, 40);
    expect(new TextDecoder().decode(socket.sent[0] as Uint8Array)).toBe("ls\r");
    expect(socket.sent[1]).toBe('{"type":"resize","cols":120,"rows":40}');
  });

  test("sends a long paste in pieces under the app's cap, in order", () => {
    const { l, socket } = link();
    socket.open();
    const text = "é".repeat(CHUNK_BYTES) + "end";
    l.send(text);
    const pieces = socket.sent as Uint8Array[];
    expect(pieces).toHaveLength(3);
    expect(pieces.every((p) => p.length <= CHUNK_BYTES)).toBe(true);
    const whole = new Uint8Array(pieces.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of pieces) {
      whole.set(p, at);
      at += p.length;
    }
    expect(new TextDecoder().decode(whole)).toBe(text);
  });

  test("passes output on, and ends once: on exit, on a refusal before open, or on a drop", () => {
    const shown = link();
    shown.socket.open();
    shown.socket.message(new TextEncoder().encode("hi").buffer);
    expect(new TextDecoder().decode(shown.output[0])).toBe("hi");
    shown.socket.message('{"type":"exit","code":3}');
    shown.socket.drop();
    expect(shown.ends).toEqual([{ kind: "exit", code: 3 }]);

    const refused = link();
    refused.socket.drop();
    expect(refused.ends).toEqual([{ kind: "refused" }]);

    const unavailable = link();
    unavailable.socket.open();
    unavailable.socket.message('{"type":"unavailable"}');
    expect(unavailable.ends).toEqual([{ kind: "unavailable" }]);

    const taken = link();
    taken.socket.open();
    taken.socket.drop(TAKEN);
    expect(taken.ends).toEqual([{ kind: "taken" }]);

    const dropped = link();
    dropped.socket.open();
    dropped.socket.message("not json");
    dropped.socket.drop();
    expect(dropped.ends).toEqual([{ kind: "dropped" }]);
  });

  test("says which Lesson's folder the shell started in, and asks for a hang-up", () => {
    const { l, socket, lessons, ends } = link();
    socket.open();
    socket.message('{"type":"opened","lesson":"b-2"}');
    socket.message('{"type":"opened","lesson":null}');
    l.hangUp();
    expect(lessons).toEqual(["b-2", null]);
    expect(socket.sent).toEqual(['{"type":"hangup"}']);
    expect(ends).toEqual([]);
  });

  test("closing it is not an end the page shows", () => {
    const { l, socket, ends } = link();
    l.close();
    socket.drop();
    expect(socket.closed).toBe(true);
    expect(ends).toEqual([]);
  });
});

describe("Insert", () => {
  test("takes every control character out but tab and newline", () => {
    expect(insertable("echo hi\tthere\n\u001b[201~\u0003\u007f\u009bend")).toBe(
      "echo hi\tthere\n[201~end",
    );
  });

  test("pastes into the step's terminal, else Terminal 1, and says when none is open", () => {
    const one = vi.fn();
    const two = vi.fn();
    expect(pasteInto(1, "x")).toBe(false);
    setActive(1, one);
    setActive(2, two);
    expect(pasteInto(2, "to two")).toBe(true);
    expect(pasteInto(null, "to one")).toBe(true);
    setActive(2, null);
    expect(pasteInto(2, "back to one")).toBe(true);
    expect(two.mock.calls).toEqual([["to two"]]);
    expect(one.mock.calls).toEqual([["to one"], ["back to one"]]);
    setActive(1, null);
  });
});
