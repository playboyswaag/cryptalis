import test from "node:test";
import assert from "node:assert/strict";
import { validateNotificationDelivery } from "../monitor/notification-delivery.mjs";

test("delivery succeeds when all subscribers already received the deduplicated alert", () => {
  assert.deepEqual(validateNotificationDelivery({ sent: 0, failed: 0, skipped: 3 }), {
    sent: 0, failed: 0, skipped: 3
  });
});

test("delivery succeeds when new sends and deduplicated recipients are mixed", () => {
  assert.deepEqual(validateNotificationDelivery({ sent: 1, failed: 0, skipped: 2 }), {
    sent: 1, failed: 0, skipped: 2
  });
});

test("delivery rejects an empty subscriber set", () => {
  assert.throws(
    () => validateNotificationDelivery({ sent: 0, failed: 0, skipped: 0 }),
    /No Telegram subscribers/
  );
});

test("delivery still fails when one or more recipients failed", () => {
  assert.throws(
    () => validateNotificationDelivery({ sent: 0, failed: 1, skipped: 2 }),
    /partial/
  );
});

test("delivery rejects malformed counters instead of coercing them", () => {
  for (const result of [
    { sent: "1", failed: 0, skipped: 0 },
    { sent: true, failed: 0, skipped: 0 },
    { sent: -1, failed: 0, skipped: 0 },
    { sent: 1.5, failed: 0, skipped: 0 },
    { sent: 1, failed: 0, skipped: Infinity }
  ]) {
    assert.throws(() => validateNotificationDelivery(result), /invalid delivery counters/);
  }
});
