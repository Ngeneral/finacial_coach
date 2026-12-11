import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { theme } from "../theme/theme";

export interface AccountExpansionCardProps {
  message: string;
  onLink: () => void;
  onNotNow: () => void;
}

/**
 * Section 3: contextual account-linking ask — never a blanket "link
 * everything" screen. Styled distinctly from both reconciliation findings
 * and Tier action offers since this is neither a confirm/correct nor a
 * standing-permission decision; it's a one-off "want to connect this too?"
 */
export function AccountExpansionCard({ message, onLink, onNotNow }: AccountExpansionCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>Account linking</Text>
      <Text style={styles.body}>{message}</Text>
      <View style={styles.row}>
        <Pressable style={styles.linkBtn} onPress={onLink}>
          <Text style={styles.linkText}>Link it</Text>
        </Pressable>
        <Pressable style={styles.notNowBtn} onPress={onNotNow}>
          <Text style={styles.notNowText}>Not now</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing(2),
    marginVertical: theme.spacing(1),
  },
  eyebrow: {
    color: theme.colors.accent,
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: theme.spacing(0.5),
  },
  body: { color: theme.colors.textPrimary, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: "row", gap: theme.spacing(1), marginTop: theme.spacing(1.5) },
  linkBtn: { backgroundColor: theme.colors.accent, paddingVertical: theme.spacing(1), paddingHorizontal: theme.spacing(1.5), borderRadius: theme.radius.sm },
  linkText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  notNowBtn: { borderWidth: 1, borderColor: theme.colors.border, paddingVertical: theme.spacing(1), paddingHorizontal: theme.spacing(1.5), borderRadius: theme.radius.sm },
  notNowText: { color: theme.colors.textSecondary, fontWeight: "600", fontSize: 13 },
});
