import React, { useState } from "react";
import { View, Text, StyleSheet, Pressable, TextInput } from "react-native";
import { theme } from "../../theme/theme";

export interface QuestionOption {
  id: string;
  label: string;
}

export interface QuestionCardProps {
  prompt: string;
  helperText?: string;
  mode: "single" | "multi";
  options: QuestionOption[];
  onSubmit: (value: string | string[], otherText?: string) => void;
}

/** Every question offers tappable options plus an "other" free-text option. */
export function QuestionCard({ prompt, helperText, mode, options, onSubmit }: QuestionCardProps) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [otherText, setOtherText] = useState("");
  const [otherSelected, setOtherSelected] = useState(false);

  const toggle = (id: string) => {
    if (mode === "single") {
      setSelected(new Set([id]));
      setOtherSelected(false);
      return;
    }
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  };

  const toggleOther = () => {
    if (mode === "single") {
      setSelected(new Set());
      setOtherSelected(true);
    } else {
      setOtherSelected((s) => !s);
    }
  };

  const canSubmit = selected.size > 0 || (otherSelected && otherText.trim().length > 0);

  const submit = () => {
    const value = mode === "single" ? [...selected][0] ?? "other" : [...selected];
    onSubmit(value, otherSelected ? otherText.trim() : undefined);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.prompt}>{prompt}</Text>
      {helperText ? <Text style={styles.helper}>{helperText}</Text> : null}

      <View style={styles.options}>
        {options.map((opt) => {
          const isSelected = selected.has(opt.id);
          return (
            <Pressable
              key={opt.id}
              onPress={() => toggle(opt.id)}
              style={[styles.chip, isSelected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>{opt.label}</Text>
            </Pressable>
          );
        })}
        <Pressable onPress={toggleOther} style={[styles.chip, otherSelected && styles.chipSelected]}>
          <Text style={[styles.chipText, otherSelected && styles.chipTextSelected]}>Other</Text>
        </Pressable>
      </View>

      {otherSelected ? (
        <TextInput
          style={styles.otherInput}
          placeholder="Tell us in your own words"
          placeholderTextColor={theme.colors.textSecondary}
          value={otherText}
          onChangeText={setOtherText}
        />
      ) : null}

      <Pressable disabled={!canSubmit} onPress={submit} style={[styles.nextBtn, !canSubmit && styles.nextBtnDisabled]}>
        <Text style={styles.nextText}>Next</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: theme.spacing(2) },
  prompt: { color: theme.colors.textPrimary, fontSize: 20, fontWeight: "700", marginBottom: theme.spacing(1) },
  helper: { color: theme.colors.textSecondary, fontSize: 13, marginBottom: theme.spacing(1.5) },
  options: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing(1), marginTop: theme.spacing(1) },
  chip: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    paddingVertical: theme.spacing(1),
    paddingHorizontal: theme.spacing(1.5),
  },
  chipSelected: { backgroundColor: theme.colors.accent, borderColor: theme.colors.accent },
  chipText: { color: theme.colors.textPrimary, fontSize: 14 },
  chipTextSelected: { color: "#fff", fontWeight: "700" },
  otherInput: {
    marginTop: theme.spacing(1.5),
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    padding: theme.spacing(1.5),
    color: theme.colors.textPrimary,
  },
  nextBtn: {
    marginTop: theme.spacing(2.5),
    backgroundColor: theme.colors.accent,
    paddingVertical: theme.spacing(1.5),
    borderRadius: theme.radius.sm,
    alignItems: "center",
  },
  nextBtnDisabled: { opacity: 0.4 },
  nextText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
