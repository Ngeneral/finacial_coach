import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable, TextInput } from "react-native";
import { theme } from "../theme/theme";

export interface ActionOfferCardProps {
  title: string;
  description: string;
  reasoning: string;
  tier: number;
  /** Present for pre-execution notices on already-permitted actions (Tier 2/3);
   * absent for a first-time Tier 1 offer, which has no countdown of its own —
   * it's simply accept/decline. */
  optOutDeadline?: string;
  onAccept?: () => void;
  onDecline?: () => void;
  onOptOut?: (reason?: string) => void;
}

/**
 * Section 8: action offers / pre-execution notices render as a distinct
 * card type with a visible countdown window and a one-tap opt-out with an
 * optional reason field — the trust signal is optional, never required.
 */
export function ActionOfferCard({
  title,
  description,
  reasoning,
  tier,
  optOutDeadline,
  onAccept,
  onDecline,
  onOptOut,
}: ActionOfferCardProps) {
  const [remaining, setRemaining] = useState<string | null>(null);
  const [showReason, setShowReason] = useState(false);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!optOutDeadline) return;
    const tick = () => {
      const ms = new Date(optOutDeadline).getTime() - Date.now();
      if (ms <= 0) {
        setRemaining("Window closed");
        return;
      }
      const mins = Math.floor(ms / 60000);
      const hrs = Math.floor(mins / 60);
      setRemaining(hrs > 0 ? `${hrs}h ${mins % 60}m left to opt out` : `${mins}m left to opt out`);
    };
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [optOutDeadline]);

  return (
    <View style={styles.card}>
      <Text style={styles.tierBadge}>TIER {tier}</Text>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.desc}>{description}</Text>
      <Text style={styles.reasoning}>Why: {reasoning}</Text>

      {remaining ? <Text style={styles.countdown}>{remaining}</Text> : null}

      <View style={styles.row}>
        {onAccept ? (
          <Pressable style={styles.acceptBtn} onPress={onAccept}>
            <Text style={styles.acceptText}>Sounds good</Text>
          </Pressable>
        ) : null}
        {onDecline ? (
          <Pressable style={styles.declineBtn} onPress={onDecline}>
            <Text style={styles.declineText}>Not now</Text>
          </Pressable>
        ) : null}
        {onOptOut ? (
          <Pressable style={styles.declineBtn} onPress={() => setShowReason((s) => !s)}>
            <Text style={styles.declineText}>Opt out</Text>
          </Pressable>
        ) : null}
      </View>

      {showReason ? (
        <View style={styles.reasonBox}>
          <TextInput
            placeholder="Optional — why? (not required)"
            placeholderTextColor={theme.colors.textSecondary}
            value={reason}
            onChangeText={setReason}
            style={styles.reasonInput}
          />
          <Pressable
            style={styles.acceptBtn}
            onPress={() => {
              onOptOut?.(reason || undefined);
              setShowReason(false);
            }}
          >
            <Text style={styles.acceptText}>Confirm opt-out</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.accent,
    backgroundColor: theme.colors.surfaceRaised,
    padding: theme.spacing(2),
    marginVertical: theme.spacing(1),
  },
  tierBadge: { color: theme.colors.accent, fontSize: 11, fontWeight: "800", letterSpacing: 0.5, marginBottom: theme.spacing(0.5) },
  title: { color: theme.colors.textPrimary, fontSize: 16, fontWeight: "700", marginBottom: theme.spacing(0.5) },
  desc: { color: theme.colors.textPrimary, fontSize: 14, lineHeight: 20, marginBottom: theme.spacing(1) },
  reasoning: { color: theme.colors.textSecondary, fontSize: 12, fontStyle: "italic", marginBottom: theme.spacing(1) },
  countdown: { color: theme.colors.warning, fontSize: 12, fontWeight: "700", marginBottom: theme.spacing(1) },
  row: { flexDirection: "row", gap: theme.spacing(1) },
  acceptBtn: { backgroundColor: theme.colors.accent, paddingVertical: theme.spacing(1), paddingHorizontal: theme.spacing(1.5), borderRadius: theme.radius.sm },
  acceptText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  declineBtn: { borderWidth: 1, borderColor: theme.colors.border, paddingVertical: theme.spacing(1), paddingHorizontal: theme.spacing(1.5), borderRadius: theme.radius.sm },
  declineText: { color: theme.colors.textSecondary, fontWeight: "600", fontSize: 13 },
  reasonBox: { marginTop: theme.spacing(1), gap: theme.spacing(1) },
  reasonInput: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    padding: theme.spacing(1),
    color: theme.colors.textPrimary,
  },
});
