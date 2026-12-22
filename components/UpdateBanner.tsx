import React, { useEffect, useRef, useState } from "react";
import { AppState, StyleSheet, Text, TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Updates from "expo-updates";
import { useAppContext } from "../context/AppContext";
import { saveState } from "../utils/storage";
import { FontSize, Spacing } from "../constants/theme";

const CHECK_INTERVAL_MS = 15 * 60_000;
const TAB_BAR_HEIGHT = 56;

export default function UpdateBanner() {
  const insets = useSafeAreaInsets();
  const { state, isLoaded } = useAppContext();
  const { isUpdatePending } = Updates.useUpdates();
  const [restarting, setRestarting] = useState(false);
  const lastCheck = useRef(Date.now());

  // The app checks by itself at launch. Check again when it returns to the
  // foreground, because phones often keep it open for days.
  useEffect(() => {
    if (!Updates.isEnabled) return;
    const subscription = AppState.addEventListener("change", async (next) => {
      if (next !== "active" || Date.now() - lastCheck.current < CHECK_INTERVAL_MS) return;
      lastCheck.current = Date.now();
      try {
        const { isAvailable } = await Updates.checkForUpdateAsync();
        if (isAvailable) await Updates.fetchUpdateAsync();
      } catch {
        // Offline: the next check will pick it up.
      }
    });
    return () => subscription.remove();
  }, []);

  if (!isUpdatePending || !isLoaded) return null;

  const restart = async () => {
    setRestarting(true);
    try {
      await saveState(state);
      await Updates.reloadAsync();
    } catch {
      setRestarting(false);
    }
  };

  return (
    <TouchableOpacity
      style={[styles.banner, { bottom: insets.bottom + TAB_BAR_HEIGHT + Spacing.sm }]}
      onPress={restart}
      disabled={restarting}
      accessibilityRole="button"
    >
      <Ionicons name="refresh" size={20} color="#12312F" />
      <Text style={styles.text}>
        {restarting ? "Restarting..." : "Update ready, tap to restart"}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: "absolute",
    left: Spacing.md,
    right: Spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: 12,
    backgroundColor: "#4ECDC4",
    elevation: 6,
  },
  text: { fontSize: FontSize.md, fontWeight: "700", color: "#12312F" },
});
