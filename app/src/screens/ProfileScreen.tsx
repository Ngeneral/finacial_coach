import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../theme/theme";
import { useSession } from "../state/SessionContext";
import { api } from "../api/client";

const CONFIDENCE_LABEL: Record<string, string> = { low: "still learning this", medium: "fairly confident", high: "confident" };

/**
 * Objective 9's transparency mechanism: "here's what I understand about
 * you so far" — a user-facing view of the simplified profile, not just
 * internal state.
 */
export function ProfileScreen() {
  const { userId } = useSession();
  const [summary, setSummary] = useState<any | null>(null);

  useEffect(() => {
    api.getProfileSummary(userId).then(setSummary).catch(() => {});
  }, [userId]);

  if (!summary) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.subtle}>Nothing to show yet — link an account first.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={{ padding: theme.spacing(2) }}>
        <Text style={styles.heading}>Here's what I understand about you so far</Text>

        {summary.goals.map((g: any) => (
          <Field key={g.label} label={g.label} value={g.value || "Not yet answered"} confidence={g.confidence} />
        ))}

        <Text style={styles.sectionTitle}>Protected spending</Text>
        <Text style={styles.body}>{summary.protectedSpending.join(", ") || "None stated yet"}</Text>

        <Text style={styles.sectionTitle}>Cash flow</Text>
        <Text style={styles.body}>{summary.cashFlowSummary}</Text>

        <Text style={styles.sectionTitle}>Debt</Text>
        {summary.debtSummary.length > 0 ? (
          summary.debtSummary.map((d: string) => (
            <Text key={d} style={styles.body}>
              {d}
            </Text>
          ))
        ) : (
          <Text style={styles.body}>No debt linked.</Text>
        )}

        <Text style={styles.sectionTitle}>Risk & literacy</Text>
        <Text style={styles.body}>
          Risk tolerance: {summary.riskAndLiteracy.risk} · Literacy: {summary.riskAndLiteracy.literacy}
        </Text>
        {summary.riskAndLiteracy.note ? <Text style={styles.noteText}>{summary.riskAndLiteracy.note}</Text> : null}

        <Text style={styles.sectionTitle}>Open questions waiting on you</Text>
        <Text style={styles.body}>{summary.openQuestions}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ label, value, confidence }: { label: string; value: string; confidence: string }) {
  return (
    <View style={styles.fieldRow}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue}>{value}</Text>
      <Text style={styles.fieldConfidence}>{CONFIDENCE_LABEL[confidence] ?? confidence}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  center: { flex: 1, backgroundColor: theme.colors.background, justifyContent: "center", alignItems: "center" },
  heading: { color: theme.colors.textPrimary, fontSize: 20, fontWeight: "800", marginBottom: theme.spacing(2) },
  sectionTitle: { color: theme.colors.textPrimary, fontSize: 14, fontWeight: "700", marginTop: theme.spacing(2.5), marginBottom: theme.spacing(0.5) },
  body: { color: theme.colors.textSecondary, fontSize: 14, lineHeight: 20 },
  noteText: { color: theme.colors.warning, fontSize: 13, marginTop: theme.spacing(0.5), fontStyle: "italic" },
  fieldRow: { marginBottom: theme.spacing(1.5) },
  fieldLabel: { color: theme.colors.textSecondary, fontSize: 12, textTransform: "uppercase", letterSpacing: 0.3 },
  fieldValue: { color: theme.colors.textPrimary, fontSize: 16, fontWeight: "600" },
  fieldConfidence: { color: theme.colors.accent, fontSize: 11, marginTop: 2 },
  subtle: { color: theme.colors.textSecondary },
});
