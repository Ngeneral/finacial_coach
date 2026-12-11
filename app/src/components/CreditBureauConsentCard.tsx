import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { theme } from "../theme/theme";

export interface CreditBureauConsentCardProps {
  message: string;
  onGrant: () => void;
  onDecline: () => void;
}

/**
 * Section 3: credit bureau access is a separate, later consent step with
 * its own clear disclosure of what a pull does and doesn't affect — it
 * never appears during onboarding, only once the reconciled profile shows
 * debt is an active concern.
 */
export function CreditBureauConsentCard({ message, onGrant, onDecline }: CreditBureauConsentCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>Credit report access — optional</Text>
      <Text style={styles.body}>{message}</Text>
      <View style={styles.row}>
        <Pressable style={styles.grantBtn} onPress={onGrant}>
          <Text style={styles.grantText}>Yes, soft-pull it</Text>
        </Pressable>
        <Pressable style={styles.declineBtn} onPress={onDecline}>
          <Text style={styles.declineText}>No thanks</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.warning,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing(2),
    marginVertical: theme.spacing(1),
  },
  eyebrow: {
    color: theme.colors.warning,
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: theme.spacing(0.5),
  },
  body: { color: theme.colors.textPrimary, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: "row", gap: theme.spacing(1), marginTop: theme.spacing(1.5) },
  grantBtn: { backgroundColor: theme.colors.accent, paddingVertical: theme.spacing(1), paddingHorizontal: theme.spacing(1.5), borderRadius: theme.radius.sm },
  grantText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  declineBtn: { borderWidth: 1, borderColor: theme.colors.border, paddingVertical: theme.spacing(1), paddingHorizontal: theme.spacing(1.5), borderRadius: theme.radius.sm },
  declineText: { color: theme.colors.textSecondary, fontWeight: "600", fontSize: 13 },
});
