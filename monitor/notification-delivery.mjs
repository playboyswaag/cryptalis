export function validateNotificationDelivery(result) {
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    throw new Error("Notification service returned an invalid delivery summary.");
  }
  const readCount = key => {
    const value = result[key] ?? 0;
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  };
  const sent = readCount("sent");
  const failed = readCount("failed");
  const skipped = readCount("skipped");
  if (sent === null || failed === null || skipped === null) {
    throw new Error("Notification service returned invalid delivery counters.");
  }
  // An alert for which every subscriber was already marked delivered is a
  // completed retry, not a failed delivery. Only the empty 0/0/0 case means
  // there were no registered recipients.
  if (sent === 0 && skipped === 0 && failed === 0) {
    throw new Error("No Telegram subscribers received the notification. Check user registration and that each user has started the bot.");
  }
  if (failed > 0) {
    throw new Error("Telegram delivery was partial: " + failed + " subscriber(s) failed. Check Worker logs before treating this alert as fully delivered.");
  }
  return { sent, failed, skipped };
}
