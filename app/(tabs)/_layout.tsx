import { Tabs, router } from 'expo-router';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  View,
} from 'react-native';

import {
  CalculatorIcon,
  GrowthIcon,
  HomeIcon,
  JourneyIcon,
  ProfileIcon,
  TipsIcon,
} from '@/components/ui/icons';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';

const icons: Record<
  string,
  React.ComponentType<{
    size?: number;
    color?: string;
  }>
> = {
  home: HomeIcon,
  journey: JourneyIcon,
  calculator: CalculatorIcon,
  growth: GrowthIcon,
  tips: TipsIcon,
  profile: ProfileIcon,
};

export default function TabLayout() {
  const { session, loading, isGuest } = useAuth();
  const { palette } = useAppTheme();

  useEffect(() => {
    if (!loading && !session && !isGuest) {
      router.replace('/auth/log-in');
    }
  }, [isGuest, loading, session]);

  if (loading) {
    return (
      <View
        style={[
          styles.loading,
          { backgroundColor: palette.canvas },
        ]}
      >
        <ActivityIndicator color={palette.accent} />
      </View>
    );
  }

  if (!session && !isGuest) {
    return null;
  }

  return (
    <Tabs
      screenOptions={({ route }) => {
        const Icon = icons[route.name];

        return {
          headerShown: false,
          tabBarHideOnKeyboard: true,
          tabBarActiveTintColor: palette.accent,
          tabBarInactiveTintColor: palette.muted,
          tabBarStyle: {
            position: 'absolute',
            left: 16,
            right: 16,
            bottom: Platform.OS === 'ios' ? 17 : 13,
            height: 78,
            paddingTop: 9,
            paddingBottom: 10,
            paddingHorizontal: 8,
            backgroundColor: palette.tab,
            borderTopWidth: 0,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: palette.line,
            borderRadius: 31,
            shadowColor: palette.shadow,
            shadowOpacity: palette.isDark ? 0.32 : 0.15,
            shadowRadius: 32,
            shadowOffset: {
              width: 0,
              height: 14,
            },
            elevation: 14,
          },
          tabBarItemStyle: {
            borderRadius: 18,
          },
          tabBarLabelStyle: {
            fontFamily: 'PlusJakartaSans_700Bold',
            fontSize: 10,
            fontWeight: '700',
            letterSpacing: 0.25,
            marginTop: 3,
          },
          tabBarIcon: ({ color, focused }) =>
            Icon ? (
              <View
                style={[
                  styles.iconWrap,
                  {
                    backgroundColor: focused
                      ? palette.accentSoft
                      : 'transparent',
                  },
                ]}
              >
                <Icon
                  color={focused ? palette.accent : color}
                  size={20}
                />
              </View>
            ) : null,
        };
      }}
    >
      <Tabs.Screen
        name="home"
        options={{ title: 'Home' }}
      />

      <Tabs.Screen
        name="journey"
        options={{ title: 'Journey' }}
      />

      <Tabs.Screen
        name="growth"
        options={{ title: 'Growth' }}
      />

      <Tabs.Screen
        name="tips"
        options={{ title: 'Learn' }}
      />

      <Tabs.Screen
        name="profile"
        options={{ title: 'Profile' }}
      />

      <Tabs.Screen
        name="calculator"
        options={{ href: null }}
      />

      <Tabs.Screen
        name="appointments"
        options={{ href: null }}
      />

      <Tabs.Screen
        name="log"
        options={{ href: null }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    width: 43,
    height: 33,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
