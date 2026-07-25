import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../theme/theme";
import { QuestionCard } from "../components/onboarding/QuestionCard";
import { api } from "../api/client";
import { useSession } from "../state/SessionContext";

/**
 * Section 2's 10-question flow, sequenced low-stakes -> more revealing,
 * followed by the Plaid-link disclosure and connect step (Section 3).
 */
export function OnboardingScreen({ onComplete }: { onComplete: () => void }) {
  const { userId } = useSession();
  const [questions, setQuestions] = useState<any[]>([]);
  const [disclosure, setDisclosure] = useState("");
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"loading" | "questions" | "link" | "linking">("loading");

  useEffect(() => {
    api.getOnboardingQuestions().then((res) => {
      setQuestions(res.questions.sort((a, b) => a.order - b.order));
      setDisclosure(res.plaidLinkDisclosure);
      setPhase("questions");
    });
  }, []);

  const handleAnswer = async (value: string | string[], otherText?: string) => {
    const q = questions[index];
    await api.postOnboardingAnswer(userId, { questionId: q.id, value, otherText });
    if (index + 1 < questions.length) {
      setIndex(index + 1);
    } else {
      setPhase("link");
    }
  };

  const handleLink = async () => {
    setPhase("linking");
    await api.exchangePublicToken(userId, "mock-public-token", "onboarding");
    onComplete();
  };

  if (phase === "loading") {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator color={theme.colors.accent} />
      </SafeAreaView>
    );
  }

  if (phase === "link" || phase === "linking") {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.linkBox}>
          <Text style={styles.linkTitle}>One more thing</Text>
          <Text style={styles.linkBody}>{disclosure}</Text>
          <Pressable style={styles.linkBtn} onPress={handleLink} disabled={phase === "linking"}>
            {phase === "linking" ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.linkBtnText}>Connect an account</Text>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const q = questions[index];
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView>
        <Text style={styles.progress}>
          {index + 1} / {questions.length}
        </Text>
        <QuestionCard
          prompt={q.prompt}
          helperText={q.helperText}
          mode={q.mode}
          options={q.options}
          onSubmit={handleAnswer}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  center: { flex: 1, backgroundColor: theme.colors.background, justifyContent: "center", alignItems: "center" },
  progress: { color: theme.colors.textSecondary, textAlign: "center", marginTop: theme.spacing(2), fontSize: 12 },
  linkBox: { padding: theme.spacing(3), marginTop: theme.spacing(6) },
  linkTitle: { color: theme.colors.textPrimary, fontSize: 22, fontWeight: "800", marginBottom: theme.spacing(1.5) },
  linkBody: { color: theme.colors.textSecondary, fontSize: 15, lineHeight: 22, marginBottom: theme.spacing(3) },
  linkBtn: { backgroundColor: theme.colors.accent, paddingVertical: theme.spacing(1.5), borderRadius: theme.radius.sm, alignItems: "center" },
  linkBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
