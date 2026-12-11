import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../theme/theme";
import { useSession } from "../state/SessionContext";
import { api } from "../api/client";
import { AccountExpansionCard } from "../components/AccountExpansionCard";
import { CreditBureauConsentCard } from "../components/CreditBureauConsentCard";

/**
 * Section 8: dashboard-first home screen, not a pure chat feed. A visual
 * surface for the Reconciled Baseline Profile — cash-flow trend, upcoming
 * known obligations, debt payoff trajectory, savings goal progress.
 */
export function DashboardScreen() {
  const { userId } = useSession();
  const [profile, setProfile] = useState<any | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [expansionPrompt, setExpansionPrompt] = useState<any | null>(null);
  const [creditBureauOffer, setCreditBureauOffer] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const full = await api.getProfileFull(userId);
      setProfile(full);
    } catch {
      // no linked accounts yet
      return;
    }

    try {
      const { prompt } = await api.getNextExpansionPrompt(userId);
      setExpansionPrompt(prompt);
    } catch {
      setExpansionPrompt(null);
    }

    try {
      const { consent } = await api.getCreditBureauStatus(userId);
      if (consent.status === "eligible") {
        const { offer } = await api.offerCreditBureauConsent(userId);
        setCreditBureauOffer(offer.message);
      } else {
        setCreditBureauOffer(null);
      }
    } catch {
      setCreditBureauOffer(null);
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const linkExpandedAccount = async () => {
    if (!expansionPrompt) return;
    await api.exchangePublicToken(userId, "mock-public-token", "contextual_prompt", [expansionPrompt.suggestedKind], expansionPrompt.id);
    await load();
  };

  const dismissExpandedAccount = async () => {
    if (!expansionPrompt) return;
    await api.dismissExpansionPrompt(userId, expansionPrompt.id);
    setExpansionPrompt(null);
  };

  const respondToCreditBureau = async (granted: boolean) => {
    await api.respondToCreditBureauConsent(userId, granted);
    setCreditBureauOffer(null);
    await load();
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (!profile) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.emptyText}>Link an account to see your dashboard.</Text>
      </SafeAreaView>
    );
  }

  const netFlow = profile.cashFlow?.netMonthlyFlow?.value ?? 0;
  const discretionary = profile.cashFlow?.discretionaryMonthlyTotal?.value ?? 0;
  const totalDebt = (profile.debtInventory ?? []).reduce((s: number, d: any) => s + d.balance.value, 0);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.accent} />}>
        <Text style={styles.heading}>Your money, at a glance</Text>

        {expansionPrompt ? (
          <View style={{ paddingHorizontal: theme.spacing(2) }}>
            <AccountExpansionCard message={expansionPrompt.message} onLink={linkExpandedAccount} onNotNow={dismissExpandedAccount} />
          </View>
        ) : null}

        {creditBureauOffer ? (
          <View style={{ paddingHorizontal: theme.spacing(2) }}>
            <CreditBureauConsentCard
              message={creditBureauOffer}
              onGrant={() => respondToCreditBureau(true)}
              onDecline={() => respondToCreditBureau(false)}
            />
          </View>
        ) : null}

        <View style={styles.tileRow}>
          <StatTile label="Net monthly flow" value={`$${Math.round(netFlow)}`} />
          <StatTile label="Discretionary/mo" value={`$${Math.round(discretionary)}`} />
        </View>

        <Section title="Upcoming known obligations">
          {(profile.cashFlow?.fixedObligations ?? []).map((o: any) => (
            <Row key={o.id} left={o.label} right={`$${o.amount.value} · ${o.cadence.value}`} />
          ))}
          {(profile.cashFlow?.fixedObligations ?? []).length === 0 ? <EmptyRow text="Nothing recurring identified yet." /> : null}
        </Section>

        <Section title="Debt payoff picture">
          {(profile.debtInventory ?? []).map((d: any) => (
            <Row key={d.id} left={d.label} right={`$${d.balance.value.toLocaleString()} @ ${d.apr.value}%`} />
          ))}
          {(profile.debtInventory ?? []).length === 0 ? <EmptyRow text="No debt accounts linked." /> : (
            <Text style={styles.subtle}>Total owed: ${totalDebt.toLocaleString()}</Text>
          )}
        </Section>

        {profile.creditBureauConsent?.status === "granted" && profile.creditBureauConsent.report ? (
          <Section title="Credit report (soft pull)">
            <Row left="Score range" right={profile.creditBureauConsent.report.scoreRangeLabel} />
            <Row left="Tradelines" right={String(profile.creditBureauConsent.report.tradelineCount)} />
            <Text style={styles.subtle}>{profile.creditBureauConsent.report.utilizationNote}</Text>
          </Section>
        ) : null}

        <Section title="Protected spending">
          {(profile.identityAndGoals?.protectedSpending?.value ?? []).map((p: string) => (
            <Row key={p} left={p} right="" />
          ))}
        </Section>

        <Section title="Savings goal progress">
          <EmptyRow text="Set a named savings goal to track progress here." />
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ left, right }: { left: string; right: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLeft}>{left}</Text>
      <Text style={styles.rowRight}>{right}</Text>
    </View>
  );
}

function EmptyRow({ text }: { text: string }) {
  return <Text style={styles.subtle}>{text}</Text>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  center: { flex: 1, backgroundColor: theme.colors.background, justifyContent: "center", alignItems: "center", padding: theme.spacing(3) },
  emptyText: { color: theme.colors.textSecondary, textAlign: "center" },
  heading: { color: theme.colors.textPrimary, fontSize: 24, fontWeight: "800", padding: theme.spacing(2) },
  tileRow: { flexDirection: "row", gap: theme.spacing(1.5), paddingHorizontal: theme.spacing(2) },
  tile: { flex: 1, backgroundColor: theme.colors.surface, borderRadius: theme.radius.md, padding: theme.spacing(2) },
  tileValue: { color: theme.colors.textPrimary, fontSize: 22, fontWeight: "800" },
  tileLabel: { color: theme.colors.textSecondary, fontSize: 12, marginTop: theme.spacing(0.5) },
  section: { marginTop: theme.spacing(3), paddingHorizontal: theme.spacing(2) },
  sectionTitle: { color: theme.colors.textPrimary, fontSize: 15, fontWeight: "700", marginBottom: theme.spacing(1) },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: theme.spacing(1), borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  rowLeft: { color: theme.colors.textPrimary, fontSize: 14 },
  rowRight: { color: theme.colors.textSecondary, fontSize: 13 },
  subtle: { color: theme.colors.textSecondary, fontSize: 13, fontStyle: "italic" },
});
