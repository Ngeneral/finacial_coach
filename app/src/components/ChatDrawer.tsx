import React, { useState } from "react";
import { View, Text, StyleSheet, Modal, Pressable, TextInput, ScrollView, ActivityIndicator } from "react-native";
import { theme } from "../theme/theme";
import { useSession } from "../state/SessionContext";
import { api } from "../api/client";
import { ReconciliationCard } from "./ReconciliationCard";
import { ActionOfferCard } from "./ActionOfferCard";
import { AccountExpansionCard } from "./AccountExpansionCard";
import { CreditBureauConsentCard } from "./CreditBureauConsentCard";

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  toolCalls?: { name: string; output: any }[];
};

/**
 * Section 8: persistent chat layer accessible from any screen. This is
 * where onboarding, reconciliation findings, and proactive insights are
 * delivered — rendered as a pull-up drawer over whatever screen is active.
 */
export function ChatDrawer() {
  const { userId, refreshProfile } = useSession();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (!input.trim()) return;
    const userMsg: ChatMessage = { role: "user", text: input.trim() };
    setMessages((m) => [...m, userMsg]);
    setInput("");
    setSending(true);
    try {
      const history = messages.map((m) => ({ role: m.role, content: m.text }));
      const res = await api.chat(userId, userMsg.text, history);
      setMessages((m) => [...m, { role: "assistant", text: res.reply, toolCalls: res.toolCalls }]);
    } catch (err: any) {
      setMessages((m) => [
        ...m,
        { role: "assistant", text: "I couldn't reach the coaching agent right now — check that the server has ANTHROPIC_API_KEY set." },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Pressable style={styles.fab} onPress={() => setOpen(true)}>
        <Text style={styles.fabIcon}>💬</Text>
      </Pressable>

      <Modal visible={open} animationType="slide" transparent>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Coach</Text>
              <Pressable onPress={() => setOpen(false)}>
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </View>

            <ScrollView style={styles.messages} contentContainerStyle={{ padding: theme.spacing(2) }}>
              {messages.length === 0 ? (
                <Text style={styles.subtle}>Ask about your spending, debt, or what I've noticed — I'm here anytime.</Text>
              ) : null}
              {messages.map((m, i) => (
                <View key={i} style={{ marginBottom: theme.spacing(1.5) }}>
                  <View style={[styles.bubble, m.role === "user" ? styles.bubbleUser : styles.bubbleAssistant]}>
                    <Text style={styles.bubbleText}>{m.text}</Text>
                  </View>
                  {renderToolCards(m.toolCalls, userId, refreshProfile)}
                </View>
              ))}
              {sending ? <ActivityIndicator color={theme.colors.accent} /> : null}
            </ScrollView>

            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                placeholder="Type a message..."
                placeholderTextColor={theme.colors.textSecondary}
                value={input}
                onChangeText={setInput}
                onSubmitEditing={send}
              />
              <Pressable style={styles.sendBtn} onPress={send} disabled={sending}>
                <Text style={styles.sendText}>Send</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

function renderToolCards(toolCalls: { name: string; output: any }[] | undefined, userId: string, onAction: () => void) {
  if (!toolCalls) return null;
  return toolCalls.map((tc, i) => {
    if (tc.name === "get_next_account_expansion_prompt" && tc.output?.message && tc.output?.id) {
      const prompt = tc.output;
      return (
        <AccountExpansionCard
          key={i}
          message={prompt.message}
          onLink={async () => {
            await api.exchangePublicToken(userId, "mock-public-token", "contextual_prompt", [prompt.suggestedKind], prompt.id);
            onAction();
          }}
          onNotNow={async () => {
            await api.dismissExpansionPrompt(userId, prompt.id);
            onAction();
          }}
        />
      );
    }
    if (tc.name === "get_credit_bureau_offer" && tc.output?.message) {
      return (
        <CreditBureauConsentCard
          key={i}
          message={tc.output.message}
          onGrant={async () => {
            await api.respondToCreditBureauConsent(userId, true);
            onAction();
          }}
          onDecline={async () => {
            await api.respondToCreditBureauConsent(userId, false);
            onAction();
          }}
        />
      );
    }
    if (tc.name === "get_next_reconciliation_finding" && tc.output?.observedPattern) {
      return (
        <ReconciliationCard
          key={i}
          observedPattern={tc.output.observedPattern}
          verdict={tc.output.verdict}
          statedAnswer={typeof tc.output.statedAnswer === "string" ? tc.output.statedAnswer : undefined}
        />
      );
    }
    if (tc.name === "get_first_insight" && tc.output?.actionOffer) {
      return (
        <ActionOfferCard
          key={i}
          title={tc.output.actionOffer.title}
          description={tc.output.actionOffer.description}
          reasoning={tc.output.actionOffer.reasoning}
          tier={tc.output.actionOffer.tier}
        />
      );
    }
    if (tc.name === "get_debt_facts" && tc.output?.actionOffer) {
      return (
        <ActionOfferCard
          key={i}
          title={tc.output.actionOffer.title}
          description={tc.output.actionOffer.description}
          reasoning={tc.output.actionOffer.reasoning}
          tier={tc.output.actionOffer.tier}
        />
      );
    }
    return null;
  });
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    right: theme.spacing(2.5),
    bottom: theme.spacing(3),
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.colors.accent,
    justifyContent: "center",
    alignItems: "center",
    elevation: 4,
  },
  fabIcon: { fontSize: 24 },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  sheet: { height: "80%", backgroundColor: theme.colors.background, borderTopLeftRadius: theme.radius.lg, borderTopRightRadius: theme.radius.lg },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: theme.spacing(2),
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  sheetTitle: { color: theme.colors.textPrimary, fontSize: 18, fontWeight: "800" },
  closeText: { color: theme.colors.accent, fontWeight: "600" },
  messages: { flex: 1 },
  subtle: { color: theme.colors.textSecondary, textAlign: "center", marginTop: theme.spacing(4) },
  bubble: { padding: theme.spacing(1.5), borderRadius: theme.radius.md, maxWidth: "85%" },
  bubbleUser: { backgroundColor: theme.colors.accent, alignSelf: "flex-end" },
  bubbleAssistant: { backgroundColor: theme.colors.surface, alignSelf: "flex-start" },
  bubbleText: { color: theme.colors.textPrimary, fontSize: 14, lineHeight: 20 },
  inputRow: { flexDirection: "row", padding: theme.spacing(1.5), gap: theme.spacing(1), borderTopWidth: 1, borderTopColor: theme.colors.border },
  input: { flex: 1, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.sm, padding: theme.spacing(1.25), color: theme.colors.textPrimary },
  sendBtn: { backgroundColor: theme.colors.accent, borderRadius: theme.radius.sm, paddingHorizontal: theme.spacing(2), justifyContent: "center" },
  sendText: { color: "#fff", fontWeight: "700" },
});
