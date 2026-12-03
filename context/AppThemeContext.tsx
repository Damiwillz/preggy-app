import React, { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { supabase } from '@/lib/supabase';
import { getMyPrivacySettings, updateMyPrivacySettings } from '@/services/privacy';
import { getGuestThemeSettings, isGuestMode, updateGuestThemeSettings } from '@/services/guest';

type AppearanceMode = 'system' | 'light' | 'dark';
type AccentColor = 'rose' | 'plum' | 'peach' | 'mint';

type Palette = {
  isDark: boolean;
  canvas: string;
  surface: string;
  elevated: string;
  softSurface: string;
  accent: string;
  accentStrong: string;
  accentSoft: string;
  accentMuted: string;
  onAccent: string;
  ink: string;
  text: string;
  muted: string;
  line: string;
  tab: string;
  success: string;
  warning: string;
  danger: string;
  gold: string;
  goldSoft: string;
  shadow: string;
  glass: string;
};

type AppThemeContextValue = {
  mode: AppearanceMode;
  accentColor: AccentColor;
  palette: Palette;
  refreshTheme: () => Promise<void>;
  setMode: (mode: AppearanceMode) => Promise<void>;
  setAccentColor: (accent: AccentColor) => Promise<void>;
};

const accentMap: Record<AccentColor, { light: string; dark: string; strongLight: string; strongDark: string; softLight: string; softDark: string }> = {
  rose: {
    light: '#B85F6D',
    dark: '#ECA7B2',
    strongLight: '#703D49',
    strongDark: '#FFD0D7',
    softLight: '#F5E2E4',
    softDark: '#492A32',
  },
  plum: {
    light: '#684A60',
    dark: '#D9ACCA',
    strongLight: '#493242',
    strongDark: '#F0C9E1',
    softLight: '#EEE4EA',
    softDark: '#3E2937',
  },
  peach: {
    light: '#B8795C',
    dark: '#EAB394',
    strongLight: '#744733',
    strongDark: '#F7D1BC',
    softLight: '#F4E6DD',
    softDark: '#443027',
  },
  mint: {
    light: '#557B6A',
    dark: '#9EC8B2',
    strongLight: '#365647',
    strongDark: '#C9E4D6',
    softLight: '#E1EBE5',
    softDark: '#273C32',
  },
};

function applyNativeMode(mode: AppearanceMode) {
  const nativeAppearance = Appearance as typeof Appearance & {
    setColorScheme?: (scheme: 'light' | 'dark' | null) => void;
  };

  if (mode === 'light') {
    nativeAppearance.setColorScheme?.('light');
    return;
  }

  if (mode === 'dark') {
    nativeAppearance.setColorScheme?.('dark');
    return;
  }

  nativeAppearance.setColorScheme?.(null);
}

function buildPalette(isDark: boolean, accentColor: AccentColor): Palette {
  const accent = accentMap[accentColor];

  return {
    isDark,
    canvas: isDark ? '#100D0E' : '#F8F3ED',
    surface: isDark ? '#1A1517' : '#FFFCF8',
    elevated: isDark ? '#241D20' : '#FFFFFF',
    softSurface: isDark ? '#2B2326' : '#F1E9E1',
    accent: isDark ? accent.dark : accent.light,
    accentStrong: isDark ? accent.strongDark : accent.strongLight,
    accentSoft: isDark ? accent.softDark : accent.softLight,
    accentMuted: isDark ? '#B99AA4' : '#9D7B82',
    onAccent: isDark ? '#24191D' : '#FFFCFA',
    ink: isDark ? '#FAF4F1' : '#261D20',
    text: isDark ? '#D3C7C4' : '#62565A',
    muted: isDark ? '#9F9291' : '#978A87',
    line: isDark ? '#3D3436' : '#E4D8CE',
    tab: isDark ? '#181416' : '#FFFCF8',
    success: isDark ? '#A8CEB1' : '#617F6A',
    warning: isDark ? '#D9C180' : '#A57C38',
    danger: isDark ? '#ED929A' : '#A84652',
    gold: isDark ? '#D8BF82' : '#A98648',
    goldSoft: isDark ? '#3D3425' : '#EEE3CD',
    shadow: isDark ? '#000000' : '#584249',
    glass: isDark
      ? 'rgba(255,255,255,0.06)'
      : 'rgba(255,255,255,0.72)',
  };
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<AppearanceMode>('system');
  const [accentColor, setAccentColorState] = useState<AccentColor>('rose');

  const effectiveDark = mode === 'dark' || (mode === 'system' && systemScheme === 'dark');

  const palette = useMemo(() => buildPalette(effectiveDark, accentColor), [effectiveDark, accentColor]);

  const refreshTheme = useCallback(async () => {
    try {
      if (await isGuestMode()) {
        const settings = await getGuestThemeSettings();

        const nextMode = (settings.appearance_mode ?? 'system') as AppearanceMode;
        const nextAccent = (settings.accent_color ?? 'rose') as AccentColor;

        setModeState(nextMode);
        setAccentColorState(nextAccent);
        applyNativeMode(nextMode);
        return;
      }

      const { data } = await supabase.auth.getSession();

      if (!data.session) {
        setModeState('system');
        setAccentColorState('rose');
        applyNativeMode('system');
        return;
      }

      const settings = await getMyPrivacySettings();

      const nextMode = (settings.appearance_mode ?? 'system') as AppearanceMode;
      const nextAccent = (settings.accent_color ?? 'rose') as AccentColor;

      setModeState(nextMode);
      setAccentColorState(nextAccent);
      applyNativeMode(nextMode);
    } catch (error) {
      console.log('Theme refresh skipped:', error);
    }
  }, []);

  useEffect(() => {
    refreshTheme();
  }, [refreshTheme]);

  async function setMode(nextMode: AppearanceMode) {
    setModeState(nextMode);
    applyNativeMode(nextMode);

    try {
      if (await isGuestMode()) {
        await updateGuestThemeSettings({
          appearance_mode: nextMode,
        });
        return;
      }

      await updateMyPrivacySettings({
        appearance_mode: nextMode,
      });
    } catch (error) {
      console.log('Theme mode save failed:', error);
    }
  }

  async function setAccentColor(nextAccent: AccentColor) {
    setAccentColorState(nextAccent);

    try {
      if (await isGuestMode()) {
        await updateGuestThemeSettings({
          accent_color: nextAccent,
        });
        return;
      }

      await updateMyPrivacySettings({
        accent_color: nextAccent,
      });
    } catch (error) {
      console.log('Accent color save failed:', error);
    }
  }

  const value = useMemo(
    () => ({
      mode,
      accentColor,
      palette,
      refreshTheme,
      setMode,
      setAccentColor,
    }),
    [mode, accentColor, palette, refreshTheme]
  );

  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme() {
  const value = useContext(AppThemeContext);

  if (!value) {
    throw new Error('useAppTheme must be used inside AppThemeProvider');
  }

  return value;
}
