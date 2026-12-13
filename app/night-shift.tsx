import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { type } from '@/constants/typography';

type FeedingType = 'Breastfeeding' | 'Bottle' | 'Formula';
type DiaperType = 'Wet' | 'Dirty' | 'Mixed';

type FeedingLog = {
  id: string;
  type: FeedingType;
  amount?: string;
  note: string;
  createdAt: number;
};

type DiaperLog = {
  id: string;
  type: DiaperType;
  note: string;
  createdAt: number;
};

type SleepLog = {
  id: string;
  startedAt: number;
  endedAt: number | null;
};

type NightAction = {
  kind: 'feeding' | 'diaper' | 'sleep';
  id: string;
  label: string;
};

const FEEDING_KEY = 'preggy:newborn-feedings';
const DIAPER_KEY = 'preggy:newborn-diapers';
const SLEEP_KEY = 'preggy:newborn-sleep';
const LAST_ACTION_KEY = 'preggy:night-shift-last-action';

const colors = {
  background: '#100E12',
  surface: '#1B171D',
  raised: '#251E25',
  border: '#3A2E38',
  primary: '#E58A91',
  primarySoft: '#3A232A',
  text: '#FFF7F2',
  secondary: '#BFAFB7',
  muted: '#897A82',
  green: '#8FC7A3',
  yellow: '#E6BB72',
};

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

function elapsedTime(timestamp: number, now: number) {
  const totalMinutes = Math.max(
    0,
    Math.floor((now - timestamp) / 60000)
  );

  if (totalMinutes < 60) {
    return totalMinutes + 'm ago';
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return minutes
    ? hours + 'h ' + minutes + 'm ago'
    : hours + 'h ago';
}

function durationText(startedAt: number, now: number) {
  const totalMinutes = Math.max(
    0,
    Math.floor((now - startedAt) / 60000)
  );

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) return minutes + 'm';
  return hours + 'h ' + minutes + 'm';
}

function makeId(prefix: string) {
  return (
    prefix +
    '-' +
    Date.now() +
    '-' +
    Math.random().toString(36).slice(2, 7)
  );
}

export default function NightShiftScreen() {
  const [feedings, setFeedings] = useState<FeedingLog[]>([]);
  const [diapers, setDiapers] = useState<DiaperLog[]>([]);
  const [sleepLogs, setSleepLogs] = useState<SleepLog[]>([]);
  const [feedingType, setFeedingType] =
    useState<FeedingType>('Breastfeeding');
  const [amount, setAmount] = useState('');
  const [lastAction, setLastAction] =
    useState<NightAction | null>(null);
  const [now, setNow] = useState(Date.now());
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const values = await AsyncStorage.multiGet([
        FEEDING_KEY,
        DIAPER_KEY,
        SLEEP_KEY,
        LAST_ACTION_KEY,
      ]);

      setFeedings(
        parseArray<FeedingLog>(values[0]?.[1] ?? null)
      );
      setDiapers(
        parseArray<DiaperLog>(values[1]?.[1] ?? null)
      );
      setSleepLogs(
        parseArray<SleepLog>(values[2]?.[1] ?? null)
      );

      const actionValue = values[3]?.[1];

      setLastAction(
        actionValue
          ? (JSON.parse(actionValue) as NightAction)
          : null
      );
    } catch (error) {
      console.log('Night Shift load error:', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 30000);

    return () => clearInterval(timer);
  }, []);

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

  const activeSleep =
    sleepLogs.find((log) => log.endedAt === null) ?? null;

  const suggestedFeed = lastFeeding
    ? formatTime(lastFeeding.createdAt + 3 * 60 * 60 * 1000)
    : 'After first log';

  async function rememberAction(action: NightAction) {
    setLastAction(action);
    await AsyncStorage.setItem(
      LAST_ACTION_KEY,
      JSON.stringify(action)
    );
  }

  async function logFeeding() {
    if (saving) return;

    const cleanAmount = amount.trim();

    if (
      feedingType !== 'Breastfeeding' &&
      cleanAmount &&
      Number(cleanAmount) <= 0
    ) {
      Alert.alert('Check the amount', 'Enter a valid amount.');
      return;
    }

    setSaving(true);

    const log: FeedingLog = {
      id: makeId('night-feed'),
      type: feedingType,
      amount:
        feedingType === 'Breastfeeding' || !cleanAmount
          ? undefined
          : cleanAmount + ' ml',
      note: 'Logged from Night Shift',
      createdAt: Date.now(),
    };

    const next = [log, ...feedings];

    try {
      await AsyncStorage.setItem(
        FEEDING_KEY,
        JSON.stringify(next)
      );
      setFeedings(next);
      setAmount('');
      await rememberAction({
        kind: 'feeding',
        id: log.id,
        label: feedingType + ' logged',
      });
    } catch {
      Alert.alert('Could not save feeding');
    } finally {
      setSaving(false);
    }
  }

  async function logDiaper(type: DiaperType) {
    if (saving) return;

    setSaving(true);

    const log: DiaperLog = {
      id: makeId('night-diaper'),
      type,
      note: 'Logged from Night Shift',
      createdAt: Date.now(),
    };

    const next = [log, ...diapers];

    try {
      await AsyncStorage.setItem(
        DIAPER_KEY,
        JSON.stringify(next)
      );
      setDiapers(next);
      await rememberAction({
        kind: 'diaper',
        id: log.id,
        label: type + ' diaper logged',
      });
    } catch {
      Alert.alert('Could not save diaper');
    } finally {
      setSaving(false);
    }
  }

  async function toggleSleep() {
    if (saving) return;

    setSaving(true);

    try {
      if (activeSleep) {
        const next = sleepLogs.map((log) =>
          log.id === activeSleep.id
            ? { ...log, endedAt: Date.now() }
            : log
        );

        await AsyncStorage.setItem(
          SLEEP_KEY,
          JSON.stringify(next)
        );
        setSleepLogs(next);

        await rememberAction({
          kind: 'sleep',
          id: activeSleep.id,
          label: 'Sleep session stopped',
        });
      } else {
        const log: SleepLog = {
          id: makeId('night-sleep'),
          startedAt: Date.now(),
          endedAt: null,
        };

        const next = [log, ...sleepLogs];

        await AsyncStorage.setItem(
          SLEEP_KEY,
          JSON.stringify(next)
        );
        setSleepLogs(next);

        await rememberAction({
          kind: 'sleep',
          id: log.id,
          label: 'Sleep session started',
        });
      }
    } catch {
      Alert.alert('Could not update sleep');
    } finally {
      setSaving(false);
    }
  }

  function confirmUndo() {
    if (!lastAction) return;

    Alert.alert(
      'Undo last Night Shift action?',
      lastAction.label,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Undo',
          style: 'destructive',
          onPress: () => void undoLastAction(),
        },
      ]
    );
  }

  async function undoLastAction() {
    if (!lastAction) return;

    try {
      if (lastAction.kind === 'feeding') {
        const next = feedings.filter(
          (log) => log.id !== lastAction.id
        );
        await AsyncStorage.setItem(
          FEEDING_KEY,
          JSON.stringify(next)
        );
        setFeedings(next);
      }

      if (lastAction.kind === 'diaper') {
        const next = diapers.filter(
          (log) => log.id !== lastAction.id
        );
        await AsyncStorage.setItem(
          DIAPER_KEY,
          JSON.stringify(next)
        );
        setDiapers(next);
      }

      if (lastAction.kind === 'sleep') {
        const next = sleepLogs.filter(
          (log) => log.id !== lastAction.id
        );
        await AsyncStorage.setItem(
          SLEEP_KEY,
          JSON.stringify(next)
        );
        setSleepLogs(next);
      }

      await AsyncStorage.removeItem(LAST_ACTION_KEY);
      setLastAction(null);
    } catch {
      Alert.alert('Could not undo the action');
    }
  }

  return (
    <SafeAreaView style={styles.page}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <AnimatedPressable
          onPress={() => router.back()}
          style={styles.headerButton}
        >
          <Ionicons
            name="arrow-back"
            size={21}
            color={colors.text}
          />
        </AnimatedPressable>

        <View style={styles.headerCopy}>
          <Text style={styles.headerLabel}>LOW-LIGHT CARE</Text>
          <Text style={styles.headerTitle}>Night Shift</Text>
        </View>

        <View style={styles.liveBadge}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>ACTIVE</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.clockCard}>
          <Text style={styles.clock}>
            {new Date(now).toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
            })}
          </Text>

          <Text style={styles.clockCopy}>
            Everything logged here updates the Newborn Dashboard.
          </Text>

          <View style={styles.clockStats}>
            <View style={styles.clockStat}>
              <Text style={styles.clockStatLabel}>LAST FEED</Text>
              <Text style={styles.clockStatValue}>
                {lastFeeding
                  ? elapsedTime(lastFeeding.createdAt, now)
                  : 'Not logged'}
              </Text>
            </View>

            <View style={styles.clockDivider} />

            <View style={styles.clockStat}>
              <Text style={styles.clockStatLabel}>NEXT ESTIMATE</Text>
              <Text style={styles.clockStatValue}>
                {suggestedFeed}
              </Text>
            </View>
          </View>
        </View>

        {activeSleep ? (
          <View style={styles.sleepLiveCard}>
            <View>
              <Text style={styles.sleepLiveLabel}>
                BABY IS SLEEPING
              </Text>
              <Text style={styles.sleepLiveValue}>
                {durationText(activeSleep.startedAt, now)}
              </Text>
            </View>

            <View style={styles.sleepPulse}>
              <Ionicons
                name="moon"
                size={23}
                color={colors.green}
              />
            </View>
          </View>
        ) : null}

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionLabel}>QUICK FEEDING</Text>
          <Text style={styles.sectionTitle}>
            Log with one hand
          </Text>
        </View>

        <View style={styles.typeRow}>
          {(
            [
              'Breastfeeding',
              'Bottle',
              'Formula',
            ] as FeedingType[]
          ).map((type) => {
            const selected = feedingType === type;

            return (
              <AnimatedPressable
                key={type}
                onPress={() => setFeedingType(type)}
                style={[
                  styles.typeButton,
                  selected && styles.selectedType,
                ]}
              >
                <Text
                  style={[
                    styles.typeText,
                    selected && styles.selectedTypeText,
                  ]}
                >
                  {type}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>

        {feedingType !== 'Breastfeeding' ? (
          <View style={styles.amountShell}>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="Amount in ml — optional"
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              style={styles.amountInput}
            />
            <Text style={styles.amountUnit}>ml</Text>
          </View>
        ) : null}

        <AnimatedPressable
          disabled={saving}
          onPress={() => void logFeeding()}
          style={styles.primaryAction}
        >
          <View style={styles.actionIcon}>
            <Ionicons
              name="restaurant-outline"
              size={25}
              color={colors.background}
            />
          </View>

          <View style={styles.actionCopy}>
            <Text style={styles.primaryActionTitle}>
              Log {feedingType}
            </Text>
            <Text style={styles.primaryActionDetail}>
              Saves the current time automatically
            </Text>
          </View>

          <Ionicons
            name="add-circle"
            size={27}
            color={colors.background}
          />
        </AnimatedPressable>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionLabel}>QUICK DIAPER</Text>
          <Text style={styles.sectionTitle}>Tap the change type</Text>
        </View>

        <View style={styles.diaperRow}>
          <QuickButton
            icon="water-outline"
            title="Wet"
            detail={
              lastDiaper?.type === 'Wet'
                ? elapsedTime(lastDiaper.createdAt, now)
                : 'Tap to log'
            }
            onPress={() => void logDiaper('Wet')}
          />

          <QuickButton
            icon="leaf-outline"
            title="Dirty"
            detail={
              lastDiaper?.type === 'Dirty'
                ? elapsedTime(lastDiaper.createdAt, now)
                : 'Tap to log'
            }
            onPress={() => void logDiaper('Dirty')}
          />

          <QuickButton
            icon="sparkles-outline"
            title="Mixed"
            detail={
              lastDiaper?.type === 'Mixed'
                ? elapsedTime(lastDiaper.createdAt, now)
                : 'Tap to log'
            }
            onPress={() => void logDiaper('Mixed')}
          />
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionLabel}>BABY SLEEP</Text>
          <Text style={styles.sectionTitle}>
            {activeSleep ? 'Sleep timer is running' : 'Ready for sleep'}
          </Text>
        </View>

        <AnimatedPressable
          disabled={saving}
          onPress={() => void toggleSleep()}
          style={[
            styles.sleepButton,
            activeSleep && styles.stopSleepButton,
          ]}
        >
          <Ionicons
            name={activeSleep ? 'stop-circle' : 'moon'}
            size={26}
            color={
              activeSleep ? colors.text : colors.background
            }
          />

          <Text
            style={[
              styles.sleepButtonText,
              activeSleep && styles.stopSleepText,
            ]}
          >
            {activeSleep ? 'Stop sleep timer' : 'Start sleep timer'}
          </Text>
        </AnimatedPressable>

        {lastAction ? (
          <AnimatedPressable
            onPress={confirmUndo}
            style={styles.undoCard}
          >
            <View style={styles.undoIcon}>
              <Ionicons
                name="arrow-undo"
                size={20}
                color={colors.yellow}
              />
            </View>

            <View style={styles.undoCopy}>
              <Text style={styles.undoLabel}>LAST ACTION</Text>
              <Text style={styles.undoTitle}>
                {lastAction.label}
              </Text>
            </View>

            <Text style={styles.undoText}>Undo</Text>
          </AnimatedPressable>
        ) : null}

        <Text style={styles.disclaimer}>
          Feeding times shown here are estimates based on the last log.
          Follow the feeding guidance provided by your baby’s healthcare
          professional.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );

  function QuickButton({
    icon,
    title,
    detail,
    onPress,
  }: {
    icon: React.ComponentProps<typeof Ionicons>['name'];
    title: string;
    detail: string;
    onPress: () => void;
  }) {
    return (
      <AnimatedPressable
        disabled={saving}
        onPress={onPress}
        style={styles.quickButton}
      >
        <View style={styles.quickIcon}>
          <Ionicons
            name={icon}
            size={24}
            color={colors.primary}
          />
        </View>
        <Text style={styles.quickTitle}>{title}</Text>
        <Text style={styles.quickDetail}>{detail}</Text>
      </AnimatedPressable>
    );
  }
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    minHeight: 76,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  headerButton: {
    width: 44,
    height: 44,
    borderRadius: 17,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: {
    flex: 1,
    paddingHorizontal: 12,
  },
  headerLabel: {
    ...type.tiny,
    color: colors.primary,
    letterSpacing: 1,
  },
  headerTitle: {
    ...type.title,
    color: colors.text,
    fontSize: 23,
    lineHeight: 28,
  },
  liveBadge: {
    minHeight: 34,
    borderRadius: 14,
    paddingHorizontal: 10,
    backgroundColor: colors.primarySoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.green,
  },
  liveText: {
    ...type.tiny,
    color: colors.green,
    fontSize: 8,
  },
  content: {
    padding: 17,
    paddingBottom: 60,
  },
  clockCard: {
    minHeight: 255,
    borderRadius: 30,
    padding: 21,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    justifyContent: 'flex-end',
  },
  clock: {
    ...type.hero,
    color: colors.text,
    fontSize: 52,
    lineHeight: 61,
    letterSpacing: -1.5,
  },
  clockCopy: {
    ...type.small,
    color: colors.secondary,
    marginTop: 4,
  },
  clockStats: {
    minHeight: 75,
    marginTop: 22,
    paddingTop: 17,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
  },
  clockStat: {
    flex: 1,
  },
  clockStatLabel: {
    ...type.tiny,
    color: colors.muted,
    fontSize: 8,
    letterSpacing: 0.8,
  },
  clockStatValue: {
    ...type.bodyStrong,
    color: colors.text,
    marginTop: 4,
  },
  clockDivider: {
    width: 1,
    height: 38,
    marginHorizontal: 15,
    backgroundColor: colors.border,
  },
  sleepLiveCard: {
    minHeight: 88,
    borderRadius: 23,
    marginTop: 11,
    paddingHorizontal: 17,
    backgroundColor: '#16221C',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#294536',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sleepLiveLabel: {
    ...type.tiny,
    color: colors.green,
    letterSpacing: 0.9,
  },
  sleepLiveValue: {
    ...type.title,
    color: colors.text,
    fontSize: 24,
    marginTop: 2,
  },
  sleepPulse: {
    width: 47,
    height: 47,
    borderRadius: 17,
    backgroundColor: '#20372A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeading: {
    minHeight: 84,
    justifyContent: 'flex-end',
    paddingBottom: 12,
  },
  sectionLabel: {
    ...type.tiny,
    color: colors.primary,
    letterSpacing: 1,
  },
  sectionTitle: {
    ...type.title,
    color: colors.text,
    fontSize: 22,
    lineHeight: 28,
    marginTop: 3,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 7,
    marginBottom: 10,
  },
  typeButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  selectedType: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  typeText: {
    ...type.tiny,
    color: colors.secondary,
    fontSize: 9,
    textAlign: 'center',
  },
  selectedTypeText: {
    color: colors.primary,
  },
  amountShell: {
    minHeight: 51,
    borderRadius: 16,
    marginBottom: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
  },
  amountInput: {
    ...type.body,
    color: colors.text,
    flex: 1,
  },
  amountUnit: {
    ...type.small,
    color: colors.muted,
  },
  primaryAction: {
    minHeight: 82,
    borderRadius: 23,
    paddingHorizontal: 15,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionIcon: {
    width: 49,
    height: 49,
    borderRadius: 17,
    backgroundColor: 'rgba(16,14,18,0.13)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionCopy: {
    flex: 1,
    paddingHorizontal: 12,
  },
  primaryActionTitle: {
    ...type.bodyStrong,
    color: colors.background,
    fontSize: 18,
  },
  primaryActionDetail: {
    ...type.small,
    color: '#50373D',
    marginTop: 2,
  },
  diaperRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickButton: {
    flex: 1,
    minHeight: 128,
    borderRadius: 22,
    padding: 12,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  quickIcon: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTitle: {
    ...type.bodyStrong,
    color: colors.text,
    marginTop: 13,
  },
  quickDetail: {
    ...type.tiny,
    color: colors.muted,
    fontSize: 8,
    marginTop: 3,
  },
  sleepButton: {
    minHeight: 64,
    borderRadius: 21,
    backgroundColor: colors.green,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  stopSleepButton: {
    backgroundColor: colors.raised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.green,
  },
  sleepButtonText: {
    ...type.bodyStrong,
    color: colors.background,
  },
  stopSleepText: {
    color: colors.text,
  },
  undoCard: {
    minHeight: 76,
    borderRadius: 21,
    marginTop: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
  },
  undoIcon: {
    width: 43,
    height: 43,
    borderRadius: 15,
    backgroundColor: '#342A1D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  undoCopy: {
    flex: 1,
    paddingHorizontal: 11,
  },
  undoLabel: {
    ...type.tiny,
    color: colors.muted,
    fontSize: 8,
  },
  undoTitle: {
    ...type.small,
    color: colors.text,
    marginTop: 2,
  },
  undoText: {
    ...type.small,
    color: colors.yellow,
    fontWeight: '800',
  },
  disclaimer: {
    ...type.tiny,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: 20,
    paddingHorizontal: 15,
  },
});
