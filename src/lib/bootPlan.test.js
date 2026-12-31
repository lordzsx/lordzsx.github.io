import test from 'node:test';
import assert from 'node:assert/strict';
import { createBootPlan, FULL_STEPS, isStale } from './bootPlan.js';

test('the logo fills step by step and is full only at the end', () => {
  const plan = createBootPlan(FULL_STEPS);
  let last = plan.percent;
  assert.ok(last > 0 && last < 15);
  for (const { name } of [...FULL_STEPS].reverse()) {
    assert.equal(plan.finished, false);
    assert.equal(plan.done(name), true);
    assert.ok(plan.percent > last);
    last = plan.percent;
  }
  assert.equal(plan.percent, 100);
  assert.equal(plan.finished, true);
  assert.equal(plan.next, null);
});

test('a step counts once', () => {
  const plan = createBootPlan(FULL_STEPS);
  plan.done('account');
  const { percent } = plan;
  assert.equal(plan.done('account'), false);
  assert.equal(plan.percent, percent);
});

test('data older than this opening is stale, whatever its age', () => {
  const now = 1_000_000;
  assert.equal(isStale(now - 10, 5000, now - 5, now), true);
  assert.equal(isStale(now - 10, 5000, now - 50, now), false);
  // The app was only left: the normal age rule.
  assert.equal(isStale(now - 10, 5000, 0, now), false);
  assert.equal(isStale(now - 6000, 5000, 0, now), true);
  assert.equal(isStale(0, 5000, 0, now), true);
});
