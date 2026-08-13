import assert from "node:assert/strict";
import test from "node:test";
import {
  composeReviewPrompt,
  findReviewSessionState,
  loadReviewRubric,
} from "./index.ts";

test("finds the latest persisted review state", () => {
  const state = findReviewSessionState([
    {
      type: "custom",
      customType: "review-session",
      data: { active: true, originId: "origin" },
    },
    {
      type: "custom",
      customType: "review-session",
      data: { active: false },
    },
  ]);

  assert.deepEqual(state, { active: false });
});

test("loads and trims the Markdown review rubric", async () => {
  const rubric = await loadReviewRubric();

  assert.match(rubric, /^# Code Review Rubric\n/);
  assert.equal(rubric, rubric.trim());
});

test("places the target and project guidelines before the rubric", () => {
  const prompt = composeReviewPrompt("TARGET", "PROJECT", "RUBRIC");

  assert.ok(prompt.indexOf("TARGET") < prompt.indexOf("PROJECT"));
  assert.ok(prompt.indexOf("PROJECT") < prompt.indexOf("RUBRIC"));
  assert.match(
    prompt,
    /Project-specific guidelines refine the rubric and take precedence where they conflict\./,
  );
});

test("omits the project section when no project guidelines exist", () => {
  const prompt = composeReviewPrompt("TARGET", null, "RUBRIC");

  assert.doesNotMatch(prompt, /Project review guidelines/);
  assert.ok(prompt.indexOf("TARGET") < prompt.indexOf("RUBRIC"));
});
