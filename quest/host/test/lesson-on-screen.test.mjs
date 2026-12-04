// The host lays the Lesson on screen (live Local, L5): its lesson folders
// adapter shows the open Lesson before a turn's looks and Checks run, lays
// fresh files for a Lesson started again, and a lay that fails is a notice.
import { test } from "vitest";
import assert from "node:assert/strict";
import { fakeHost, turn } from "./scripted.mjs";

function recording({ fails = false } = {}) {
  const calls = [];
  return {
    calls,
    tries: 0,
    show(lesson) {
      this.tries += 1;
      if (fails) throw new Error("no room on the disk");
      if (calls.at(-1)?.join() !== `show,${lesson}`)
        calls.push(["show", lesson]);
    },
    reset(lesson) {
      calls.push(["reset", lesson]);
    },
  };
}

test("the Lesson on screen is shown from the first state, and Start again lays fresh files once it was played", async () => {
  const h = fakeHost();
  const lessons = recording();
  h.adapters.lessons = lessons;
  await h.host.open();
  assert.deepEqual(lessons.calls, [["show", "b-1"]]);
  h.host.dispatch({ type: "lesson.open", lesson: "b-1" });
  h.host.dispatch({ type: "lesson.start", help: "planned" });
  await turn();
  assert.deepEqual(
    lessons.calls,
    [["show", "b-1"]],
    "the same Lesson, laid once",
  );
  h.host.dispatch({ type: "lesson.restart", lesson: "b-1" });
  assert.deepEqual(lessons.calls.at(-1), ["reset", "b-1"]);
});

test("Start again on a Lesson never played changes no folder", async () => {
  const h = fakeHost();
  const lessons = recording();
  h.adapters.lessons = lessons;
  await h.host.open();
  h.host.dispatch({ type: "lesson.restart", lesson: "b-1" });
  assert.ok(!lessons.calls.some(([what]) => what === "reset"));
});

test("a Lesson that cannot be laid is one notice, tried once, and the app goes on", async () => {
  const h = fakeHost();
  const lessons = recording({ fails: true });
  h.adapters.lessons = lessons;
  await h.host.open();
  h.host.start();
  await h.clock.advance(5_000);
  await turn();
  assert.equal(lessons.tries, 1, "not tried again on every tick");
  assert.deepEqual(
    h.host
      .snapshot()
      .milestones.filter((m) => m.type === "notice")
      .map((m) => m.kind),
    ["lesson-folder"],
    "one notice, pending for a tab",
  );
  h.host.dispatch({ type: "lesson.open", lesson: "b-1" });
  assert.equal(h.host.snapshot().lesson.id, "b-1");
});
