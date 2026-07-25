export type SelectMode = "single" | "multi";

export interface OnboardingOption {
  id: string;
  label: string;
}

export interface OnboardingQuestion {
  id: string;
  order: number;
  prompt: string;
  mode: SelectMode;
  options: OnboardingOption[];
  allowOther: true;
  helperText?: string;
}

/**
 * Section 2's 10-question flow. Sequenced low-stakes -> more revealing.
 * Single-select forces a prioritization signal (no "all of the above").
 * Multi-select is list-building, not prioritization (Q4, Q9).
 */
export const ONBOARDING_QUESTIONS: OnboardingQuestion[] = [
  {
    id: "q1_goal",
    order: 1,
    prompt: "What are you working toward right now, financially?",
    mode: "single",
    allowOther: true,
    options: [
      { id: "emergency_fund", label: "Building an emergency fund" },
      { id: "pay_down_debt", label: "Paying down debt" },
      { id: "save_for_purchase", label: "Saving for something specific" },
      { id: "grow_investments", label: "Growing my savings/investments" },
      { id: "just_stay_afloat", label: "Just trying to stay on top of things" },
    ],
  },
  {
    id: "q2_doing_well",
    order: 2,
    prompt: "What would \"doing well\" with money look like a year from now?",
    mode: "single",
    allowOther: true,
    options: [
      { id: "cushion", label: "Having a real cushion saved up" },
      { id: "debt_free_or_lower", label: "Debt gone, or a lot smaller" },
      { id: "less_stress", label: "Just feeling less stressed about it" },
      { id: "on_track_goal", label: "Hitting a specific goal I have in mind" },
      { id: "more_control", label: "Understanding where my money actually goes" },
    ],
  },
  {
    id: "q3_stress_trigger",
    order: 3,
    prompt: "What's the thing about money that stresses you out most right now?",
    mode: "single",
    allowOther: true,
    options: [
      { id: "not_enough", label: "Not having enough at the end of the month" },
      { id: "debt_weight", label: "The weight of my debt" },
      { id: "no_visibility", label: "Not knowing where it all goes" },
      { id: "unexpected_costs", label: "Unexpected costs throwing me off" },
      { id: "no_progress", label: "Feeling like I'm not making progress" },
    ],
  },
  {
    id: "q4_protected_spending",
    order: 4,
    prompt: "Is there something you spend on you'd never want to cut, even if money got tight?",
    mode: "multi",
    allowOther: true,
    options: [
      { id: "dining_out", label: "Eating out / coffee" },
      { id: "travel", label: "Travel" },
      { id: "hobbies", label: "Hobbies" },
      { id: "family_support", label: "Supporting family" },
      { id: "fitness", label: "Fitness / wellness" },
      { id: "subscriptions", label: "Subscriptions I actually use" },
      { id: "self_care", label: "Self-care" },
    ],
  },
  {
    id: "q5_unexpected_reaction",
    order: 5,
    prompt: "When an unexpected expense hits, what's your gut reaction?",
    mode: "single",
    allowOther: true,
    options: [
      { id: "handle_it", label: "I can handle it, I have a buffer" },
      { id: "stressed_but_manage", label: "It stresses me out, but I manage" },
      { id: "credit_card", label: "It goes on a credit card" },
      { id: "panic", label: "Honestly, I panic a bit" },
      { id: "ask_for_help", label: "I have to ask someone for help" },
    ],
  },
  {
    id: "q6_risk_tolerance",
    order: 6,
    prompt: "How do you feel about risk with your money?",
    mode: "single",
    allowOther: true,
    options: [
      { id: "very_cautious", label: "Very cautious — I don't want to lose anything" },
      { id: "somewhat_cautious", label: "Somewhat cautious, but open to some risk" },
      { id: "balanced", label: "Balanced — comfortable with ups and downs" },
      { id: "risk_seeking", label: "I'm comfortable taking on real risk for real upside" },
      { id: "not_sure", label: "Honestly not sure" },
    ],
  },
  {
    id: "q7_confidence",
    order: 7,
    prompt: "How confident do you feel about your finances day to day?",
    mode: "single",
    allowOther: true,
    options: [
      { id: "very_confident", label: "Very confident" },
      { id: "mostly_confident", label: "Mostly confident" },
      { id: "unsure", label: "Unsure a lot of the time" },
      { id: "overwhelmed", label: "Honestly overwhelmed" },
    ],
  },
  {
    id: "q8_coaching_style",
    order: 8,
    prompt: "When it comes to managing money, which sounds most like you?",
    mode: "single",
    allowOther: true,
    options: [
      { id: "planner", label: "I'm a planner — I like to map things out" },
      { id: "tell_me_what_to_do", label: "Tell me what to do and I'll do it" },
      { id: "learn_as_i_go", label: "I learn as I go" },
      { id: "handle_it_for_me", label: "Honestly, I'd like you to just handle it for me" },
    ],
  },
  {
    id: "q9_usefulness_drivers",
    order: 9,
    prompt: "What would make this actually useful to you, not just another app?",
    mode: "multi",
    allowOther: true,
    options: [
      { id: "clear_picture", label: "A clear picture of where I stand" },
      { id: "less_manual_tracking", label: "Not having to manually track everything" },
      { id: "someone_watching", label: "Knowing someone/something is watching for problems" },
      { id: "debt_plan", label: "A real plan for my debt" },
      { id: "nonjudgmental", label: "Not feeling judged about my spending" },
      { id: "automation", label: "Actually doing things for me, not just telling me" },
    ],
  },
  {
    id: "q10_curiosity",
    order: 10,
    prompt:
      "Once your accounts are connected, what's one thing you're most curious to find out about your own money?",
    mode: "single",
    allowOther: true,
    helperText:
      "We'll answer this directly as the very first thing we show you after you link an account.",
    options: [
      { id: "where_it_goes", label: "Where it actually all goes each month" },
      { id: "afford_more", label: "Whether I could afford to save more" },
      { id: "debt_free_when", label: "When I could realistically be debt-free" },
      { id: "wasting_money", label: "If I'm wasting money on something I don't realize" },
      { id: "on_track", label: "Whether I'm on track for my goal" },
    ],
  },
];

export const PLAID_LINK_DISCLOSURE =
  "Linking more accounts helps us give you sharper, more useful answers — the more we can see, the fewer blind spots there are between what you're trying to do and what we can actually help with.";
