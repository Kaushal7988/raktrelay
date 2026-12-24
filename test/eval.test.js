const { test } = require("node:test");
const assert = require("node:assert");
const { runEval } = require("../eval/run");

test("eval harness: all 50 simulated callers extract and match safely", () => {
  const { failures, total, passed } = runEval();
  assert.strictEqual(total, 50);
  assert.deepStrictEqual(
    failures.map((f) => `${f.caller.say} :: ${f.problems.join("; ")}`), []);
  assert.strictEqual(passed, 50);
});
