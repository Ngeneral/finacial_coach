import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { theme } from "../theme/theme";

export interface ReconciliationCardProps {
  observedPattern: string;
  verdict: "confirmed" | "contradicted" | "unverified";
  statedAnswer?: string;
  onConfirm?: () => void;
  onCorrect?: () => void;
}

/**
 * Section 8: reconciliation findings render as individual cards with a
 * lightweight confirm/correct interaction (not a form), visually
 * differentiated — warm/affirming for confirmations, neutral/soft for
 * open questions. Contradictions are never styled as errors/warnings —
 * that would read as a correction, which the whole system is built to avoid.
 */
export function ReconciliationCard({ observedPattern, verdict, statedAnswer, onConfirm, onCorrect }: ReconciliationCardProps) {
  const isConfirmation = verdict === "confirmed";
  const bg = isConfirmation ? theme.colors.confirmationBg : theme.colors.openQuestionBg;
  const border = isConfirmation ? theme.colors.confirmationBorder : theme.colors.openQuestionBorder;

  return (
    <View style={[styles.card, { backgroundColor: bg, borderColor: border }]}>
      <Text style={styles.eyebrow}>{isConfirmation ? "Confirmed" : "Worth a look"}</Text>
      {statedAnswer ? <Text style={styles.stated}>You said: "{statedAnswer}"</Text> : null}
      <Text style={styles.body}>{observedPattern}</Text>
      {!isConfirmation && (onConfirm || onCorrect) ? (
        <View style={styles.row}>
          {onConfirm ? (
            <Pressable style={styles.actionBtn} onPress={onConfirm}>
              <Text style={styles.actionText}>Yep, that's right</Text>
            </Pressable>
          ) : null}
          {onCorrect ? (
            <Pressable style={[styles.actionBtn, styles.actionBtnSecondary]} onPress={onCorrect}>
              <Text style={styles.actionText}>Not quite</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: theme.radius.md,
    borderWidth: 1,
    padding: theme.spacing(2),
    marginVertical: theme.spacing(1),
  },
  eyebrow: {
    color: theme.colors.textSecondary,
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: theme.spacing(0.5),
  },
  stated: { color: theme.colors.textSecondary, fontSize: 13, marginBottom: theme.spacing(0.5), fontStyle: "italic" },
  body: { color: theme.colors.textPrimary, fontSize: 15, lineHeight: 21 },
  row: { flexDirection: "row", marginTop: theme.spacing(1.5), gap: theme.spacing(1) },
  actionBtn: {
    paddingVertical: theme.spacing(1),
    paddingHorizontal: theme.spacing(1.5),
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surfaceRaised,
  },
  actionBtnSecondary: { backgroundColor: "transparent", borderWidth: 1, borderColor: theme.colors.border },
  actionText: { color: theme.colors.textPrimary, fontSize: 13, fontWeight: "600" },
});
