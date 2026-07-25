import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, FlatList } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../theme/theme";
import { useSession } from "../state/SessionContext";
import { api } from "../api/client";

/**
 * Section 8: autonomy/action history visible as a persistent log the user
 * can review at any time — the trust ledger made tangible.
 */
export function AutonomyHistoryScreen() {
  const { userId } = useSession();
  const [history, setHistory] = useState<any[]>([]);
  const [states, setStates] = useState<any[]>([]);

  useEffect(() => {
    api.getAutonomyHistory(userId).then((res) => {
      setHistory([...res.history].reverse());
      setStates(res.categoryStates);
    });
  }, [userId]);

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.heading}>Trust ledger</Text>

      <View style={styles.statesRow}>
        {states.map((s) => (
          <View key={s.actionCategory} style={styles.stateChip}>
            <Text style={styles.stateChipTitle}>{s.actionCategory.replace(/_/g, " ")}</Text>
            <Text style={styles.stateChipTier}>Tier {s.tier}</Text>
          </View>
        ))}
      </View>

      <FlatList
        data={history}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: theme.spacing(2) }}
        renderItem={({ item }) => (
          <View style={styles.entry}>
            <View style={styles.entryHeader}>
              <Text style={styles.entryCategory}>{item.actionCategory.replace(/_/g, " ")}</Text>
              <Text style={[styles.outcomeBadge, outcomeStyle(item.outcome)]}>{item.outcome}</Text>
            </View>
            <Text style={styles.entryReasoning}>{item.reasoning}</Text>
            <Text style={styles.entryMeta}>
              Tier {item.tier} · {new Date(item.createdAt).toLocaleString()}
            </Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.subtle}>No autonomous actions yet.</Text>}
      />
    </SafeAreaView>
  );
}

function outcomeStyle(outcome: string) {
  if (outcome === "accepted") return { color: theme.colors.confirmationBorder };
  if (outcome === "declined" || outcome === "opted_out") return { color: theme.colors.textSecondary };
  return { color: theme.colors.danger };
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  heading: { color: theme.colors.textPrimary, fontSize: 24, fontWeight: "800", padding: theme.spacing(2) },
  statesRow: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing(1), paddingHorizontal: theme.spacing(2) },
  stateChip: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.md, padding: theme.spacing(1.25) },
  stateChipTitle: { color: theme.colors.textPrimary, fontSize: 12, fontWeight: "600", textTransform: "capitalize" },
  stateChipTier: { color: theme.colors.accent, fontSize: 11, marginTop: 2 },
  entry: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.md, padding: theme.spacing(1.5), marginBottom: theme.spacing(1) },
  entryHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  entryCategory: { color: theme.colors.textPrimary, fontWeight: "700", fontSize: 14, textTransform: "capitalize" },
  outcomeBadge: { fontSize: 11, fontWeight: "800", textTransform: "uppercase" },
  entryReasoning: { color: theme.colors.textSecondary, fontSize: 13, marginTop: theme.spacing(0.5) },
  entryMeta: { color: theme.colors.textSecondary, fontSize: 11, marginTop: theme.spacing(0.5), opacity: 0.7 },
  subtle: { color: theme.colors.textSecondary, textAlign: "center", marginTop: theme.spacing(4) },
});
