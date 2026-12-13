import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';

import { Header } from '@/components/layout/Header';
import { Screen } from '@/components/layout/Screen';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { type } from '@/constants/typography';
import { useAppTheme } from '@/context/AppThemeContext';
import { supabase } from '@/lib/supabase';
import { getGuestAppointments, getGuestMedications, isGuestMode } from '@/services/guest';
import { getMyProfile, type UserProfile } from '@/services/profile';

type SymptomLog = {
  id: string;
  mood: string | null;
  symptoms: string[] | null;
  intensity: number | null;
  notes: string | null;
  created_at: string;
};

type Medication = {
  id: string;
  name: string;
  dosage: string | null;
  time: string | null;
  taken: boolean | null;
};

type Appointment = {
  id: string;
  title: string | null;
  type: string | null;
  date: string | null;
  appointment_date: string | null;
  time: string | null;
  appointment_time: string | null;
  location: string | null;
  clinic_name: string | null;
  status: string | null;
};

type WeeklySummary = {
  careDays: number;
  waterCups: number;
  kickDays: number;
  symptomLogs: number;
};

type DailyStreak = {
  current: number;
  best: number;
  checkedInToday: boolean;
};

type JourneyMode = 'pregnancy' | 'recovery' | 'newborn';

type JourneyShortcut = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  copy: string;
  route: string;
  featured?: boolean;
};

type CopilotSuggestion = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  route: string;
};

const DAILY_CARE_TOTAL = 5;
const WATER_TARGET = 8;
const GUEST_SYMPTOM_LOGS_KEY = 'preggy:guest-symptom-logs';
const JOURNEY_HOME_MODE_KEY = 'preggy:journey-home-mode';
const APP_MODE_KEY = 'preggy:app-mode';
const homeFoetusImage = require('../../assets/images/home-foetus.png');

const emptyWeeklySummary: WeeklySummary = {
  careDays: 0,
  waterCups: 0,
  kickDays: 0,
  symptomLogs: 0,
};

const emptyDailyStreak: DailyStreak = {
  current: 0,
  best: 0,
  checkedInToday: false,
};

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function getChecklistStorageKey(dateKey: string) {
  return `preggy:daily-care:${dateKey}`;
}

function getWaterStorageKey(dateKey: string) {
  return `preggy:water-cups:${dateKey}`;
}

function getKickStorageKey(dateKey: string) {
  return `preggy:kicks:${dateKey}`;
}

function getPlanDoneStorageKey(dateKey: string) {
  return `preggy:daily-plan-done:${dateKey}`;
}

function getReflectionStorageKey(dateKey: string) {
  return `preggy:daily-reflection:${dateKey}`;
}

function parseSavedArray<T = Record<string, unknown>>(raw: string | null): T[] {
  try {
    const parsed = raw ? JSON.parse(raw) : [];

    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function percentWidth(value: number) {
  return `${clamp(value, 0, 100)}%` as `${number}%`;
}

function withAlpha(hex: string, alpha: number) {
  const clean = hex.replace('#', '');

  if (clean.length !== 6) return hex;

  const red = Number.parseInt(clean.slice(0, 2), 16);
  const green = Number.parseInt(clean.slice(2, 4), 16);
  const blue = Number.parseInt(clean.slice(4, 6), 16);

  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function buildLastSevenDateKeys() {
  const today = new Date();

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - index);

    return toDateKey(date);
  });
}

function buildRecentDateKeys(days = 60) {
  const today = new Date();

  return Array.from({ length: days }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - index);

    return toDateKey(date);
  });
}

async function hasDailyCheckIn(dateKey: string) {
  const [doneRaw, reflectionRaw, careRaw, waterRaw, kicksRaw] = await Promise.all([
    AsyncStorage.getItem(getPlanDoneStorageKey(dateKey)),
    AsyncStorage.getItem(getReflectionStorageKey(dateKey)),
    AsyncStorage.getItem(getChecklistStorageKey(dateKey)),
    AsyncStorage.getItem(getWaterStorageKey(dateKey)),
    AsyncStorage.getItem(getKickStorageKey(dateKey)),
  ]);

  const manualDone = parseSavedArray(doneRaw).length > 0;
  const reflectionDone = Boolean(reflectionRaw?.trim());
  const careDone = parseSavedArray(careRaw).length > 0;
  const waterCount = waterRaw ? Number.parseInt(waterRaw, 10) : 0;
  const kickCount = kicksRaw ? Number.parseInt(kicksRaw, 10) : 0;

  return (
    manualDone ||
    reflectionDone ||
    careDone ||
    (Number.isFinite(waterCount) && waterCount > 0) ||
    (Number.isFinite(kickCount) && kickCount > 0)
  );
}

async function getDailyStreak(): Promise<DailyStreak> {
  const dateKeys = buildRecentDateKeys();
  const statuses = await Promise.all(
    dateKeys.map(async (dateKey) => ({
      dateKey,
      checked: await hasDailyCheckIn(dateKey),
    }))
  );

  const checkedInToday = statuses[0]?.checked ?? false;
  const startIndex = checkedInToday ? 0 : 1;

  let current = 0;

  for (let index = startIndex; index < statuses.length; index += 1) {
    if (!statuses[index]?.checked) break;
    current += 1;
  }

  let best = 0;
  let running = 0;

  [...statuses].reverse().forEach((item) => {
    if (item.checked) {
      running += 1;
      best = Math.max(best, running);
    } else {
      running = 0;
    }
  });

  return {
    current,
    best: Math.max(best, current),
    checkedInToday,
  };
}

async function getWeeklyLocalSummary(): Promise<WeeklySummary> {
  const dateKeys = buildLastSevenDateKeys();

  const [careValues, waterValues, kickValues, guestSymptomsRaw] = await Promise.all([
    Promise.all(dateKeys.map((key) => AsyncStorage.getItem(getChecklistStorageKey(key)))),
    Promise.all(dateKeys.map((key) => AsyncStorage.getItem(getWaterStorageKey(key)))),
    Promise.all(dateKeys.map((key) => AsyncStorage.getItem(getKickStorageKey(key)))),
    AsyncStorage.getItem(GUEST_SYMPTOM_LOGS_KEY),
  ]);

  const careLists = careValues.map(parseSavedArray);
  const waterCounts = waterValues.map((value) => {
    const parsed = value ? Number.parseInt(value, 10) : 0;
    return Number.isFinite(parsed) ? clamp(parsed, 0, WATER_TARGET) : 0;
  });
  const kickCounts = kickValues.map((value) => {
    const parsed = value ? Number.parseInt(value, 10) : 0;
    return Number.isFinite(parsed) ? Math.max(parsed, 0) : 0;
  });

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const symptomLogs = parseSavedArray<SymptomLog>(guestSymptomsRaw).filter((item) => {
    const createdAt = typeof item.created_at === 'string' ? Date.parse(item.created_at) : 0;

    return Number.isFinite(createdAt) && createdAt >= sevenDaysAgo;
  }).length;

  return {
    careDays: careLists.filter((list) => list.length > 0).length,
    waterCups: waterCounts.reduce((sum, value) => sum + value, 0),
    kickDays: kickCounts.filter((value) => value > 0).length,
    symptomLogs,
  };
}

function getPregnancyProgress(profile: UserProfile | null) {
  if (profile?.due_date) {
    const dueDate = new Date(`${profile.due_date}T12:00:00`);
    const today = new Date();

    if (!Number.isNaN(dueDate.getTime())) {
      const msPerDay = 1000 * 60 * 60 * 24;
      const daysRemaining = Math.ceil((dueDate.getTime() - today.getTime()) / msPerDay);
      const pregnancyDay = clamp(280 - daysRemaining, 0, 280);

      return {
        week: clamp(Math.floor(pregnancyDay / 7) + 1, 1, 40),
        day: pregnancyDay % 7,
        progress: Math.round((pregnancyDay / 280) * 100),
        daysRemaining: clamp(daysRemaining, 0, 280),
      };
    }
  }

  const week = clamp(profile?.pregnancy_week ?? 24, 1, 40);
  const day = clamp(profile?.pregnancy_days ?? 0, 0, 6);
  const pregnancyDay = (week - 1) * 7 + day;

  return {
    week,
    day,
    progress: Math.round((pregnancyDay / 280) * 100),
    daysRemaining: clamp(280 - pregnancyDay, 0, 280),
  };
}

function buildWeekChips(currentWeek: number) {
  const start = clamp(currentWeek - 2, 1, 36);

  return Array.from({ length: 5 }, (_, index) => start + index).filter((week) => week >= 1 && week <= 40);
}

function getStageCopy(week: number, babyName: string) {
  if (week >= 37) {
    return {
      label: 'Term window',
      title: `${babyName} is getting ready`,
      copy: 'Keep your care team, hospital info, and daily notes close.',
    };
  }

  if (week >= 28) {
    return {
      label: 'Third trimester',
      title: `${babyName} is building rhythm`,
      copy: 'Track movement, appointments, and your daily comfort gently.',
    };
  }

  if (week >= 14) {
    return {
      label: 'Second trimester',
      title: `${babyName} is growing steadily`,
      copy: 'A soft daily check-in helps you notice patterns over time.',
    };
  }

  return {
    label: 'First trimester',
    title: `${babyName} is beginning beautifully`,
    copy: 'Keep notes simple: symptoms, water, rest, and questions.',
  };
}

function formatDate(date?: string | null) {
  if (!date) return 'No date';

  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;

  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function greeting() {
  const hour = new Date().getHours();

  if (hour < 12) return 'Morning';
  if (hour < 18) return 'Afternoon';
  return 'Evening';
}

function buildCopilotSuggestions({
  progress,
  dailyCareDone,
  waterCups,
  todayKicks,
  medicationTotal,
  medicationDone,
  nextAppointment,
  latestLog,
  dailyStreak,
  babyName,
}: {
  progress: { week: number; day: number; daysRemaining: number; progress: number };
  dailyCareDone: number;
  waterCups: number;
  todayKicks: number;
  medicationTotal: number;
  medicationDone: number;
  nextAppointment: Appointment | null;
  latestLog: SymptomLog | null;
  dailyStreak: DailyStreak;
  babyName: string;
}) {
  const suggestions: CopilotSuggestion[] = [];
  const careStarted = dailyCareDone > 0 || waterCups > 0;

  if (!careStarted) {
    suggestions.push({
      icon: 'list-circle-outline',
      title: 'Start today gently',
      detail: 'Open care, water, rest, and small daily tasks.',
      route: '/daily-plan',
    });
  } else if (waterCups < WATER_TARGET) {
    suggestions.push({
      icon: 'water-outline',
      title: 'Top up your water',
      detail: `${WATER_TARGET - waterCups} cups left for today’s goal.`,
      route: '/daily-care',
    });
  }

  if (progress.week >= 28 && todayKicks === 0) {
    suggestions.push({
      icon: 'footsteps-outline',
      title: 'Check movement',
      detail: `Log ${babyName}’s kicks when you have a calm moment.`,
      route: '/kick-counter',
    });
  }

  if (progress.week >= 34) {
    suggestions.push({
      icon: 'timer-outline',
      title: 'Open labour tools',
      detail: 'Timer, contacts, hospital info and birth prep.',
      route: '/labor-mode',
    });
  }

  if (medicationTotal > 0 && medicationDone < medicationTotal) {
    suggestions.push({
      icon: 'medkit-outline',
      title: 'Review meds',
      detail: `${medicationTotal - medicationDone} still marked as not taken.`,
      route: '/medication',
    });
  }

  if (nextAppointment) {
    const visitTitle = nextAppointment.title || nextAppointment.type || 'Today’s visit';
    const visitDate = nextAppointment.appointment_date || nextAppointment.date;
    const visitTime = nextAppointment.appointment_time || nextAppointment.time;

    suggestions.push({
      icon: 'calendar-outline',
      title: 'Prep for appointment',
      detail: `${visitTitle} • ${formatDate(visitDate)}${visitTime ? ` at ${visitTime}` : ''}`,
      route: '/doctor-visit-pack',
    });
  } else if (!latestLog) {
    suggestions.push({
      icon: 'pulse-outline',
      title: 'Log how you feel',
      detail: 'Save mood, symptoms, and notes for today.',
      route: '/log-symptoms',
    });
  }

  if (suggestions.length < 3 && progress.week >= 32) {
    suggestions.push({
      icon: 'bag-handle-outline',
      title: 'Review birth prep',
      detail: 'Check plans, hospital info, and important notes.',
      route: '/birth-preferences',
    });
  }

  if (suggestions.length < 3 && dailyStreak.checkedInToday) {
    suggestions.push({
      icon: 'stats-chart-outline',
      title: 'See your weekly pattern',
      detail: 'Open your soft progress report.',
      route: '/weekly-report',
    });
  }

  if (suggestions.length < 3) {
    suggestions.push({
      icon: 'sparkles-outline',
      title: 'Ask Preggy AI',
      detail: 'Get help with planning, questions, or reminders.',
      route: '/ai-chat?fromHome=1',
    });
  }

  return suggestions.slice(0, 3);
}

function CopilotCard({
  suggestions,
  babyName,
}: {
  suggestions: CopilotSuggestion[];
  babyName: string;
}) {
  const { palette } = useAppTheme();

  return (
    <View style={[styles.copilotCard, { backgroundColor: palette.surface, borderColor: palette.line }]}>
      <View style={styles.copilotTop}>
        <View style={styles.copilotTitleWrap}>
          <Text style={[styles.eyebrow, { color: palette.accent }]}>PREGGY COPILOT</Text>
          <Text style={[styles.copilotTitle, { color: palette.ink }]}>Your next gentle moves</Text>
          <Text style={[styles.copilotCopy, { color: palette.text }]}>
            Smart suggestions for today with {babyName}.
          </Text>
        </View>

        <AnimatedPressable
          onPress={() => router.push('/ai-chat?fromHome=1' as never)}
          style={[styles.copilotAsk, { backgroundColor: palette.accentSoft }]}
        >
          <Ionicons name="sparkles-outline" size={16} color={palette.accent} />
          <Text style={[styles.copilotAskText, { color: palette.accent }]}>Ask</Text>
        </AnimatedPressable>
      </View>

      <View style={styles.copilotList}>
        {suggestions.map((item, index) => (
          <AnimatedPressable
            key={`${item.route}-${index}`}
            onPress={() => router.push(item.route as never)}
            style={[styles.copilotItem, { backgroundColor: palette.canvas, borderColor: palette.line }]}
          >
            <View style={[styles.copilotItemIcon, { backgroundColor: palette.accentSoft }]}>
              <Ionicons name={item.icon} size={18} color={palette.accent} />
            </View>

            <View style={styles.copilotItemText}>
              <Text style={[styles.copilotItemTitle, { color: palette.ink }]}>{item.title}</Text>
              <Text style={[styles.copilotItemDetail, { color: palette.text }]} numberOfLines={1}>
                {item.detail}
              </Text>
            </View>

            <Ionicons name="chevron-forward" size={18} color={palette.muted} />
          </AnimatedPressable>
        ))}
      </View>
    </View>
  );
}

function BabyVisual({
  week,
  palette,
}: {
  week: number;
  palette: ReturnType<typeof useAppTheme>['palette'];
}) {
  const development = clamp(week / 40, 0.35, 1);
  const imageScale = 0.9 + development * 0.12;

  return (
    <View style={styles.visualWrap}>
      <View style={[styles.visualGlowOne, { backgroundColor: withAlpha(palette.accent, 0.16) }]} />
      <View style={[styles.visualGlowTwo, { backgroundColor: withAlpha(palette.accent, 0.1) }]} />

      <Image
        source={homeFoetusImage}
        resizeMode="contain"
        style={[
          styles.foetusImage,
          {
            transform: [{ scale: imageScale }],
          },
        ]}
      />
    </View>
  );
}

function MetricCard({
  icon,
  value,
  label,
  detail,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  value: string;
  label: string;
  detail: string;
  onPress: () => void;
}) {
  const { palette } = useAppTheme();

  return (
    <AnimatedPressable
      onPress={onPress}
      style={[styles.metricCard, { backgroundColor: palette.surface, borderColor: palette.line }]}
    >
      <View style={[styles.metricIcon, { backgroundColor: palette.accentSoft }]}>
        <Ionicons name={icon} size={19} color={palette.accent} />
      </View>

      <Text style={[styles.metricValue, { color: palette.ink }]}>{value}</Text>
      <Text style={[styles.metricLabel, { color: palette.text }]}>{label}</Text>
      <Text style={[styles.metricDetail, { color: palette.muted }]}>{detail}</Text>
    </AnimatedPressable>
  );
}

function ActionCard({
  icon,
  title,
  detail,
  route,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  route: string;
}) {
  const { palette } = useAppTheme();

  return (
    <AnimatedPressable
      onPress={() => router.push(route as never)}
      style={[styles.actionCard, { backgroundColor: palette.surface, borderColor: palette.line }]}
    >
      <View style={[styles.actionIcon, { backgroundColor: palette.accentSoft }]}>
        <Ionicons name={icon} size={21} color={palette.accent} />
      </View>

      <View style={styles.actionCopy}>
        <Text style={[styles.actionTitle, { color: palette.ink }]}>{title}</Text>
        <Text style={[styles.actionDetail, { color: palette.text }]} numberOfLines={1}>
          {detail}
        </Text>
      </View>

      <Ionicons name="chevron-forward" size={19} color={palette.muted} />
    </AnimatedPressable>
  );
}

function JourneyModeSwitcher({
  mode,
  onChange,
}: {
  mode: JourneyMode;
  onChange: (mode: JourneyMode) => void;
}) {
  const { palette } = useAppTheme();

  const modes: Array<{
    id: JourneyMode;
    label: string;
    icon: React.ComponentProps<typeof Ionicons>['name'];
  }> = [
    {
      id: 'pregnancy',
      label: 'Pregnancy',
      icon: 'heart-outline',
    },
    {
      id: 'recovery',
      label: 'Recovery',
      icon: 'leaf-outline',
    },
    {
      id: 'newborn',
      label: 'Newborn',
      icon: 'happy-outline',
    },
  ];

  return (
    <View
      style={[
        styles.journeySwitcher,
        {
          backgroundColor: palette.surface,
          borderColor: palette.line,
        },
      ]}
    >
      {modes.map((item) => {
        const active = item.id === mode;

        return (
          <AnimatedPressable
            key={item.id}
            onPress={() => onChange(item.id)}
            style={[
              styles.journeyModeButton,
              {
                backgroundColor: active
                  ? palette.accent
                  : 'transparent',
              },
            ]}
          >
            <Ionicons
              name={item.icon}
              size={17}
              color={
                active
                  ? palette.onAccent
                  : palette.text
              }
            />

            <Text
              numberOfLines={1}
              style={[
                styles.journeyModeText,
                {
                  color: active
                    ? palette.onAccent
                    : palette.text,
                },
              ]}
            >
              {item.label}
            </Text>
          </AnimatedPressable>
        );
      })}
    </View>
  );
}

function FocusedJourneyHome({
  mode,
  firstName,
}: {
  mode: Exclude<JourneyMode, 'pregnancy'>;
  firstName: string;
}) {
  const { palette } = useAppTheme();

  const recoveryItems: JourneyShortcut[] = [
    {
      icon: 'pulse-outline',
      title: 'Recovery check-in',
      copy: 'Notice your mood, rest and physical comfort.',
      route: '/recovery-check-in',
      featured: true,
    },
    {
      icon: 'battery-half-outline',
      title: 'Energy budget',
      copy: 'Plan today around the energy you actually have.',
      route: '/energy-budget',
    },
    {
      icon: 'leaf-outline',
      title: 'Comfort profile',
      copy: 'Record what helps you feel safe and supported.',
      route: '/comfort-profile',
    },
    {
      icon: 'people-outline',
      title: 'Load Share',
      copy: 'Move household responsibilities to your support circle.',
      route: '/load-share',
    },
    {
      icon: 'heart-outline',
      title: 'Support Signal',
      copy: 'Tell your people what you need today.',
      route: '/support-signal',
    },
    {
      icon: 'home-outline',
      title: 'Postpartum plan',
      copy: 'Organise rest, recovery and support at home.',
      route: '/postpartum-plan',
    },
  ];

  const newbornItems: JourneyShortcut[] = [
    {
      icon: 'grid-outline',
      title: 'Newborn Dashboard',
      copy: 'See feeding, diapers, sleep and recent activity.',
      route: '/newborn-dashboard',
      featured: true,
    },
    {
      icon: 'moon-outline',
      title: 'Night Shift',
      copy: 'Use the calm one-handed care console.',
      route: '/night-shift',
    },
    {
      icon: 'swap-horizontal',
      title: 'Care Shift Handoff',
      copy: 'Prepare the next caregiver with one summary.',
      route: '/care-shift-handoff',
    },
    {
      icon: 'restaurant-outline',
      title: 'Feeding',
      copy: 'Record breastfeeding, bottles and formula.',
      route: '/newborn-feeding',
    },
    {
      icon: 'water-outline',
      title: 'Diapers',
      copy: 'Track wet, dirty and mixed changes.',
      route: '/newborn-diaper',
    },
    {
      icon: 'bed-outline',
      title: 'Sleep',
      copy: 'Start a sleep timer and review sessions.',
      route: '/newborn-sleep',
    },
  ];

  const recovery = mode === 'recovery';
  const items = recovery ? recoveryItems : newbornItems;

  return (
    <>
      <View style={styles.focusedWelcome}>
        <Text style={[styles.focusedEyebrow, { color: palette.accent }]}>
          {recovery ? 'RECOVERY HOME' : 'NEWBORN HOME'}
        </Text>

        <Text style={[styles.focusedGreeting, { color: palette.ink }]}>
          {recovery
            ? 'Take care of yourself, ' + firstName
            : 'A calmer view of baby care'}
        </Text>

        <Text style={[styles.focusedIntro, { color: palette.text }]}>
          {recovery
            ? 'Your recovery deserves the same attention as every other part of the journey.'
            : 'Only the newborn tools you need, without the pregnancy dashboard.'}
        </Text>
      </View>

      <AnimatedPressable
        onPress={() => router.push(items[0].route as never)}
        style={[
          styles.focusedHero,
          { backgroundColor: palette.accent },
        ]}
      >
        <View style={styles.focusedHeroTop}>
          <View style={styles.focusedHeroIcon}>
            <Ionicons
              name={items[0].icon}
              size={28}
              color={palette.accent}
            />
          </View>

          <View style={styles.focusedHeroBadge}>
            <Text
              style={[
                styles.focusedHeroBadgeText,
                { color: palette.onAccent },
              ]}
            >
              OPEN
            </Text>
          </View>
        </View>

        <Text
          style={[
            styles.focusedHeroLabel,
            { color: palette.onAccent },
          ]}
        >
          {recovery ? 'YOUR RECOVERY TODAY' : 'BABY CARE TODAY'}
        </Text>

        <Text
          style={[
            styles.focusedHeroTitle,
            { color: palette.onAccent },
          ]}
        >
          {items[0].title}
        </Text>

        <Text
          style={[
            styles.focusedHeroCopy,
            { color: palette.onAccent },
          ]}
        >
          {items[0].copy}
        </Text>
      </AnimatedPressable>

      <View style={styles.focusedSectionHeading}>
        <View>
          <Text style={[styles.focusedEyebrow, { color: palette.accent }]}>
            {recovery ? 'SUPPORT YOUR HEALING' : 'QUICK CARE'}
          </Text>
          <Text style={[styles.focusedSectionTitle, { color: palette.ink }]}>
            {recovery ? 'What do you need?' : 'What does baby need?'}
          </Text>
        </View>

        <AnimatedPressable
          onPress={() => router.push('/family-care' as never)}
        >
          <Text style={[styles.focusedSeeAll, { color: palette.accent }]}>
            Family Care
          </Text>
        </AnimatedPressable>
      </View>

      <View style={styles.focusedGrid}>
        {items.slice(1).map((item) => (
          <AnimatedPressable
            key={item.route}
            onPress={() => router.push(item.route as never)}
            style={[
              styles.focusedCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.line,
              },
            ]}
          >
            <View
              style={[
                styles.focusedCardIcon,
                { backgroundColor: palette.accentSoft },
              ]}
            >
              <Ionicons
                name={item.icon}
                size={23}
                color={palette.accent}
              />
            </View>

            <Text style={[styles.focusedCardTitle, { color: palette.ink }]}>
              {item.title}
            </Text>

            <Text style={[styles.focusedCardCopy, { color: palette.text }]}>
              {item.copy}
            </Text>

            <View
              style={[
                styles.focusedCardArrow,
                { backgroundColor: palette.softSurface },
              ]}
            >
              <Ionicons
                name="arrow-forward"
                size={16}
                color={palette.accent}
              />
            </View>
          </AnimatedPressable>
        ))}
      </View>

      <AnimatedPressable
        onPress={() =>
          router.push(
            recovery
              ? '/support-signal' as never
              : '/visitor-plan' as never
          )
        }
        style={[
          styles.focusedBottomCard,
          {
            backgroundColor: palette.ink,
            borderColor: palette.ink,
          },
        ]}
      >
        <View>
          <Text
            style={[
              styles.focusedBottomEyebrow,
              { color: palette.accentSoft },
            ]}
          >
            {recovery ? 'ASK FOR SUPPORT' : 'PROTECT YOUR FAMILY'}
          </Text>

          <Text
            style={[
              styles.focusedBottomTitle,
              { color: palette.surface },
            ]}
          >
            {recovery ? 'Send a Support Signal' : 'Open Visitor Gate'}
          </Text>
        </View>

        <Ionicons
          name="arrow-forward"
          size={21}
          color={palette.surface}
        />
      </AnimatedPressable>
    </>
  );
}

export default function HomeScreen() {
  const { palette } = useAppTheme();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [latestLog, setLatestLog] = useState<SymptomLog | null>(null);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [nextAppointment, setNextAppointment] = useState<Appointment | null>(null);
  const [dailyCareDone, setDailyCareDone] = useState(0);
  const [waterCups, setWaterCups] = useState(0);
  const [todayKicks, setTodayKicks] = useState(0);
  const [weeklySummary, setWeeklySummary] = useState<WeeklySummary>(emptyWeeklySummary);
  const [dailyStreak, setDailyStreak] = useState<DailyStreak>(emptyDailyStreak);
  const [loading, setLoading] = useState(true);
  const [previewWeek, setPreviewWeek] = useState<number | null>(null);
  const [journeyMode, setJourneyMode] =
    useState<JourneyMode>('pregnancy');
  const [journeyModeLoaded, setJourneyModeLoaded] = useState(false);

  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const progress = useMemo(() => getPregnancyProgress(profile), [profile]);
  const babyName = profile?.baby_nickname || 'Baby';
  const firstName = profile?.full_name?.split(' ')?.[0] || 'Mama';

  useEffect(() => {
    setPreviewWeek(null);
  }, [progress.week]);

  useEffect(() => {
    let mounted = true;

    async function loadJourneyMode() {
      try {
        const values = await AsyncStorage.multiGet([
          JOURNEY_HOME_MODE_KEY,
          APP_MODE_KEY,
        ]);

        if (!mounted) return;

        const savedHomeMode = values[0]?.[1];
        const savedAppMode = values[1]?.[1];

        if (
          savedHomeMode === 'pregnancy' ||
          savedHomeMode === 'recovery' ||
          savedHomeMode === 'newborn'
        ) {
          setJourneyMode(savedHomeMode);
        } else if (savedAppMode === 'newborn') {
          setJourneyMode('newborn');
        }
      } catch (error) {
        console.log('Journey mode load error:', error);
      } finally {
        if (mounted) setJourneyModeLoaded(true);
      }
    }

    void loadJourneyMode();

    return () => {
      mounted = false;
    };
  }, []);

  const activeWeek = previewWeek ?? progress.week;
  const activeDay = activeWeek === progress.week ? progress.day : 0;
  const activePregnancyDay = clamp((activeWeek - 1) * 7 + activeDay, 0, 280);
  const activeProgress = Math.round((activePregnancyDay / 280) * 100);
  const activeDaysRemaining = clamp(280 - activePregnancyDay, 0, 280);
  const stage = useMemo(() => getStageCopy(activeWeek, babyName), [activeWeek, babyName]);
  const weekChips = useMemo(() => buildWeekChips(progress.week), [progress.week]);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;

      async function loadHome() {
        setLoading(true);

        try {
          const guest = await isGuestMode().catch(() => false);

          try {
            const profileData = await getMyProfile();
            if (mounted) setProfile(profileData);
          } catch (error) {
            console.log('Home profile skipped:', error);
            if (mounted) setProfile(null);
          }

          const [savedCare, savedWater, savedKicks] = await Promise.all([
            AsyncStorage.getItem(getChecklistStorageKey(todayKey)),
            AsyncStorage.getItem(getWaterStorageKey(todayKey)),
            AsyncStorage.getItem(getKickStorageKey(todayKey)),
          ]);

          if (!mounted) return;

          const parsedCare = parseSavedArray(savedCare);
          const parsedWater = savedWater ? Number.parseInt(savedWater, 10) : 0;
          const parsedKicks = savedKicks ? Number.parseInt(savedKicks, 10) : 0;

          setDailyCareDone(Math.min(parsedCare.length, DAILY_CARE_TOTAL));
          setWaterCups(Number.isFinite(parsedWater) ? clamp(parsedWater, 0, WATER_TARGET) : 0);
          setTodayKicks(Number.isFinite(parsedKicks) ? Math.max(parsedKicks, 0) : 0);

          if (guest) {
            const [guestSymptomRaw, guestMedications, guestAppointments] = await Promise.all([
              AsyncStorage.getItem(GUEST_SYMPTOM_LOGS_KEY),
              getGuestMedications(),
              getGuestAppointments(),
            ]);

            if (!mounted) return;

            const guestSymptoms = parseSavedArray<SymptomLog>(guestSymptomRaw);
            const latestGuestLog = guestSymptoms.find((item) =>
              typeof item.created_at === 'string' && item.created_at.startsWith(todayKey)
            );

            setLatestLog(latestGuestLog ?? null);
            setMedications(
              guestMedications.map((item) => ({
                id: item.id,
                name: item.name,
                dosage: item.dosage,
                time: item.time,
                taken: item.taken,
              }))
            );

            const upcomingGuestAppointment = guestAppointments.find((item) => {
              const appointmentDate = item.appointment_date || item.date;
              return item.status !== 'Cancelled' && appointmentDate === todayKey;
            });

            setNextAppointment(
              upcomingGuestAppointment
                ? {
                    id: upcomingGuestAppointment.id,
                    title: upcomingGuestAppointment.title,
                    type: upcomingGuestAppointment.type,
                    date: upcomingGuestAppointment.date,
                    appointment_date: upcomingGuestAppointment.appointment_date,
                    time: upcomingGuestAppointment.time,
                    appointment_time: upcomingGuestAppointment.appointment_time,
                    location: upcomingGuestAppointment.location,
                    clinic_name: upcomingGuestAppointment.clinic_name,
                    status: upcomingGuestAppointment.status,
                  }
                : null
            );
          } else {
            const { data: sessionData } = await supabase.auth.getSession();
            const userId = sessionData.session?.user?.id;

            if (userId) {
              const [logResult, medsResult, appointmentResult] = await Promise.all([
                supabase
                  .from('symptom_logs')
                  .select('*')
                  .eq('user_id', userId)
                  .gte('created_at', `${todayKey}T00:00:00`)
                  .lt('created_at', `${todayKey}T23:59:59`)
                  .order('created_at', { ascending: false })
                  .limit(1)
                  .maybeSingle(),
                supabase.from('medications').select('*').eq('user_id', userId),
                supabase
                  .from('appointments')
                  .select('*')
                  .eq('user_id', userId)
                  .neq('status', 'Cancelled')
                  .or(`appointment_date.eq.${todayKey},date.eq.${todayKey}`)
                  .limit(1)
                  .maybeSingle(),
              ]);

              if (!mounted) return;

              if (!logResult.error) setLatestLog((logResult.data as SymptomLog | null) ?? null);
              if (!medsResult.error) setMedications((medsResult.data ?? []) as Medication[]);
              if (!appointmentResult.error) setNextAppointment((appointmentResult.data as Appointment | null) ?? null);
            }
          }

          const [nextWeeklySummary, nextDailyStreak] = await Promise.all([
            getWeeklyLocalSummary(),
            getDailyStreak(),
          ]);

          if (!mounted) return;

          setWeeklySummary(nextWeeklySummary);
          setDailyStreak(nextDailyStreak);
        } catch (error) {
          console.log('Home dashboard error:', error);
        } finally {
          if (mounted) setLoading(false);
        }
      }

      void loadHome();

      return () => {
        mounted = false;
      };
    }, [todayKey])
  );

  const medicationDone = medications.filter((item) => item.taken).length;
  const medicationTotal = medications.length;
  const dailyCareProgress = Math.round(((dailyCareDone + waterCups) / (DAILY_CARE_TOTAL + WATER_TARGET)) * 100);

  const symptomText = latestLog?.symptoms?.length
    ? latestLog.symptoms.join(', ')
    : latestLog?.mood
      ? `${latestLog.mood} mood logged`
      : 'No symptoms logged today';

  const appointmentDate = nextAppointment?.appointment_date || nextAppointment?.date;
  const appointmentTime = nextAppointment?.appointment_time || nextAppointment?.time;
  const appointmentTitle = nextAppointment?.title || nextAppointment?.type || 'Visit Summary';
  const appointmentDetail = nextAppointment
    ? `${formatDate(appointmentDate)}${appointmentTime ? ` • ${appointmentTime}` : ''}`
    : 'Review symptoms, medicines, and questions';

  function selectJourneyMode(nextMode: JourneyMode) {
    setJourneyMode(nextMode);

    AsyncStorage.setItem(
      JOURNEY_HOME_MODE_KEY,
      nextMode
    ).catch((error) => {
      console.log('Journey mode save error:', error);
    });
  }

  const copilotSuggestions = useMemo(
    () =>
      buildCopilotSuggestions({
        progress,
        dailyCareDone,
        waterCups,
        todayKicks,
        medicationTotal,
        medicationDone,
        nextAppointment,
        latestLog,
        dailyStreak,
        babyName,
      }),
    [progress, dailyCareDone, waterCups, todayKicks, medicationTotal, medicationDone, nextAppointment, latestLog, dailyStreak, babyName]
  );

  if (journeyMode !== 'pregnancy' && journeyModeLoaded) {
    return (
      <Screen bottomSpace={118}>
        <Header title="Preggy" />

        <JourneyModeSwitcher
          mode={journeyMode}
          onChange={selectJourneyMode}
        />

        <FocusedJourneyHome
          mode={journeyMode}
          firstName={firstName}
        />
      </Screen>
    );
  }

  return (
    <Screen bottomSpace={118}>
      <Header title="Preggy" />

      <View style={styles.welcomeRow}>
        <View style={styles.welcomeCopy}>
          <Text style={[styles.welcomeEyebrow, { color: palette.accent }]}>
            PREGGY TODAY
          </Text>

          <Text style={[styles.welcomeTitle, { color: palette.ink }]}>
            {greeting()}, {firstName}
          </Text>

          <Text style={[styles.welcomeSubtitle, { color: palette.text }]}>
            {activeDaysRemaining > 0
              ? `Week ${activeWeek} · ${activeDaysRemaining} days to go`
              : `Week ${activeWeek} · Due date window`}
          </Text>
        </View>

        <AnimatedPressable
          onPress={() => router.push('/family-care' as never)}
          style={[
            styles.welcomeAction,
            {
              backgroundColor: palette.accentSoft,
              borderColor: palette.line,
            },
          ]}
        >
          <Ionicons
            name="people-outline"
            size={22}
            color={palette.accent}
          />
        </AnimatedPressable>
      </View>

      <JourneyModeSwitcher
        mode={journeyMode}
        onChange={selectJourneyMode}
      />

      <View
        style={[
          styles.weekNavigation,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <View>
          <Text style={[styles.weekNavigationLabel, { color: palette.muted }]}>
            VIEWING
          </Text>

          <Text style={[styles.weekNavigationTitle, { color: palette.ink }]}>
            Week {activeWeek}
          </Text>
        </View>

        <Text style={[styles.weekNavigationStage, { color: palette.accent }]}>
          {stage.label}
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.weekStrip}
      >
        {weekChips.map((week) => {
          const active = week === activeWeek;

          return (
            <AnimatedPressable
              key={week}
              onPress={() => setPreviewWeek(week)}
              style={[
                styles.weekChip,
                {
                  backgroundColor: active ? palette.accent : palette.accentSoft,
                  borderColor: active ? palette.accent : palette.line,
                },
              ]}
            >
              <Text style={[styles.weekChipText, { color: active ? palette.onAccent : palette.accent }]}>
                {week} week
              </Text>
            </AnimatedPressable>
          );
        })}
      </ScrollView>

      <AnimatedPressable
        onPress={() => router.push('/baby-growth' as never)}
        style={styles.babyCardTouch}
      >
        <LinearGradient
          colors={[
            palette.surface,
            palette.softSurface,
            withAlpha(palette.accent, palette.isDark ? 0.13 : 0.07),
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.babyCard,
            {
              borderColor: palette.line,
              shadowColor: palette.shadow,
            },
          ]}
        >
          <View
            style={[
              styles.babyArtworkFrame,
              {
                backgroundColor: '#FFFFFF',
                borderColor: palette.line,
              },
            ]}
          >
            <BabyVisual week={activeWeek} palette={palette} />

            <View style={styles.artworkLabel}>
              <Ionicons name="sparkles" size={13} color={palette.accent} />
              <Text
                style={[
                  styles.artworkLabelText,
                  { color: palette.ink },
                ]}
              >
                WEEK {activeWeek} DEVELOPMENT
              </Text>
            </View>
          </View>

          <View style={styles.babyCardFooter}>
            <View
              style={[
                styles.babyFooterIcon,
                { backgroundColor: palette.accentSoft },
              ]}
            >
              <Ionicons
                name="leaf-outline"
                size={22}
                color={palette.accent}
              />
            </View>

            <View style={styles.babyFooterCopy}>
              <Text
                style={[
                  styles.babyFooterEyebrow,
                  { color: palette.accent },
                ]}
              >
                {stage.label.toUpperCase()}
              </Text>

              <View style={styles.babyFooterNumbers}>
                <Text
                  style={[
                    styles.babyFooterWeek,
                    { color: palette.ink },
                  ]}
                >
                  {activeWeek}
                </Text>
                <Text
                  style={[
                    styles.babyFooterUnit,
                    { color: palette.text },
                  ]}
                >
                  weeks
                </Text>

                <View
                  style={[
                    styles.babyFooterDot,
                    { backgroundColor: palette.line },
                  ]}
                />

                <Text
                  style={[
                    styles.babyFooterWeek,
                    { color: palette.ink },
                  ]}
                >
                  {activeDay}
                </Text>
                <Text
                  style={[
                    styles.babyFooterUnit,
                    { color: palette.text },
                  ]}
                >
                  days
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.babyFooterArrow,
                { backgroundColor: palette.accent },
              ]}
            >
              <Ionicons
                name="arrow-forward"
                size={18}
                color={palette.onAccent}
              />
            </View>
          </View>
        </LinearGradient>
      </AnimatedPressable>

      <View style={[styles.progressMini, { backgroundColor: palette.surface, borderColor: palette.line }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: palette.accent }]}>TODAY WITH {babyName.toUpperCase()}</Text>
          <Text style={[styles.stageTitle, { color: palette.ink }]}>{stage.title}</Text>
          <Text style={[styles.stageCopy, { color: palette.text }]}>{stage.copy}</Text>
        </View>

        <View style={[styles.percentBubble, { backgroundColor: palette.accentSoft }]}>
          <Text style={[styles.percentValue, { color: palette.accent }]}>{activeProgress}%</Text>
        </View>
      </View>

      <View style={[styles.progressTrack, { backgroundColor: palette.accentSoft }]}>
        <View style={[styles.progressFill, { width: percentWidth(activeProgress), backgroundColor: palette.accent }]} />
      </View>

      <View style={styles.homeSectionHeading}>
        <View>
          <Text style={[styles.eyebrow, { color: palette.accent }]}>
            DAILY RHYTHM
          </Text>

          <Text style={[styles.homeSectionTitle, { color: palette.ink }]}>
            Your care today
          </Text>
        </View>

        <Text style={[styles.homeSectionHint, { color: palette.muted }]}>
          Tap to update
        </Text>
      </View>

      <View style={styles.metricGrid}>
        <MetricCard
          icon="water-outline"
          value={`${dailyCareDone}/${DAILY_CARE_TOTAL}`}
          label="Care"
          detail={`${waterCups}/${WATER_TARGET} water`}
          onPress={() => router.push('/daily-care' as never)}
        />

        <MetricCard
          icon="footsteps-outline"
          value={`${todayKicks}`}
          label="Movement"
          detail="kicks today"
          onPress={() => router.push('/kick-counter' as never)}
        />

        <MetricCard
          icon="medkit-outline"
          value={medicationTotal ? `${medicationDone}/${medicationTotal}` : '0'}
          label="Meds"
          detail={medicationTotal ? 'taken' : 'no routine'}
          onPress={() => router.push('/medication' as never)}
        />
      </View>

      <CopilotCard
        suggestions={copilotSuggestions}
        babyName={babyName}
      />

      <AnimatedPressable
        onPress={() => router.push('/my-week' as never)}
        style={[
          styles.myWeekCard,
          {
            backgroundColor: palette.accent,
            borderColor: palette.accent,
          },
        ]}
      >
        <View style={styles.myWeekIcon}>
          <Ionicons
            name="calendar-clear-outline"
            size={26}
            color={palette.onAccent}
          />
        </View>

        <View style={styles.myWeekContent}>
          <Text
            style={[
              styles.myWeekKicker,
              { color: palette.onAccent },
            ]}
          >
            MY WEEK
          </Text>
          <Text
            style={[
              styles.myWeekTitle,
              { color: palette.onAccent },
            ]}
          >
            See everything coming up
          </Text>
          <Text
            style={[
              styles.myWeekCopy,
              { color: palette.onAccent },
            ]}
          >
            Appointments, medication, care checks and questions.
          </Text>
        </View>

        <Ionicons
          name="arrow-forward"
          size={21}
          color={palette.onAccent}
        />
      </AnimatedPressable>

      <AnimatedPressable
        onPress={() => router.push('/preggy-pace' as never)}
        style={[
          styles.paceCard,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <View
          style={[
            styles.paceIcon,
            { backgroundColor: palette.accentSoft },
          ]}
        >
          <Ionicons name="battery-half-outline" size={25} color={palette.accent} />
        </View>

        <View style={styles.paceCopy}>
          <Text style={[styles.paceEyebrow, { color: palette.accent }]}>
            NEW · PREGGY PACE
          </Text>
          <Text style={[styles.paceTitle, { color: palette.ink }]}>
            Plan for your energy
          </Text>
          <Text style={[styles.paceDetail, { color: palette.text }]}>
            Turn how you feel into a kinder plan for today.
          </Text>
        </View>

        <View
          style={[
            styles.paceArrow,
            { backgroundColor: palette.accent },
          ]}
        >
          <Ionicons name="arrow-forward" size={18} color={palette.onAccent} />
        </View>
      </AnimatedPressable>

      <AnimatedPressable
        onPress={() => router.push('/support-signal' as never)}
        style={[
          styles.supportSignalCard,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <View
          style={[
            styles.supportSignalIcon,
            { backgroundColor: palette.accentSoft },
          ]}
        >
          <Ionicons
            name="heart-outline"
            size={25}
            color={palette.accent}
          />
        </View>

        <View style={styles.supportSignalCopy}>
          <Text
            style={[
              styles.supportSignalEyebrow,
              { color: palette.accent },
            ]}
          >
            SUPPORT SIGNAL
          </Text>
          <Text
            style={[
              styles.supportSignalTitle,
              { color: palette.ink },
            ]}
          >
            Tell them what you need
          </Text>
          <Text
            style={[
              styles.supportSignalDetail,
              { color: palette.text },
            ]}
          >
            Create and share a caring daily support message.
          </Text>
        </View>

        <View
          style={[
            styles.supportSignalArrow,
            { backgroundColor: palette.accent },
          ]}
        >
          <Ionicons
            name="arrow-forward"
            size={18}
            color={palette.onAccent}
          />
        </View>
      </AnimatedPressable>

      <AnimatedPressable
        onPress={() => router.push('/load-share' as never)}
        style={[
          styles.loadShareCard,
          {
            backgroundColor: palette.ink,
            borderColor: palette.ink,
          },
        ]}
      >
        <View
          style={[
            styles.loadShareIcon,
            { backgroundColor: palette.accent },
          ]}
        >
          <Ionicons
            name="people-outline"
            size={25}
            color={palette.onAccent}
          />
        </View>

        <View style={styles.loadShareCopy}>
          <Text
            style={[
              styles.loadShareEyebrow,
              { color: palette.accentSoft },
            ]}
          >
            LOAD SHARE
          </Text>
          <Text
            style={[
              styles.loadShareTitle,
              { color: palette.surface },
            ]}
          >
            Share what you carry
          </Text>
          <Text
            style={[
              styles.loadShareDetail,
              { color: palette.muted },
            ]}
          >
            Reassign responsibilities and protect your energy.
          </Text>
        </View>

        <View
          style={[
            styles.loadShareArrow,
            { backgroundColor: palette.surface },
          ]}
        >
          <Ionicons
            name="arrow-forward"
            size={18}
            color={palette.ink}
          />
        </View>
      </AnimatedPressable>

      <View style={[styles.sectionCard, { backgroundColor: palette.surface, borderColor: palette.line }]}>
        <View style={styles.sectionTop}>
          <View>
            <Text style={[styles.eyebrow, { color: palette.accent }]}>YOUR DAY</Text>
            <Text style={[styles.sectionTitle, { color: palette.ink }]}>Today’s plan</Text>
          </View>

          {loading ? <ActivityIndicator color={palette.accent} /> : null}
        </View>

        <ActionCard
          icon="list-circle-outline"
          title="Open daily plan"
          detail={`${dailyCareProgress}% care complete • ${dailyStreak.current} day streak`}
          route="/daily-plan"
        />

        <ActionCard
          icon="pulse-outline"
          title="Log symptoms"
          detail={symptomText}
          route="/log-symptoms"
        />

        <ActionCard
          icon="calendar-outline"
          title={appointmentTitle}
          detail={appointmentDetail}
          route="/doctor-visit-pack"
        />
      </View>

      <View style={[styles.weeklyCard, { backgroundColor: palette.surface, borderColor: palette.line }]}>
        <View style={styles.sectionTop}>
          <View>
            <Text style={[styles.eyebrow, { color: palette.accent }]}>WEEKLY SNAPSHOT</Text>
            <Text style={[styles.sectionTitle, { color: palette.ink }]}>Soft progress</Text>
          </View>

          <AnimatedPressable
            onPress={() => router.push('/weekly-report' as never)}
            style={[styles.reportButton, { backgroundColor: palette.accentSoft }]}
          >
            <Text style={[styles.reportText, { color: palette.accent }]}>Report</Text>
          </AnimatedPressable>
        </View>

        <View style={styles.snapshotRow}>
          <View style={[styles.snapshotItem, { backgroundColor: palette.canvas, borderColor: palette.line }]}>
            <Text style={[styles.snapshotValue, { color: palette.ink }]}>{weeklySummary.careDays}/7</Text>
            <Text style={[styles.snapshotLabel, { color: palette.text }]}>care days</Text>
          </View>

          <View style={[styles.snapshotItem, { backgroundColor: palette.canvas, borderColor: palette.line }]}>
            <Text style={[styles.snapshotValue, { color: palette.ink }]}>{weeklySummary.waterCups}</Text>
            <Text style={[styles.snapshotLabel, { color: palette.text }]}>water</Text>
          </View>

          <View style={[styles.snapshotItem, { backgroundColor: palette.canvas, borderColor: palette.line }]}>
            <Text style={[styles.snapshotValue, { color: palette.ink }]}>{weeklySummary.kickDays}</Text>
            <Text style={[styles.snapshotLabel, { color: palette.text }]}>kick days</Text>
          </View>

          <View style={[styles.snapshotItem, { backgroundColor: palette.canvas, borderColor: palette.line }]}>
            <Text style={[styles.snapshotValue, { color: palette.ink }]}>{weeklySummary.symptomLogs}</Text>
            <Text style={[styles.snapshotLabel, { color: palette.text }]}>logs</Text>
          </View>
        </View>
      </View>

      <View style={styles.bottomActions}>
        <AnimatedPressable
          onPress={() => router.push('/timeline' as never)}
          style={[styles.bottomButton, { backgroundColor: palette.surface, borderColor: palette.line }]}
        >
          <Ionicons name="calendar-outline" size={20} color={palette.accent} />
          <Text style={[styles.bottomButtonText, { color: palette.ink }]}>Timeline</Text>
        </AnimatedPressable>

        <AnimatedPressable
          onPress={() => router.push('/tools' as never)}
          style={[styles.bottomButton, { backgroundColor: palette.surface, borderColor: palette.line }]}
        >
          <Ionicons name="grid-outline" size={20} color={palette.accent} />
          <Text style={[styles.bottomButtonText, { color: palette.ink }]}>Tools</Text>
        </AnimatedPressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  journeySwitcher: {
    minHeight: 62,
    borderRadius: 21,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 5,
    marginTop: 5,
    marginBottom: 16,
    flexDirection: 'row',
    gap: 4,
  },
  journeyModeButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 17,
    paddingHorizontal: 5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  journeyModeText: {
    ...type.tiny,
    fontSize: 9,
  },
  focusedWelcome: {
    minHeight: 142,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  focusedEyebrow: {
    ...type.tiny,
    letterSpacing: 1.1,
  },
  focusedGreeting: {
    ...type.hero,
    fontSize: 32,
    lineHeight: 39,
    marginTop: 5,
  },
  focusedIntro: {
    ...type.body,
    marginTop: 6,
    maxWidth: 330,
  },
  focusedHero: {
    minHeight: 270,
    borderRadius: 32,
    padding: 21,
    justifyContent: 'flex-end',
  },
  focusedHeroTop: {
    position: 'absolute',
    top: 20,
    left: 21,
    right: 21,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  focusedHeroIcon: {
    width: 53,
    height: 53,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusedHeroBadge: {
    minHeight: 35,
    borderRadius: 15,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255,255,255,0.17)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusedHeroBadgeText: {
    ...type.tiny,
    fontSize: 9,
  },
  focusedHeroLabel: {
    ...type.tiny,
    letterSpacing: 1,
    opacity: 0.8,
  },
  focusedHeroTitle: {
    ...type.title,
    fontSize: 29,
    lineHeight: 35,
    marginTop: 6,
  },
  focusedHeroCopy: {
    ...type.body,
    marginTop: 7,
    opacity: 0.85,
  },
  focusedSectionHeading: {
    minHeight: 91,
    paddingBottom: 13,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  focusedSectionTitle: {
    ...type.title,
    fontSize: 23,
    lineHeight: 29,
    marginTop: 3,
  },
  focusedSeeAll: {
    ...type.small,
    fontWeight: '800',
    marginBottom: 3,
  },
  focusedGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  focusedCard: {
    width: '48%',
    minHeight: 190,
    borderRadius: 25,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 15,
  },
  focusedCardIcon: {
    width: 47,
    height: 47,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusedCardTitle: {
    ...type.bodyStrong,
    fontSize: 16,
    marginTop: 14,
  },
  focusedCardCopy: {
    ...type.small,
    marginTop: 4,
    paddingRight: 4,
  },
  focusedCardArrow: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 34,
    height: 34,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusedBottomCard: {
    minHeight: 92,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 17,
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  focusedBottomEyebrow: {
    ...type.tiny,
    fontSize: 8,
    letterSpacing: 0.9,
  },
  focusedBottomTitle: {
    ...type.bodyStrong,
    fontSize: 17,
    marginTop: 3,
  },
  myWeekCard: {
    minHeight: 116,
    borderWidth: 1,
    borderRadius: 27,
    padding: 17,
    marginBottom: 15,
    flexDirection: 'row',
    alignItems: 'center',
  },
  myWeekIcon: {
    width: 54,
    height: 54,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  myWeekContent: {
    flex: 1,
    marginHorizontal: 13,
  },
  myWeekKicker: {
    ...type.tiny,
    letterSpacing: 1,
    opacity: 0.82,
  },
  myWeekTitle: {
    ...type.bodyStrong,
    fontSize: 18,
    marginTop: 3,
  },
  myWeekCopy: {
    ...type.tiny,
    lineHeight: 16,
    marginTop: 3,
    opacity: 0.86,
  },
  welcomeRow: {
    minHeight: 94,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 7,
    marginBottom: 13,
  },
  welcomeCopy: {
    flex: 1,
    paddingRight: 14,
  },
  welcomeEyebrow: {
    ...type.section,
    letterSpacing: 1.35,
    marginBottom: 4,
  },
  welcomeTitle: {
    ...type.hero,
    fontSize: 31,
    lineHeight: 38,
    letterSpacing: -0.8,
  },
  welcomeSubtitle: {
    ...type.small,
    marginTop: 4,
  },
  welcomeAction: {
    width: 52,
    height: 52,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekNavigation: {
    minHeight: 64,
    borderRadius: 21,
    borderWidth: 1,
    paddingHorizontal: 15,
    marginBottom: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weekNavigationLabel: {
    ...type.tiny,
    fontSize: 9,
    letterSpacing: 1.1,
  },
  weekNavigationTitle: {
    ...type.bodyStrong,
    fontSize: 17,
    marginTop: 1,
  },
  weekNavigationStage: {
    ...type.small,
  },
  homeSectionHeading: {
    minHeight: 64,
    marginTop: 3,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  homeSectionTitle: {
    ...type.title,
    fontSize: 23,
    lineHeight: 29,
    marginTop: 3,
  },
  homeSectionHint: {
    ...type.tiny,
    marginBottom: 4,
  },
  topCenter: {
    alignItems: 'center',
    marginTop: 2,
    marginBottom: 14,
  },
  daysTitle: {
    ...type.bodyStrong,
    fontSize: 19,
    lineHeight: 24,
  },
  daysSubtitle: {
    ...type.small,
    marginTop: 2,
  },
  weekStrip: {
    gap: 9,
    paddingBottom: 16,
    paddingRight: 8,
  },
  weekChip: {
    minHeight: 34,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekChipText: {
    ...type.tiny,
    fontSize: 12,
  },
  babyCardTouch: {
    marginBottom: 12,
  },
  babyCard: {
    height: 390,
    borderRadius: 34,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.1,
    shadowRadius: 28,
    elevation: 5,
  },
  babyArtworkFrame: {
    height: 278,
    borderRadius: 27,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative',
  },
  artworkLabel: {
    position: 'absolute',
    top: 14,
    left: 14,
    zIndex: 5,
    minHeight: 32,
    borderRadius: 16,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
  artworkLabelText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  babyCardFooter: {
    flex: 1,
    minHeight: 82,
    paddingHorizontal: 6,
    paddingTop: 13,
    flexDirection: 'row',
    alignItems: 'center',
  },
  babyFooterIcon: {
    width: 48,
    height: 48,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  babyFooterCopy: {
    flex: 1,
    paddingHorizontal: 13,
  },
  babyFooterEyebrow: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  babyFooterNumbers: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  babyFooterWeek: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  babyFooterUnit: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  babyFooterDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginHorizontal: 3,
    alignSelf: 'center',
  },
  babyFooterArrow: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openPill: {
    position: 'absolute',
    right: 16,
    top: 16,
    zIndex: 5,
    minHeight: 30,
    borderRadius: 15,
    paddingHorizontal: 11,
    backgroundColor: 'rgba(255,255,255,0.42)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  openText: {
    ...type.tiny,
    color: '#FFFFFF',
  },
  visualWrap: {
    position: 'absolute',
    inset: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foetusImage: {
    width: '100%',
    height: '100%',
    zIndex: 3,
  },
  fetusSvg: {
    zIndex: 2,
  },
  visualGlowOne: {
    position: 'absolute',
    width: 230,
    height: 230,
    borderRadius: 115,
    top: 48,
  },
  visualGlowTwo: {
    position: 'absolute',
    width: 310,
    height: 310,
    borderRadius: 155,
    bottom: -70,
    right: -80,
  },
  babyShape: {
    width: 190,
    height: 230,
    alignItems: 'center',
    justifyContent: 'center',
  },
  babyHead: {
    width: 102,
    height: 108,
    borderRadius: 54,
    marginBottom: -10,
    opacity: 0.92,
  },
  babyBody: {
    width: 126,
    height: 145,
    borderRadius: 65,
    opacity: 0.78,
  },
  babyBelly: {
    position: 'absolute',
    width: 86,
    height: 96,
    borderRadius: 45,
    bottom: 24,
    right: 32,
  },
  babyArm: {
    position: 'absolute',
    width: 54,
    height: 20,
    borderRadius: 99,
    right: 19,
    top: 124,
    transform: [{ rotate: '26deg' }],
  },
  glassPill: {
    position: 'absolute',
    bottom: 22,
    minWidth: 138,
    minHeight: 64,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: 'rgba(255,255,255,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageLabel: {
    ...type.tiny,
    opacity: 0.78,
  },
  glassLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
    marginTop: 2,
  },
  glassWeek: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '900',
  },
  glassSmall: {
    ...type.tiny,
  },
  progressMini: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 16,
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  eyebrow: {
    ...type.tiny,
    letterSpacing: 1.25,
  },
  stageTitle: {
    ...type.bodyStrong,
    fontSize: 20,
    lineHeight: 25,
    marginTop: 3,
  },
  stageCopy: {
    ...type.small,
    lineHeight: 20,
    marginTop: 4,
  },
  percentBubble: {
    width: 62,
    height: 62,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  percentValue: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '900',
  },
  progressTrack: {
    height: 8,
    borderRadius: 99,
    overflow: 'hidden',
    marginBottom: 14,
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
  },
  copilotCard: {
    borderWidth: 1,
    borderRadius: 26,
    padding: 16,
    marginBottom: 14,
  },
  copilotTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 13,
  },
  copilotTitleWrap: {
    flex: 1,
  },
  copilotTitle: {
    ...type.bodyStrong,
    fontSize: 19,
    lineHeight: 23,
    marginTop: 3,
  },
  copilotCopy: {
    ...type.small,
    marginTop: 4,
  },
  copilotAsk: {
    minHeight: 38,
    borderRadius: 16,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  copilotAskText: {
    ...type.small,
    fontWeight: '800',
  },
  copilotList: {
    gap: 9,
  },
  copilotItem: {
    minHeight: 58,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  copilotItemIcon: {
    width: 38,
    height: 38,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copilotItemText: {
    flex: 1,
  },
  copilotItemTitle: {
    ...type.small,
    fontWeight: '800',
  },
  copilotItemDetail: {
    ...type.tiny,
    marginTop: 2,
  },
  aiCard: {
    minHeight: 68,
    borderRadius: 24,
    padding: 14,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  aiLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  aiIcon: {
    width: 42,
    height: 42,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiTitle: {
    ...type.bodyStrong,
    fontSize: 17,
  },
  aiDetail: {
    ...type.tiny,
    opacity: 0.84,
    marginTop: 1,
  },
  metricGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  metricCard: {
    flex: 1,
    minHeight: 122,
    borderRadius: 24,
    borderWidth: 1,
    padding: 12,
  },
  metricIcon: {
    width: 38,
    height: 38,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
  },
  metricValue: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '900',
  },
  metricLabel: {
    ...type.small,
    marginTop: 1,
  },
  metricDetail: {
    ...type.tiny,
    marginTop: 3,
  },
  paceCard: {
    minHeight: 112,
    borderRadius: 27,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  paceIcon: {
    width: 54,
    height: 54,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paceCopy: {
    flex: 1,
    paddingHorizontal: 13,
  },
  paceEyebrow: {
    ...type.tiny,
    fontSize: 9,
    letterSpacing: 0.9,
  },
  paceTitle: {
    ...type.bodyStrong,
    fontSize: 18,
    marginTop: 2,
  },
  paceDetail: {
    ...type.small,
    marginTop: 3,
  },
  paceArrow: {
    width: 39,
    height: 39,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportSignalCard: {
    minHeight: 112,
    borderRadius: 27,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  supportSignalIcon: {
    width: 54,
    height: 54,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportSignalCopy: {
    flex: 1,
    paddingHorizontal: 13,
  },
  supportSignalEyebrow: {
    ...type.tiny,
    fontSize: 9,
    letterSpacing: 0.9,
  },
  supportSignalTitle: {
    ...type.bodyStrong,
    fontSize: 18,
    marginTop: 2,
  },
  supportSignalDetail: {
    ...type.small,
    marginTop: 3,
  },
  supportSignalArrow: {
    width: 39,
    height: 39,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadShareCard: {
    minHeight: 118,
    borderRadius: 27,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  loadShareIcon: {
    width: 54,
    height: 54,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadShareCopy: {
    flex: 1,
    paddingHorizontal: 13,
  },
  loadShareEyebrow: {
    ...type.tiny,
    fontSize: 9,
    letterSpacing: 0.9,
  },
  loadShareTitle: {
    ...type.bodyStrong,
    fontSize: 18,
    marginTop: 2,
  },
  loadShareDetail: {
    ...type.small,
    marginTop: 3,
  },
  loadShareArrow: {
    width: 39,
    height: 39,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 28,
    padding: 16,
    marginBottom: 14,
  },
  sectionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 11,
  },
  sectionTitle: {
    ...type.title,
    fontSize: 25,
    lineHeight: 30,
    marginTop: 2,
  },
  actionCard: {
    minHeight: 66,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionIcon: {
    width: 42,
    height: 42,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionCopy: {
    flex: 1,
  },
  actionTitle: {
    ...type.bodyStrong,
  },
  actionDetail: {
    ...type.small,
    marginTop: 1,
  },
  weeklyCard: {
    borderWidth: 1,
    borderRadius: 28,
    padding: 16,
    marginBottom: 14,
  },
  reportButton: {
    minHeight: 38,
    borderRadius: 16,
    paddingHorizontal: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportText: {
    ...type.small,
    fontWeight: '900',
  },
  snapshotRow: {
    flexDirection: 'row',
    gap: 8,
  },
  snapshotItem: {
    flex: 1,
    minHeight: 82,
    borderRadius: 18,
    borderWidth: 1,
    padding: 10,
    justifyContent: 'center',
  },
  snapshotValue: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '900',
  },
  snapshotLabel: {
    ...type.tiny,
    marginTop: 4,
  },
  bottomActions: {
    flexDirection: 'row',
    gap: 10,
  },
  bottomButton: {
    flex: 1,
    minHeight: 56,
    borderRadius: 21,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  bottomButtonText: {
    ...type.bodyStrong,
  },
});
