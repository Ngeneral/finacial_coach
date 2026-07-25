export const theme = {
  colors: {
    background: "#0F1115",
    surface: "#1A1D24",
    surfaceRaised: "#22262F",
    textPrimary: "#F2F3F5",
    textSecondary: "#9AA1AC",
    accent: "#5B8DEF",
    // Confirmations render warm/affirming; contradictions render neutral/soft — never punitive.
    confirmationBg: "#1F2E22",
    confirmationBorder: "#3E7C4A",
    openQuestionBg: "#1E2430",
    openQuestionBorder: "#3A4356",
    warning: "#D9A441",
    danger: "#C4564B",
    border: "#2A2E37",
  },
  spacing: (n: number) => n * 8,
  radius: { sm: 8, md: 12, lg: 20 },
};

export type Theme = typeof theme;
