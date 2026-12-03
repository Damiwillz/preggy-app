import React from 'react';
import {
  Platform,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';

import { useAppTheme } from '@/context/AppThemeContext';

type Props = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  elevated?: boolean;
};

export function Card({
  children,
  style,
  padded = true,
  elevated = false,
}: Props) {
  const { palette } = useAppTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: elevated
            ? palette.elevated
            : palette.surface,
          borderColor: palette.line,
          shadowColor: palette.shadow,
        },
        padded && styles.padded,
        elevated && styles.elevated,
        style,
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          styles.highlight,
          {
            backgroundColor: palette.glass,
          },
        ]}
      />

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  highlight: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1,
    opacity: 0.8,
  },
  padded: {
    padding: 19,
  },
  elevated: {
    overflow: 'visible',
    ...Platform.select({
      ios: {
        shadowOffset: {
          width: 0,
          height: 14,
        },
        shadowOpacity: 0.11,
        shadowRadius: 30,
      },
      android: {
        elevation: 5,
      },
    }),
  },
});
