import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';

import { Header } from '@/components/layout/Header';
import { Screen } from '@/components/layout/Screen';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { type } from '@/constants/typography';
import { useAppTheme } from '@/context/AppThemeContext';

type NewbornProfile = {
  babyName: string;
};

type FeedingLog = {
  id: string;
  type: string;
  amount?: string;
  side?: string;
  durationMinutes?: number;
  note?: string;
  createdAt: number;
};

type DiaperLog = {
  id: string;
  type: string;
  note?: string;
  createdAt: number;
};

type SleepLog = {
  id: string;
  startedAt: number;
  endedAt: number | null;
};

type Mood = 'Calm' | 'Sleepy' | 'Fussy' | 'Unsettled';

type SavedHandoff = {
  caregiver: string;
  nextFeed: string;
  mood: Mood;
  tasks: string[];
  note: string;
  watchFor: string;
  savedAt: number;
};

const PROFILE_KEY = 'preggy:newborn-profile';
const FEEDING_KEY = 'preggy:newborn-feedings';
const DIAPER_KEY = 'preggy:newborn-diapers';
const SLEEP_KEY = 'preggy:newborn-sleep';
const HANDOFF_KEY = 'preggy:care-shift-handoff';

const MOODS: Mood[] = ['Calm', 'Sleepy', 'Fussy', 'Unsettled'];

const CARE_TASKS = [
  'Next feeding',
  'Diaper check',
  'Medication',
  'Burping',
  'Soothing',
  'Tummy time',
];

function parseArray<Value>(value: string | null): Value[] {
  if (!value) return [];

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDuration(milliseconds: number) {
  const minutes = Math.max(0, Math.round(milliseconds / 60000));

  if (minutes < 60) return minutes + ' minutes';

  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;

  return remaining
    ? hours + 'h ' + remaining + 'm'
    : hours + ' hours';
}

function suggestedFeedTime(timestamp?: number) {
  const next = new Date((timestamp ?? Date.now()) + 3 * 60 * 60 * 1000);

  return next.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function CareShiftHandoffScreen() {
  const { palette } = useAppTheme();

  const [profile, setProfile] = useState<NewbornProfile | null>(null);
  const [feedings, setFeedings] = useState<FeedingLog[]>([]);
  const [diapers, setDiapers] = useState<DiaperLog[]>([]);
  const [sleepLogs, setSleepLogs] = useState<SleepLog[]>([]);

  const [caregiver, setCaregiver] = useState('');
  const [nextFeed, setNextFeed] = useState('');
  const [mood, setMood] = useState<Mood>('Calm');
  const [tasks, setTasks] = useState<string[]>([
    'Next feeding',
    'Diaper check',
  ]);
  const [note, setNote] = useState('');
  const [watchFor, setWatchFor] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const values = await AsyncStorage.multiGet([
        PROFILE_KEY,
        FEEDING_KEY,
        DIAPER_KEY,
        SLEEP_KEY,
        HANDOFF_KEY,
      ]);

      const profileValue = values[0]?.[1];
      const feedingValues = parseArray<FeedingLog>(values[1]?.[1] ?? null);
      const diaperValues = parseArray<DiaperLog>(values[2]?.[1] ?? null);
      const sleepValues = parseArray<SleepLog>(values[3]?.[1] ?? null);
      const savedValue = values[4]?.[1];

      setProfile(
        profileValue
          ? (JSON.parse(profileValue) as NewbornProfile)
          : null
      );
      setFeedings(feedingValues);
      setDiapers(diaperValues);
      setSleepLogs(sleepValues);

      const latestFeeding = [...feedingValues].sort(
        (a, b) => b.createdAt - a.createdAt
      )[0];

      if (savedValue) {
        const handoff = JSON.parse(savedValue) as SavedHandoff;
        setCaregiver(handoff.caregiver ?? '');
        setNextFeed(
          handoff.nextFeed ||
            suggestedFeedTime(latestFeeding?.createdAt)
        );
        setMood(handoff.mood ?? 'Calm');
        setTasks(
          handoff.tasks?.length
            ? handoff.tasks
            : ['Next feeding', 'Diaper check']
        );
        setNote(handoff.note ?? '');
        setWatchFor(handoff.watchFor ?? '');
        setSaved(true);
      } else {
        setNextFeed(suggestedFeedTime(latestFeeding?.createdAt));
      }
    } catch (error) {
      console.log('Care handoff load error:', error);
    } finally {
      setLoaded(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const lastFeeding = useMemo(
    () =>
      [...feedings].sort(
        (a, b) => b.createdAt - a.createdAt
      )[0],
    [feedings]
  );

  const lastDiaper = useMemo(
    () =>
      [...diapers].sort(
        (a, b) => b.createdAt - a.createdAt
      )[0],
    [diapers]
  );

  const lastSleep = useMemo(
    () =>
      [...sleepLogs].sort(
        (a, b) => b.startedAt - a.startedAt
      )[0],
    [sleepLogs]
  );

  const feedingDetail = lastFeeding
    ? [
        lastFeeding.type,
        lastFeeding.amount,
        lastFeeding.side,
        lastFeeding.durationMinutes
          ? lastFeeding.durationMinutes + ' min'
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : 'No feeding has been logged';

  const diaperDetail = lastDiaper
    ? lastDiaper.type + ' diaper'
    : 'No diaper has been logged';

  const sleepDetail = lastSleep
    ? lastSleep.endedAt
      ? formatDuration(lastSleep.endedAt - lastSleep.startedAt)
      : 'Currently sleeping'
    : 'No sleep has been logged';

  function toggleTask(task: string) {
    setSaved(false);
    setTasks((current) =>
      current.includes(task)
        ? current.filter((item) => item !== task)
        : [...current, task]
    );
  }

  const handoffMessage = useMemo(() => {
    const babyName = profile?.babyName || 'Baby';

    const lines = [
      babyName + ' — Care Shift Handoff',
      '',
      lastFeeding
        ? 'Last feeding: ' +
          feedingDetail +
          ' at ' +
          formatTime(lastFeeding.createdAt)
        : 'Last feeding: Not logged',
      lastDiaper
        ? 'Last diaper: ' +
          diaperDetail +
          ' at ' +
          formatTime(lastDiaper.createdAt)
        : 'Last diaper: Not logged',
      lastSleep
        ? 'Sleep: ' +
          sleepDetail +
          ' from ' +
          formatTime(lastSleep.startedAt)
        : 'Sleep: Not logged',
      '',
      'Baby seems: ' + mood,
      'Suggested next feed: ' + (nextFeed.trim() || 'Not specified'),
    ];

    if (tasks.length > 0) {
      lines.push(
        '',
        'Next caregiver:',
        ...tasks.map((task) => '• ' + task)
      );
    }

    if (watchFor.trim()) {
      lines.push('', 'Please watch for: ' + watchFor.trim());
    }

    if (note.trim()) {
      lines.push('', 'Handoff note: ' + note.trim());
    }

    if (caregiver.trim()) {
      lines.push('', 'Handed over to: ' + caregiver.trim());
    }

    return lines.join('\n');
  }, [
    caregiver,
    diaperDetail,
    feedingDetail,
    lastDiaper,
    lastFeeding,
    lastSleep,
    mood,
    nextFeed,
    note,
    profile,
    sleepDetail,
    tasks,
    watchFor,
  ]);

  async function saveHandoff(showConfirmation = true) {
    const handoff: SavedHandoff = {
      caregiver: caregiver.trim(),
      nextFeed: nextFeed.trim(),
      mood,
      tasks,
      note: note.trim(),
      watchFor: watchFor.trim(),
      savedAt: Date.now(),
    };

    try {
      await AsyncStorage.setItem(
        HANDOFF_KEY,
        JSON.stringify(handoff)
      );

      setSaved(true);

      if (showConfirmation) {
        Alert.alert(
          'Handoff saved',
          'The next caregiver’s instructions are ready.'
        );
      }

      return true;
    } catch {
      Alert.alert('Could not save', 'Please try again.');
      return false;
    }
  }

  async function shareHandoff() {
    if (!caregiver.trim()) {
      Alert.alert(
        'Who is taking over?',
        'Enter the next caregiver’s name first.'
      );
      return;
    }

    const didSave = await saveHandoff(false);
    if (!didSave) return;

    try {
      await Share.share({
        title: 'Care Shift Handoff',
        message: handoffMessage,
      });
    } catch {
      Alert.alert('Could not share', 'Please try again.');
    }
  }

  if (!loaded) {
    return (
      <Screen>
        <Header title="" back />
        <Text style={[styles.loading, { color: palette.text }]}>
          Preparing the latest care handoff...
        </Text>
      </Screen>
    );
  }

  return (
    <Screen bottomSpace={60}>
      <Header title="" back />

      <View style={styles.heading}>
        <Text style={[styles.eyebrow, { color: palette.accent }]}>
          CAREGIVER CHANGEOVER
        </Text>
        <Text style={[styles.title, { color: palette.ink }]}>
          Care Shift Handoff
        </Text>
        <Text style={[styles.subtitle, { color: palette.text }]}>
          Everything the next caregiver needs in one calm summary.
        </Text>
      </View>

      <View
        style={[
          styles.hero,
          { backgroundColor: palette.accent },
        ]}
      >
        <View style={styles.heroIcon}>
          <Ionicons
            name="swap-horizontal"
            size={27}
            color={palette.accent}
          />
        </View>

        <Text style={[styles.heroLabel, { color: palette.onAccent }]}>
          READY TO HAND OVER
        </Text>

        <Text style={[styles.heroTitle, { color: palette.onAccent }]}>
          {profile?.babyName || 'Baby'}’s latest care
        </Text>

        <Text style={[styles.heroCopy, { color: palette.onAccent }]}>
          The feeding, diaper and sleep information below comes directly from your saved newborn logs.
        </Text>
      </View>

      <Text style={[styles.sectionLabel, { color: palette.accent }]}>
        AUTOMATIC SUMMARY
      </Text>

      <View style={styles.summaryList}>
        <SummaryCard
          icon="restaurant-outline"
          title="Last feeding"
          value={
            lastFeeding
              ? formatTime(lastFeeding.createdAt)
              : 'Not logged'
          }
          detail={feedingDetail}
        />

        <SummaryCard
          icon="water-outline"
          title="Last diaper"
          value={
            lastDiaper
              ? formatTime(lastDiaper.createdAt)
              : 'Not logged'
          }
          detail={diaperDetail}
        />

        <SummaryCard
          icon="moon-outline"
          title="Latest sleep"
          value={
            lastSleep
              ? formatTime(lastSleep.startedAt)
              : 'Not logged'
          }
          detail={sleepDetail}
        />
      </View>

      <View style={styles.sectionHeading}>
        <Text style={[styles.sectionTitle, { color: palette.ink }]}>
          Prepare the next shift
        </Text>
        <Text style={[styles.sectionCopy, { color: palette.text }]}>
          Add the details that are not captured by the trackers.
        </Text>
      </View>

      <View
        style={[
          styles.formCard,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <Text style={[styles.inputLabel, { color: palette.ink }]}>
          Next caregiver
        </Text>
        <TextInput
          value={caregiver}
          onChangeText={(value) => {
            setCaregiver(value);
            setSaved(false);
          }}
          placeholder="Partner, family member or caregiver"
          placeholderTextColor={palette.muted}
          style={[
            styles.input,
            {
              color: palette.ink,
              backgroundColor: palette.softSurface,
              borderColor: palette.line,
            },
          ]}
        />

        <Text style={[styles.inputLabel, { color: palette.ink }]}>
          Suggested next feeding
        </Text>
        <TextInput
          value={nextFeed}
          onChangeText={(value) => {
            setNextFeed(value);
            setSaved(false);
          }}
          placeholder="For example, 11:30 PM"
          placeholderTextColor={palette.muted}
          style={[
            styles.input,
            {
              color: palette.ink,
              backgroundColor: palette.softSurface,
              borderColor: palette.line,
            },
          ]}
        />

        <Text style={[styles.inputLabel, { color: palette.ink }]}>
          Baby currently seems
        </Text>

        <View style={styles.moodRow}>
          {MOODS.map((item) => {
            const selected = mood === item;

            return (
              <AnimatedPressable
                key={item}
                onPress={() => {
                  setMood(item);
                  setSaved(false);
                }}
                style={[
                  styles.moodButton,
                  {
                    backgroundColor: selected
                      ? palette.accent
                      : palette.softSurface,
                    borderColor: selected
                      ? palette.accent
                      : palette.line,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.moodText,
                    {
                      color: selected
                        ? palette.onAccent
                        : palette.text,
                    },
                  ]}
                >
                  {item}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </View>

      <Text style={[styles.sectionLabel, { color: palette.accent }]}>
        NEXT CARE TASKS
      </Text>

      <View style={styles.taskWrap}>
        {CARE_TASKS.map((task) => {
          const selected = tasks.includes(task);

          return (
            <AnimatedPressable
              key={task}
              onPress={() => toggleTask(task)}
              style={[
                styles.taskChip,
                {
                  backgroundColor: selected
                    ? palette.accentSoft
                    : palette.surface,
                  borderColor: selected
                    ? palette.accent
                    : palette.line,
                },
              ]}
            >
              <Ionicons
                name={
                  selected
                    ? 'checkmark-circle'
                    : 'ellipse-outline'
                }
                size={18}
                color={
                  selected ? palette.accent : palette.muted
                }
              />
              <Text
                style={[
                  styles.taskText,
                  {
                    color: selected
                      ? palette.accent
                      : palette.ink,
                  },
                ]}
              >
                {task}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>

      <View
        style={[
          styles.formCard,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <Text style={[styles.inputLabel, { color: palette.ink }]}>
          Please watch for
        </Text>
        <TextInput
          value={watchFor}
          onChangeText={(value) => {
            setWatchFor(value);
            setSaved(false);
          }}
          placeholder="Congestion, unusual crying, rash..."
          placeholderTextColor={palette.muted}
          multiline
          style={[
            styles.largeInput,
            {
              color: palette.ink,
              backgroundColor: palette.softSurface,
              borderColor: palette.line,
            },
          ]}
        />

        <Text style={[styles.inputLabel, { color: palette.ink }]}>
          Personal handoff note
        </Text>
        <TextInput
          value={note}
          onChangeText={(value) => {
            setNote(value);
            setSaved(false);
          }}
          placeholder="Anything else the caregiver should know..."
          placeholderTextColor={palette.muted}
          multiline
          style={[
            styles.largeInput,
            {
              color: palette.ink,
              backgroundColor: palette.softSurface,
              borderColor: palette.line,
            },
          ]}
        />
      </View>

      <View
        style={[
          styles.previewCard,
          {
            backgroundColor: palette.softSurface,
            borderColor: palette.line,
          },
        ]}
      >
        <View style={styles.previewHeading}>
          <Ionicons
            name="document-text-outline"
            size={20}
            color={palette.accent}
          />
          <Text style={[styles.previewLabel, { color: palette.accent }]}>
            HANDOFF PREVIEW
          </Text>
        </View>

        <Text style={[styles.previewText, { color: palette.ink }]}>
          {handoffMessage}
        </Text>
      </View>

      <AnimatedPressable
        onPress={shareHandoff}
        style={[
          styles.shareButton,
          { backgroundColor: palette.accent },
        ]}
      >
        <Ionicons
          name="share-outline"
          size={21}
          color={palette.onAccent}
        />
        <Text style={[styles.shareText, { color: palette.onAccent }]}>
          Share the handoff
        </Text>
      </AnimatedPressable>

      <AnimatedPressable
        onPress={() => void saveHandoff()}
        style={[
          styles.saveButton,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <Ionicons
          name={saved ? 'checkmark-circle' : 'bookmark-outline'}
          size={20}
          color={palette.accent}
        />
        <Text style={[styles.saveText, { color: palette.ink }]}>
          {saved ? 'Handoff saved' : 'Save without sharing'}
        </Text>
      </AnimatedPressable>
    </Screen>
  );

  function SummaryCard({
    icon,
    title,
    value,
    detail,
  }: {
    icon: React.ComponentProps<typeof Ionicons>['name'];
    title: string;
    value: string;
    detail: string;
  }) {
    return (
      <View
        style={[
          styles.summaryCard,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <View
          style={[
            styles.summaryIcon,
            { backgroundColor: palette.accentSoft },
          ]}
        >
          <Ionicons name={icon} size={22} color={palette.accent} />
        </View>

        <View style={styles.summaryCopy}>
          <Text style={[styles.summaryTitle, { color: palette.ink }]}>
            {title}
          </Text>
          <Text style={[styles.summaryDetail, { color: palette.text }]}>
            {detail}
          </Text>
        </View>

        <Text style={[styles.summaryTime, { color: palette.accent }]}>
          {value}
        </Text>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  loading: {
    ...type.body,
    marginTop: 35,
    textAlign: 'center',
  },
  heading: {
    marginBottom: 18,
  },
  eyebrow: {
    ...type.section,
    letterSpacing: 1.1,
  },
  title: {
    ...type.hero,
    fontSize: 32,
    lineHeight: 39,
    marginTop: 4,
  },
  subtitle: {
    ...type.body,
    marginTop: 5,
  },
  hero: {
    minHeight: 245,
    borderRadius: 31,
    padding: 22,
    justifyContent: 'flex-end',
    marginBottom: 23,
  },
  heroIcon: {
    position: 'absolute',
    top: 20,
    right: 20,
    width: 52,
    height: 52,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroLabel: {
    ...type.tiny,
    letterSpacing: 1,
    opacity: 0.8,
  },
  heroTitle: {
    ...type.title,
    fontSize: 27,
    lineHeight: 33,
    marginTop: 6,
  },
  heroCopy: {
    ...type.body,
    lineHeight: 22,
    marginTop: 8,
    opacity: 0.85,
  },
  sectionLabel: {
    ...type.section,
    letterSpacing: 1,
    marginBottom: 11,
  },
  summaryList: {
    gap: 10,
    marginBottom: 25,
  },
  summaryCard: {
    minHeight: 86,
    borderRadius: 23,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryIcon: {
    width: 48,
    height: 48,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCopy: {
    flex: 1,
    paddingHorizontal: 12,
  },
  summaryTitle: {
    ...type.bodyStrong,
  },
  summaryDetail: {
    ...type.small,
    marginTop: 3,
  },
  summaryTime: {
    ...type.small,
    fontWeight: '800',
  },
  sectionHeading: {
    marginBottom: 13,
  },
  sectionTitle: {
    ...type.title,
    fontSize: 23,
    lineHeight: 29,
  },
  sectionCopy: {
    ...type.small,
    marginTop: 3,
  },
  formCard: {
    borderRadius: 25,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 22,
  },
  inputLabel: {
    ...type.bodyStrong,
    marginBottom: 8,
    marginTop: 4,
  },
  input: {
    minHeight: 51,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    marginBottom: 15,
    ...type.body,
  },
  moodRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  moodButton: {
    minHeight: 41,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moodText: {
    ...type.small,
    fontWeight: '700',
  },
  taskWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 22,
  },
  taskChip: {
    minHeight: 47,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  taskText: {
    ...type.small,
    fontWeight: '700',
  },
  largeInput: {
    minHeight: 90,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    marginBottom: 15,
    textAlignVertical: 'top',
    ...type.body,
  },
  previewCard: {
    borderRadius: 25,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    marginBottom: 14,
  },
  previewHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 13,
  },
  previewLabel: {
    ...type.tiny,
    letterSpacing: 0.9,
  },
  previewText: {
    ...type.small,
    lineHeight: 21,
  },
  shareButton: {
    minHeight: 60,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  shareText: {
    ...type.bodyStrong,
  },
  saveButton: {
    minHeight: 56,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  saveText: {
    ...type.bodyStrong,
  },
});
