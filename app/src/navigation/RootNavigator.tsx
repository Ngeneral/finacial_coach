import React, { useState } from "react";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Text } from "react-native";
import { theme } from "../theme/theme";
import { OnboardingScreen } from "../screens/OnboardingScreen";
import { DashboardScreen } from "../screens/DashboardScreen";
import { AutonomyHistoryScreen } from "../screens/AutonomyHistoryScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { ChatDrawer } from "../components/ChatDrawer";
import { useSession } from "../state/SessionContext";

const Tab = createBottomTabNavigator();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: theme.colors.background,
    card: theme.colors.surface,
    text: theme.colors.textPrimary,
    border: theme.colors.border,
    primary: theme.colors.accent,
  },
};

const ICONS: Record<string, string> = { Dashboard: "🏠", History: "🕓", Profile: "👤" };

export function RootNavigator() {
  const { refreshProfile } = useSession();
  const [onboarded, setOnboarded] = useState(false);

  if (!onboarded) {
    return (
      <OnboardingScreen
        onComplete={() => {
          refreshProfile();
          setOnboarded(true);
        }}
      />
    );
  }

  return (
    <NavigationContainer theme={navTheme}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          tabBarIcon: () => <Text style={{ fontSize: 18 }}>{ICONS[route.name]}</Text>,
          tabBarActiveTintColor: theme.colors.accent,
          tabBarInactiveTintColor: theme.colors.textSecondary,
          tabBarStyle: { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border },
          headerStyle: { backgroundColor: theme.colors.surface },
          headerTintColor: theme.colors.textPrimary,
        })}
      >
        <Tab.Screen name="Dashboard" component={DashboardScreen} />
        <Tab.Screen name="History" component={AutonomyHistoryScreen} />
        <Tab.Screen name="Profile" component={ProfileScreen} />
      </Tab.Navigator>
      {/* Persistent chat layer, accessible from every tab — Section 8. */}
      <ChatDrawer />
    </NavigationContainer>
  );
}
