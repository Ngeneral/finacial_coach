import type { DebtLineItem, ReconciledBaselineProfile } from "../models/types.js";
import type { ActionOffer } from "./actionOffers.js";

/**
 * Objective 6 — debt facts presented plainly, without resolving them. Each
 * debt stays its own line item; never a collapsed total. Order: what's
 * owed -> real monthly cost in plain dollars -> what's currently being
 * paid. Framed explicitly as information-gathering, not diagnosis — the
 * full weigh-in only happens in the Strategy-Resolution Engine (Section 7)
 * once the profile is fully reconciled.
 */

export interface DebtFactsLine {
  label: string;
  owed: string;
  monthlyRealCost: string;
  currentlyPaying: string;
  apr: string;
}

export interface DebtFactsPresentation {
  intro: string;
  lines: DebtFactsLine[];
  closingNote: string;
  actionOffer?: ActionOffer;
}

export function buildDebtFactsPresentation(
  profile: ReconciledBaselineProfile,
  debts: DebtLineItem[]
): DebtFactsPresentation {
  const literacy = profile.riskAndLiteracy.literacyLevel.value;
  const simple = literacy === "beginner";

  const intro = simple
    ? "Here's what your debt actually looks like, in plain numbers. I'm not going to tell you what to do with this yet — just laying it out clearly first."
    : "Here's the current debt picture, itemized. I'm holding off on a recommendation here — this is purely information-gathering.";

  const lines: DebtFactsLine[] = debts.map((d) => ({
    label: d.label,
    owed: `$${d.balance.value.toLocaleString()}`,
    monthlyRealCost: `$${d.monthlyRealCost.value.toFixed(2)}/month in interest at ${d.apr.value}% APR`,
    currentlyPaying: `$${d.currentPayment.value.toLocaleString()}/month currently`,
    apr: `${d.apr.value}%`,
  }));

  const closingNote = simple
    ? "If you want, I can just make sure none of these ever get missed automatically — nothing else changes."
    : "Whenever you're ready to talk strategy on this, I can walk through the tradeoffs — happy to hold off until then.";

  const anyMissablePayment = debts.some((d) => d.minimumPayment.value > 0);
  const actionOffer: ActionOffer | undefined = anyMissablePayment
    ? {
        actionCategory: "minimum_payment_autopay",
        title: "Want me to make sure you never miss a minimum payment?",
        description:
          "I'll automatically cover just the minimum payment on each debt a couple of days before it's due, from your checking account. Nothing beyond the minimum — you're still in control of anything extra.",
        reasoning: "Missing a minimum payment risks fees and credit damage; covering just the minimum is a small, reversible, single-purpose action.",
        tier: 1,
        reversible: true,
      }
    : undefined;

  return { intro, lines, closingNote, actionOffer };
}
