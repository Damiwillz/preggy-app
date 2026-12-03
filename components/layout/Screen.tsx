import React, { useCallback, useRef } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  ViewProps,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppTheme } from '@/context/AppThemeContext';
import { screenPad } from '@/utils/responsive';

type Props = ViewProps & {
  scroll?: boolean;
  children: React.ReactNode;
  bottomSpace?: number;
  animate?: boolean;
};

export function Screen({
  children,
  scroll = true,
  bottomSpace = 120,
  style,
  animate = true,
}: Props) {
  const { palette } = useAppTheme();
  const entrance = useRef(new Animated.Value(1)).current;

  useFocusEffect(
    useCallback(() => {
      if (!animate) {
        entrance.setValue(1);
        return;
      }

      entrance.setValue(0);

      const animation = Animated.timing(entrance, {
        toValue: 1,
        duration: 520,
        easing: Easing.out(Easing.exp),
        useNativeDriver: true,
      });

      animation.start();

      return () => animation.stop();
    }, [animate, entrance])
  );

  const animatedStyle = animate
    ? {
        opacity: entrance,
        transform: [
          {
            translateY: entrance.interpolate({
              inputRange: [0, 1],
              outputRange: [11, 0],
            }),
          },
          {
            scale: entrance.interpolate({
              inputRange: [0, 1],
              outputRange: [0.995, 1],
            }),
          },
        ],
      }
    : null;

  const content = (
    <Animated.View
      style={[
        styles.content,
        {
          paddingBottom: bottomSpace,
        },
        animatedStyle,
        style,
      ]}
    >
      {children}
    </Animated.View>
  );

  return (
    <SafeAreaView
      style={[
        styles.safe,
        { backgroundColor: palette.canvas },
      ]}
      edges={['top']}
    >
      <View
        pointerEvents="none"
        style={[
          styles.glowOne,
          { backgroundColor: palette.accentSoft },
        ]}
      />

      <View
        pointerEvents="none"
        style={[
          styles.glowTwo,
          { backgroundColor: palette.goldSoft },
        ]}
      />

      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scroll ? (
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={
              Platform.OS === 'ios' ? 'interactive' : 'on-drag'
            }
            contentContainerStyle={styles.scrollContent}
          >
            {content}
          </ScrollView>
        ) : (
          content
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  keyboard: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  content: {
    paddingHorizontal: screenPad,
    paddingTop: 12,
  },
  glowOne: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    right: -145,
    top: -125,
    opacity: 0.3,
  },
  glowTwo: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    left: -150,
    top: 250,
    opacity: 0.16,
  },
});
