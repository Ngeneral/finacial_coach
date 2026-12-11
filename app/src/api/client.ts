/**
 * Thin REST client for the financial-coach-server API. Base URL is
 * configurable via EXPO_PUBLIC_API_URL so it can point at a local dev
 * server, a staging box, etc. without a rebuild.
 */

const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API ${res.status}: ${body}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getOnboardingQuestions: () => request<{ questions: any[]; plaidLinkDisclosure: string }>("/questions"),
  postOnboardingAnswer: (userId: string, body: { questionId: string; value: string | string[]; otherText?: string }) =>
    request(`/users/${userId}/onboarding/answers`, { method: "POST", body: JSON.stringify(body) }),
  getOnboardingStatus: (userId: string) => request<{ answers: any[]; complete: boolean }>(`/users/${userId}/onboarding/status`),

  createLinkToken: (userId: string) => request<{ linkToken: string }>(`/users/${userId}/plaid/link-token`, { method: "POST" }),
  exchangePublicToken: (
    userId: string,
    publicToken: string,
    linkTrigger?: string,
    accountKinds?: string[],
    expansionPromptId?: string
  ) =>
    request<{ profile: any; spendingMap: any }>(`/users/${userId}/plaid/exchange`, {
      method: "POST",
      body: JSON.stringify({ publicToken, linkTrigger, accountKinds, expansionPromptId }),
    }),
  getAccounts: (userId: string) => request<{ accounts: any[] }>(`/users/${userId}/accounts`),

  // Section 3 — contextual account-expansion prompts.
  getNextExpansionPrompt: (userId: string) => request<{ prompt: any | null }>(`/users/${userId}/accounts/expansion-prompts/next`),
  deliverExpansionPrompt: (userId: string, promptId: string) =>
    request(`/users/${userId}/accounts/expansion-prompts/${promptId}/deliver`, { method: "POST" }),
  dismissExpansionPrompt: (userId: string, promptId: string) =>
    request(`/users/${userId}/accounts/expansion-prompts/${promptId}/dismiss`, { method: "POST" }),

  // Section 3 — credit bureau consent (separate, later, triggered step).
  getCreditBureauStatus: (userId: string) => request<{ consent: any }>(`/users/${userId}/credit-bureau/status`),
  offerCreditBureauConsent: (userId: string) =>
    request<{ offer: { message: string }; consent: any }>(`/users/${userId}/credit-bureau/offer`, { method: "POST" }),
  respondToCreditBureauConsent: (userId: string, granted: boolean) =>
    request<{ consent: any }>(`/users/${userId}/credit-bureau/consent`, {
      method: "POST",
      body: JSON.stringify({ granted }),
    }),

  getProfileSummary: (userId: string) => request<any>(`/users/${userId}/profile/summary`),
  getProfileFull: (userId: string) => request<any>(`/users/${userId}/profile/full`),
  getFirstInsight: (userId: string) => request<any>(`/users/${userId}/reconciliation/first-insight`),
  getDebtFacts: (userId: string) => request<any>(`/users/${userId}/reconciliation/debt-facts`),
  getNextFinding: (userId: string) => request<{ finding: any | null }>(`/users/${userId}/reconciliation/next-finding`),
  deliverFinding: (userId: string, findingId: string) =>
    request(`/users/${userId}/reconciliation/finding/${findingId}/deliver`, { method: "POST" }),
  respondToFinding: (userId: string, findingId: string, response: "confirmed" | "corrected" | "no_response") =>
    request(`/users/${userId}/reconciliation/finding/${findingId}/respond`, {
      method: "POST",
      body: JSON.stringify({ response }),
    }),
  getNextAnomaly: (userId: string) => request<{ anomaly: any | null; prompt: string | null }>(`/users/${userId}/reconciliation/next-anomaly`),
  respondToAnomaly: (userId: string, anomalyId: string, explanation: string, isOngoingPattern: boolean) =>
    request(`/users/${userId}/reconciliation/anomaly/${anomalyId}/respond`, {
      method: "POST",
      body: JSON.stringify({ explanation, isOngoingPattern }),
    }),

  recordFirstCheckpoint: (
    userId: string,
    actionCategory: string,
    outcome: "accepted" | "declined",
    declineReason?: string,
    declineReasonText?: string
  ) =>
    request(`/users/${userId}/reconciliation/first-checkpoint`, {
      method: "POST",
      body: JSON.stringify({ actionCategory, outcome, declineReason, declineReasonText }),
    }),

  getAutonomyHistory: (userId: string) => request<{ history: any[]; categoryStates: any[] }>(`/users/${userId}/autonomy/history`),
  getAutonomyCategories: (userId: string) => request<{ categories: any[] }>(`/users/${userId}/autonomy/categories`),
  logAutonomyAction: (userId: string, body: any) =>
    request(`/users/${userId}/autonomy/log`, { method: "POST", body: JSON.stringify(body) }),
  createPendingAction: (userId: string, body: any) =>
    request<{ pending: any }>(`/users/${userId}/autonomy/pending-action`, { method: "POST", body: JSON.stringify(body) }),
  optOutPendingAction: (pendingId: string, reason?: string) =>
    request<{ pending: any }>(`/pending-action/${pendingId}/opt-out`, { method: "POST", body: JSON.stringify({ reason }) }),

  resolveStrategy: (userId: string, body: { debtId: string; monthlyAmountAvailable: number; assumedAlternativeReturnPercent: number }) =>
    request<any>(`/users/${userId}/strategy/debt-vs-alternative`, { method: "POST", body: JSON.stringify(body) }),

  chat: (userId: string, message: string, history: any[]) =>
    request<{ reply: string; toolCalls: any[] }>(`/users/${userId}/agent/chat`, {
      method: "POST",
      body: JSON.stringify({ message, history }),
    }),
};
