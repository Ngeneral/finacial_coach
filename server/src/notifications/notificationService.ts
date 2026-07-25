/**
 * Push notification stub. Proactive coaching and pre-execution notices are
 * meant to deep-link directly into the relevant chat card (Section 8), not
 * a generic "open the app" nudge — deepLinkPath carries that.
 */

export interface PushNotification {
  userId: string;
  title: string;
  body: string;
  deepLinkPath: string; // e.g. "/chat/finding/abc123" or "/chat/action/xyz789"
  sentAt: string;
}

const outbox: PushNotification[] = [];

export function sendPushNotification(n: Omit<PushNotification, "sentAt">): PushNotification {
  const full = { ...n, sentAt: new Date().toISOString() };
  outbox.push(full);
  // eslint-disable-next-line no-console
  console.log(`[push] -> ${n.userId}: ${n.title} (${n.deepLinkPath})`);
  return full;
}

export function getOutbox(userId: string): PushNotification[] {
  return outbox.filter((n) => n.userId === userId);
}
