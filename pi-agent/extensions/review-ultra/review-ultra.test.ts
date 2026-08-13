import assert from "node:assert/strict";
import test from "node:test";
import {
  REVIEW_ULTRA_CATEGORIES,
  REVIEW_ULTRA_MODEL,
  composeUltraReviewPrompt,
  loadUltraReviewInstructions,
  loadUltraReviewRubric,
} from "./index.ts";

const EXPECTED_CATEGORIES = [
  "Correctness & regressions",
  "Compatibility & contracts",
  "Design clarity & abstractions",
  "Dependencies & architecture",
  "Reliability & boundaries",
  "Tests & test coherence",
  "Edge cases & concurrency",
  "Security & privacy",
  "Performance & resources",
  "Documentation & operability",
];

test("defines one reviewer for every ultra review category", () => {
  assert.deepEqual(
    REVIEW_ULTRA_CATEGORIES.map((category) => category.name),
    EXPECTED_CATEGORIES,
  );
  assert.ok(
    REVIEW_ULTRA_CATEGORIES.every((category) => category.focus.length > 80),
  );
});

test("uses Sol with medium reasoning", () => {
  assert.equal(REVIEW_ULTRA_MODEL, "openai-codex/gpt-5.6-sol:medium");
});

test("loads an independent specialist rubric", async () => {
  const rubric = await loadUltraReviewRubric();

  assert.match(rubric, /^# Ultra Code Review Rubric\n/);
  assert.match(rubric, /causal chain/i);
  assert.match(rubric, /Do not assign an overall verdict/i);
  assert.equal(rubric, rubric.trim());
});

test("loads the ultra-review coordinator instructions", async () => {
  const instructions = await loadUltraReviewInstructions();

  assert.match(instructions, /^# Ultra Review Coordinator\n/);
  assert.equal(instructions, instructions.trim());
});

test("builds a complete orchestration prompt", async () => {
  const instructions = await loadUltraReviewInstructions();
  const prompt = composeUltraReviewPrompt({
    targetPrompt: "TARGET",
    projectGuidelines: "PROJECT",
    reviewRubric: "ULTRA_RUBRIC",
    coordinatorInstructions: instructions,
  });

  assert.ok(prompt.indexOf("TARGET") < prompt.indexOf("PROJECT"));
  assert.ok(prompt.indexOf("PROJECT") < prompt.indexOf("ULTRA_RUBRIC"));
  for (const category of EXPECTED_CATEGORIES) {
    assert.match(
      prompt,
      new RegExp(category.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );
  }
  assert.match(prompt, /exactly one initial sub-agent per category/i);
  assert.match(prompt, /single assistant turn/i);
  assert.match(prompt, /retry.*once/i);
  assert.match(prompt, /partial coverage/i);
  assert.match(prompt, /deduplicate/i);
  assert.match(prompt, /Verdict: (?:correct|needs attention|incomplete)/);
  assert.match(
    prompt,
    new RegExp(REVIEW_ULTRA_MODEL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
  );
});
