# Financial Life-Coach Agent — MVP (Tier 1–3 Autonomy)

A permission-based AI financial life-coach: it learns a user's goals, values, and
behavior from linked accounts, reconciles what they say against what their data
shows, and progressively earns the authority to act on their behalf — within
explicit, user-set, per-action-category boundaries. This is not a budgeting
tracker.

Brokerage and crypto/self-custody execution are explicitly out of scope for this
build. The permission/autonomy architecture (Tiers 1–3) is rail-agnostic by
design — see [`server/src/autonomy/executionRail.ts`](server/src/autonomy/executionRail.ts)
— so a future non-bank execution rail (e.g. a brokerage trade API or an XRPL
payment rail) can register as a new `ExecutionRail` + action-category and plug
into the existing tier/boundary/notice machinery without touching it.

## Repo layout

```
server/   Node.js + TypeScript API: data layer, reconciliation engine,
          preference model, autonomy/tier engine, strategy-resolution engine,
          Claude tool-calling agent orchestration, Plaid/Unit adapters.
app/      Expo (React Native + TypeScript) mobile app: onboarding, dashboard,
          persistent chat layer, reconciliation/action cards, trust ledger.
```

## How the build maps to the spec

| Spec section | Code |
|---|---|
| §1 Tech stack | `server/src/adapters/plaid`, `server/src/adapters/unit`, `server/src/agent`, `server/src/data` |
| §2 Onboarding (10 Qs) | `server/src/onboarding` |
| §3 Account linking strategy | `server/src/adapters/accounts.routes.ts` (`linkTrigger` field), `app/src/screens/OnboardingScreen.tsx` |
| §4 Reconciliation phase, objectives 1–10 | `server/src/reconciliation/*` (one file per objective — see comments at the top of each) |
| §5 Preference-modeling layer | `server/src/preferenceModel/preferenceModel.ts` |
| §6 Permission/autonomy architecture (Tiers 1–3) | `server/src/autonomy/*` |
| §7 Strategy-Resolution Engine | `server/src/strategyEngine/strategyResolutionEngine.ts` |
| §8 UI/UX | `app/src/screens`, `app/src/components` |

## Running the server

```bash
cd server
cp .env.example .env   # fill in ANTHROPIC_API_KEY to enable the chat agent
npm install
npm run dev             # http://localhost:4000
npm test                 # vitest — reconciliation, tiers, boundaries, strategy engine
```

Plaid and Unit both default to realistic **mock adapters** (`PLAID_ADAPTER=mock`
in `.env.example`) so the whole reconciliation → autonomy → strategy pipeline
runs end-to-end with no external credentials. Set `PLAID_ADAPTER=sandbox` plus
`PLAID_CLIENT_ID`/`PLAID_SECRET` to hit real Plaid sandbox data instead — both
adapters implement the same `PlaidAdapter` interface
(`server/src/adapters/plaid/PlaidAdapter.interface.ts`), so nothing else changes.
The Claude agent chat endpoint (`POST /api/users/:userId/agent/chat`) requires
`ANTHROPIC_API_KEY`; every other endpoint works without it.

## Running the app

```bash
cd app
npm install
npm start                # opens Expo dev tools; press w/i/a for web/iOS/Android
```

Set `EXPO_PUBLIC_API_URL` if the server isn't at `http://localhost:4000/api`.

## Design decisions worth knowing about

- **Provenance everywhere.** Every fact the agent knows lives in a `Field<T>`
  (`server/src/models/types.ts`) carrying `source` (stated/confirmed/inferred/
  unverified), `confidence`, and timestamps — nothing collapses into a bare
  value once it's something the agent reasons or acts on.
- **The agent never sees raw transaction dumps.** `agentOrchestrator.ts` gives
  Claude a tool-calling surface (`agent/tools.ts`) that reads/writes the
  Reconciled Baseline Profile; all the actual number-crunching happens in
  deterministic TypeScript (reconciliation/preference/strategy engines), not
  inside the model's reasoning.
- **Tolerance bands, not exact matches, for reconciliation** (objective 3),
  and **relative, self-referential thresholds, never fixed dollar amounts**,
  for spending/anomaly judgments (objectives 5, 7, and all of §5) — every
  comparison is against that user's own history.
- **Tier progression is per action-category and downgrades, not pauses,** on
  opt-out/reversal (`autonomy/trustDynamics.ts`) — see the tests in
  `server/src/test/tiers.test.ts` for the exact behavior.
- **The Strategy-Resolution Engine hard-refuses to run on a partial profile**
  (`ProfileNotReconciledError`) — it's gated on `profile.reconciliationComplete`.
