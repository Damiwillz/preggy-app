import React, { useEffect, useMemo, useState } from 'react';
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
import { router } from 'expo-router';

import { Screen } from '@/components/layout/Screen';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { type } from '@/constants/typography';
import { useAppTheme } from '@/context/AppThemeContext';

type Owner = 'me' | 'partner' | 'family' | 'help';

type LoadTask = {
  id: string;
  title: string;
  effort: 1 | 2 | 3;
  owner: Owner;
  paused: boolean;
  icon: React.ComponentProps<typeof Ionicons>['name'];
};

const STORAGE_KEY = 'preggy:load-share';

const OWNERS: Array<{
  id: Owner;
  label: string;
  shortLabel: string;
}> = [
  { id: 'me', label: 'Me', shortLabel: 'Me' },
  { id: 'partner', label: 'Partner', shortLabel: 'Partner' },
  { id: 'family', label: 'Family', shortLabel: 'Family' },
  { id: 'help', label: 'Outside help', shortLabel: 'Help' },
];

const DEFAULT_TASKS: LoadTask[] = [
  {
    id: 'groceries',
    title: 'Groceries and essentials',
    effort: 2,
    owner: 'me',
    paused: false,
    icon: 'cart-outline',
  },
  {
    id: 'meals',
    title: 'Meal planning and cooking',
    effort: 3,
    owner: 'me',
    paused: false,
    icon: 'restaurant-outline',
  },
  {
    id: 'laundry',
    title: 'Laundry',
    effort: 2,
    owner: 'me',
    paused: false,
    icon: 'shirt-outline',
  },
  {
    id: 'appointments',
    title: 'Appointments and reminders',
    effort: 2,
    owner: 'me',
    paused: false,
    icon: 'calendar-outline',
  },
  {
    id: 'transport',
    title: 'Appointment transport',
    effort: 2,
    owner: 'partner',
    paused: false,
    icon: 'car-outline',
  },
  {
    id: 'cleaning',
    title: 'House cleaning',
    effort: 3,
    owner: 'partner',
    paused: false,
    icon: 'home-outline',
  },
  {
    id: 'calls',
    title: 'Family updates and calls',
    effort: 1,
    owner: 'family',
    paused: false,
    icon: 'call-outline',
  },
  {
    id: 'baby-shopping',
    title: 'Baby shopping and research',
    effort: 2,
    owner: 'me',
    paused: false,
    icon: 'bag-handle-outline',
  },
];

function ownerLabel(owner: Owner) {
  return OWNERS.find((item) => item.id === owner)?.label ?? owner;
}

export default function LoadShareScreen() {
  const { palette } = useAppTheme();

  const [tasks, setTasks] = useState<LoadTask[]>(DEFAULT_TASKS);
  const [newTask, setNewTask] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    async function loadTasks() {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (!raw) return;

        const stored = JSON.parse(raw) as LoadTask[];
        if (Array.isArray(stored) && stored.length > 0) {
          setTasks(stored);
          setSaved(true);
        }
      } catch {
        setSaved(false);
      }
    }

    void loadTasks();
  }, []);

  const activeTasks = useMemo(
    () => tasks.filter((task) => !task.paused),
    [tasks]
  );

  const totalEffort = useMemo(
    () => activeTasks.reduce((total, task) => total + task.effort, 0),
    [activeTasks]
  );

  const ownerTotals = useMemo(() => {
    const totals: Record<Owner, number> = {
      me: 0,
      partner: 0,
      family: 0,
      help: 0,
    };

    activeTasks.forEach((task) => {
      totals[task.owner] += task.effort;
    });

    return totals;
  }, [activeTasks]);

  const myPercentage =
    totalEffort === 0
      ? 0
      : Math.round((ownerTotals.me / totalEffort) * 100);

  const balanceScore = Math.max(0, 100 - myPercentage);

  const balanceMessage =
    myPercentage > 65
      ? 'You are carrying too much of the load.'
      : myPercentage > 45
        ? 'The load could be shared more evenly.'
        : 'Your responsibilities look more balanced.';

  function updateTask(
    taskId: string,
    updates: Partial<LoadTask>
  ) {
    setSaved(false);
    setTasks((current) =>
      current.map((task) =>
        task.id === taskId ? { ...task, ...updates } : task
      )
    );
  }

  function addTask() {
    const title = newTask.trim();

    if (!title) {
      Alert.alert('Add a task', 'Enter the responsibility first.');
      return;
    }

    const task: LoadTask = {
      id: String(Date.now()),
      title,
      effort: 2,
      owner: 'me',
      paused: false,
      icon: 'checkmark-circle-outline',
    };

    setTasks((current) => [...current, task]);
    setNewTask('');
    setSaved(false);
  }

  async function saveTasks(showMessage = true) {
    try {
      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(tasks)
      );
      setSaved(true);

      if (showMessage) {
        Alert.alert(
          'Load Share saved',
          'Your responsibility plan has been saved.'
        );
      }

      return true;
    } catch {
      Alert.alert('Could not save', 'Please try again.');
      return false;
    }
  }

  async function shareHandover() {
    const handedOver = activeTasks.filter(
      (task) => task.owner !== 'me'
    );

    const paused = tasks.filter((task) => task.paused);

    if (handedOver.length === 0 && paused.length === 0) {
      Alert.alert(
        'Reassign something first',
        'Move at least one task to your partner, family or outside help.'
      );
      return;
    }

    await saveTasks(false);

    const lines = [
      'My Load Share plan',
      '',
      balanceMessage,
      '',
      'Responsibilities being shared:',
      ...handedOver.map(
        (task) =>
          '• ' + task.title + ' — ' + ownerLabel(task.owner)
      ),
    ];

    if (paused.length > 0) {
      lines.push(
        '',
        'Paused for now:',
        ...paused.map((task) => '• ' + task.title)
      );
    }

    lines.push(
      '',
      'Thank you for helping me protect my energy.'
    );

    try {
      await Share.share({
        title: 'My Load Share plan',
        message: lines.join('\n'),
      });
    } catch {
      Alert.alert('Could not share', 'Please try again.');
    }
  }

  return (
    <Screen bottomSpace={50}>
      <View style={styles.header}>
        <AnimatedPressable
          onPress={() => router.back()}
          style={[
            styles.backButton,
            {
              backgroundColor: palette.surface,
              borderColor: palette.line,
            },
          ]}
        >
          <Ionicons name="arrow-back" size={21} color={palette.ink} />
        </AnimatedPressable>

        <View style={styles.headerCopy}>
          <Text style={[styles.eyebrow, { color: palette.accent }]}>
            SHARED RESPONSIBILITY
          </Text>
          <Text style={[styles.title, { color: palette.ink }]}>
            Load Share
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.hero,
          { backgroundColor: palette.accent },
        ]}
      >
        <View style={styles.heroTop}>
          <View style={styles.heroIcon}>
            <Ionicons
              name="people"
              size={25}
              color={palette.accent}
            />
          </View>

          <View style={styles.scoreBadge}>
            <Text
              style={[
                styles.scoreValue,
                { color: palette.onAccent },
              ]}
            >
              {balanceScore}
            </Text>
            <Text
              style={[
                styles.scoreLabel,
                { color: palette.onAccent },
              ]}
            >
              balance
            </Text>
          </View>
        </View>

        <Text
          style={[
            styles.heroKicker,
            { color: palette.onAccent },
          ]}
        >
          YOUR CURRENT SHARE
        </Text>

        <Text
          style={[
            styles.heroPercentage,
            { color: palette.onAccent },
          ]}
        >
          {myPercentage}%
        </Text>

        <Text
          style={[
            styles.heroTitle,
            { color: palette.onAccent },
          ]}
        >
          {balanceMessage}
        </Text>

        <Text
          style={[
            styles.heroCopy,
            { color: palette.onAccent },
          ]}
        >
          Reassigning responsibilities is a form of pregnancy care.
        </Text>
      </View>

      <View style={styles.summaryRow}>
        {OWNERS.map((owner) => {
          const percentage =
            totalEffort === 0
              ? 0
              : Math.round(
                  (ownerTotals[owner.id] / totalEffort) * 100
                );

          return (
            <View
              key={owner.id}
              style={[
                styles.summaryCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.line,
                },
              ]}
            >
              <Text
                style={[
                  styles.summaryValue,
                  { color: palette.ink },
                ]}
              >
                {percentage}%
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.summaryLabel,
                  { color: palette.text },
                ]}
              >
                {owner.shortLabel}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={styles.sectionHeading}>
        <View>
          <Text
            style={[
              styles.sectionEyebrow,
              { color: palette.accent },
            ]}
          >
            RESPONSIBILITY MAP
          </Text>
          <Text
            style={[
              styles.sectionTitle,
              { color: palette.ink },
            ]}
          >
            Who is carrying what?
          </Text>
        </View>

        <Text
          style={[
            styles.taskCount,
            { color: palette.text },
          ]}
        >
          {activeTasks.length} active
        </Text>
      </View>

      <View
        style={[
          styles.addCard,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <TextInput
          value={newTask}
          onChangeText={setNewTask}
          onSubmitEditing={addTask}
          returnKeyType="done"
          placeholder="Add another responsibility..."
          placeholderTextColor={palette.muted}
          style={[
            styles.addInput,
            {
              color: palette.ink,
              backgroundColor: palette.softSurface,
            },
          ]}
        />

        <AnimatedPressable
          onPress={addTask}
          style={[
            styles.addButton,
            { backgroundColor: palette.accent },
          ]}
        >
          <Ionicons
            name="add"
            size={22}
            color={palette.onAccent}
          />
        </AnimatedPressable>
      </View>

      <View style={styles.taskList}>
        {tasks.map((task) => (
          <View
            key={task.id}
            style={[
              styles.taskCard,
              {
                backgroundColor: task.paused
                  ? palette.softSurface
                  : palette.surface,
                borderColor: palette.line,
                opacity: task.paused ? 0.72 : 1,
              },
            ]}
          >
            <View style={styles.taskTop}>
              <View
                style={[
                  styles.taskIcon,
                  { backgroundColor: palette.accentSoft },
                ]}
              >
                <Ionicons
                  name={task.icon}
                  size={21}
                  color={palette.accent}
                />
              </View>

              <View style={styles.taskCopy}>
                <Text
                  style={[
                    styles.taskTitle,
                    {
                      color: palette.ink,
                      textDecorationLine: task.paused
                        ? 'line-through'
                        : 'none',
                    },
                  ]}
                >
                  {task.title}
                </Text>

                <Text
                  style={[
                    styles.effortLabel,
                    { color: palette.text },
                  ]}
                >
                  Effort
                  {'  '}
                  {'●'.repeat(task.effort)}
                  {'○'.repeat(3 - task.effort)}
                </Text>
              </View>

              <AnimatedPressable
                onPress={() =>
                  updateTask(task.id, {
                    paused: !task.paused,
                  })
                }
                style={[
                  styles.pauseButton,
                  {
                    backgroundColor: task.paused
                      ? palette.accent
                      : palette.softSurface,
                  },
                ]}
              >
                <Ionicons
                  name={task.paused ? 'play' : 'pause'}
                  size={16}
                  color={
                    task.paused
                      ? palette.onAccent
                      : palette.text
                  }
                />
              </AnimatedPressable>
            </View>

            {!task.paused ? (
              <>
                <View style={styles.effortRow}>
                  {[1, 2, 3].map((effort) => (
                    <AnimatedPressable
                      key={effort}
                      onPress={() =>
                        updateTask(task.id, {
                          effort: effort as 1 | 2 | 3,
                        })
                      }
                      style={[
                        styles.effortButton,
                        {
                          backgroundColor:
                            task.effort === effort
                              ? palette.accentSoft
                              : palette.softSurface,
                          borderColor:
                            task.effort === effort
                              ? palette.accent
                              : palette.line,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.effortButtonText,
                          {
                            color:
                              task.effort === effort
                                ? palette.accent
                                : palette.text,
                          },
                        ]}
                      >
                        {effort === 1
                          ? 'Light'
                          : effort === 2
                            ? 'Medium'
                            : 'Heavy'}
                      </Text>
                    </AnimatedPressable>
                  ))}
                </View>

                <View style={styles.ownerRow}>
                  {OWNERS.map((owner) => {
                    const selected = task.owner === owner.id;

                    return (
                      <AnimatedPressable
                        key={owner.id}
                        onPress={() =>
                          updateTask(task.id, {
                            owner: owner.id,
                          })
                        }
                        style={[
                          styles.ownerButton,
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
                          numberOfLines={1}
                          style={[
                            styles.ownerText,
                            {
                              color: selected
                                ? palette.onAccent
                                : palette.text,
                            },
                          ]}
                        >
                          {owner.shortLabel}
                        </Text>
                      </AnimatedPressable>
                    );
                  })}
                </View>
              </>
            ) : (
              <Text
                style={[
                  styles.pausedText,
                  { color: palette.text },
                ]}
              >
                Paused for now
              </Text>
            )}
          </View>
        ))}
      </View>

      <AnimatedPressable
        onPress={shareHandover}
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
        <Text
          style={[
            styles.shareButtonText,
            { color: palette.onAccent },
          ]}
        >
          Share the handover
        </Text>
      </AnimatedPressable>

      <AnimatedPressable
        onPress={() => void saveTasks()}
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
        <Text
          style={[
            styles.saveButtonText,
            { color: palette.ink },
          ]}
        >
          {saved ? 'Responsibility plan saved' : 'Save Load Share'}
        </Text>
      </AnimatedPressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 78,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  backButton: {
    width: 46,
    height: 46,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },
  headerCopy: {
    flex: 1,
  },
  eyebrow: {
    ...type.tiny,
    letterSpacing: 1.1,
  },
  title: {
    ...type.hero,
    fontSize: 31,
    lineHeight: 38,
    marginTop: 2,
  },
  hero: {
    minHeight: 300,
    borderRadius: 32,
    padding: 22,
    justifyContent: 'flex-end',
  },
  heroTop: {
    position: 'absolute',
    left: 22,
    right: 22,
    top: 21,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreBadge: {
    width: 68,
    height: 68,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.17)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreValue: {
    ...type.title,
    fontSize: 22,
  },
  scoreLabel: {
    ...type.tiny,
    fontSize: 8,
    opacity: 0.8,
  },
  heroKicker: {
    ...type.tiny,
    letterSpacing: 1,
    opacity: 0.8,
  },
  heroPercentage: {
    ...type.hero,
    fontSize: 58,
    lineHeight: 65,
    marginTop: 3,
  },
  heroTitle: {
    ...type.bodyStrong,
    fontSize: 20,
  },
  heroCopy: {
    ...type.body,
    marginTop: 7,
    opacity: 0.85,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 12,
  },
  summaryCard: {
    flex: 1,
    minHeight: 72,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryValue: {
    ...type.bodyStrong,
    fontSize: 17,
  },
  summaryLabel: {
    ...type.tiny,
    fontSize: 8,
    marginTop: 2,
  },
  sectionHeading: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingBottom: 13,
  },
  sectionEyebrow: {
    ...type.tiny,
    letterSpacing: 1,
  },
  sectionTitle: {
    ...type.title,
    fontSize: 23,
    lineHeight: 29,
    marginTop: 3,
  },
  taskCount: {
    ...type.small,
    marginBottom: 3,
  },
  addCard: {
    minHeight: 67,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 9,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 11,
  },
  addInput: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    paddingHorizontal: 14,
    ...type.body,
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 16,
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskList: {
    gap: 11,
  },
  taskCard: {
    borderRadius: 25,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 15,
  },
  taskTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  taskIcon: {
    width: 45,
    height: 45,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskCopy: {
    flex: 1,
    paddingHorizontal: 11,
  },
  taskTitle: {
    ...type.bodyStrong,
  },
  effortLabel: {
    ...type.tiny,
    marginTop: 3,
  },
  pauseButton: {
    width: 37,
    height: 37,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  effortRow: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 14,
  },
  effortButton: {
    flex: 1,
    height: 37,
    borderRadius: 13,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  effortButtonText: {
    ...type.tiny,
    fontSize: 9,
  },
  ownerRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
  },
  ownerButton: {
    flex: 1,
    height: 39,
    borderRadius: 13,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ownerText: {
    ...type.tiny,
    fontSize: 8,
  },
  pausedText: {
    ...type.small,
    marginTop: 12,
    textAlign: 'center',
  },
  shareButton: {
    minHeight: 60,
    borderRadius: 20,
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  shareButtonText: {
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
  saveButtonText: {
    ...type.bodyStrong,
  },
});
