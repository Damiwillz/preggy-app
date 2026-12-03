import React, { useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { Screen } from '@/components/layout/Screen';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { type } from '@/constants/typography';
import { useAppTheme } from '@/context/AppThemeContext';

type CheckIn = {
  energy: number;
  sleep: number;
  nausea: number;
  discomfort: number;
  savedAt: string;
};

type ScaleProps = {
  label: string;
  detail: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  value: number;
  reverse?: boolean;
  onChange: (value: number) => void;
};

const STORAGE_KEY = 'preggy:pace:today';

function dateKey() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export default function PreggyPaceScreen() {
  const { palette } = useAppTheme();

  const [energy, setEnergy] = useState(3);
  const [sleep, setSleep] = useState(3);
  const [nausea, setNausea] = useState(1);
  const [discomfort, setDiscomfort] = useState(1);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    async function loadCheckIn() {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY + ':' + dateKey());
        if (!raw) return;

        const checkIn = JSON.parse(raw) as CheckIn;
        setEnergy(checkIn.energy);
        setSleep(checkIn.sleep);
        setNausea(checkIn.nausea);
        setDiscomfort(checkIn.discomfort);
        setSaved(true);
      } catch {
        setSaved(false);
      }
    }

    void loadCheckIn();
  }, []);

  const capacity = useMemo(() => {
    const positive = energy * 12 + sleep * 8;
    const strain = nausea * 7 + discomfort * 7;
    return Math.max(20, Math.min(100, Math.round(positive - strain + 35)));
  }, [energy, sleep, nausea, discomfort]);

  const plan = useMemo(() => {
    if (capacity <= 40) {
      return {
        label: 'Gentle day',
        icon: 'moon-outline' as const,
        headline: 'Protect your energy',
        copy: 'Choose one essential task, eat something simple and give yourself permission to rest.',
        priorities: ['One essential task', 'Two proper rest breaks', 'Water and a simple meal'],
      };
    }

    if (capacity <= 70) {
      return {
        label: 'Balanced day',
        icon: 'leaf-outline' as const,
        headline: 'Move at a steady pace',
        copy: 'You have room for a few priorities, as long as you pause before your energy drops.',
        priorities: ['Two important tasks', 'A gentle movement break', 'An afternoon reset'],
      };
    }

    return {
      label: 'Open day',
      icon: 'sunny-outline' as const,
      headline: 'Use your energy wisely',
      copy: 'You may feel capable today, but keeping some energy in reserve can make the evening easier.',
      priorities: ['Three focused priorities', 'Gentle movement', 'Finish before exhaustion'],
    };
  }, [capacity]);

  async function savePlan() {
    const checkIn: CheckIn = {
      energy,
      sleep,
      nausea,
      discomfort,
      savedAt: new Date().toISOString(),
    };

    try {
      await AsyncStorage.setItem(
        STORAGE_KEY + ':' + dateKey(),
        JSON.stringify(checkIn)
      );
      setSaved(true);
      Alert.alert('Your pace is ready', 'Today’s energy plan has been saved.');
    } catch {
      Alert.alert('Could not save', 'Please try again in a moment.');
    }
  }

  function Scale({
    label,
    detail,
    icon,
    value,
    reverse,
    onChange,
  }: ScaleProps) {
    return (
      <View
        style={[
          styles.scaleCard,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <View style={styles.scaleTop}>
          <View
            style={[
              styles.scaleIcon,
              { backgroundColor: palette.accentSoft },
            ]}
          >
            <Ionicons name={icon} size={20} color={palette.accent} />
          </View>

          <View style={styles.scaleCopy}>
            <Text style={[styles.scaleTitle, { color: palette.ink }]}>
              {label}
            </Text>
            <Text style={[styles.scaleDetail, { color: palette.text }]}>
              {detail}
            </Text>
          </View>

          <Text style={[styles.scaleValue, { color: palette.accent }]}>
            {value}/5
          </Text>
        </View>

        <View style={styles.scaleOptions}>
          {[1, 2, 3, 4, 5].map((option) => {
            const selected = option === value;

            return (
              <AnimatedPressable
                key={option}
                onPress={() => {
                  onChange(option);
                  setSaved(false);
                }}
                style={[
                  styles.scaleButton,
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
                    styles.scaleButtonText,
                    {
                      color: selected
                        ? palette.onAccent
                        : palette.text,
                    },
                  ]}
                >
                  {reverse ? 6 - option : option}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </View>
    );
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
            DAILY ENERGY PLANNER
          </Text>
          <Text style={[styles.title, { color: palette.ink }]}>
            Preggy Pace
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.introCard,
          { backgroundColor: palette.accent },
        ]}
      >
        <View style={styles.introIcon}>
          <Ionicons name="sparkles" size={24} color={palette.accent} />
        </View>

        <Text style={[styles.introLabel, { color: palette.onAccent }]}>
          PLAN FOR THE BODY YOU HAVE TODAY
        </Text>
        <Text style={[styles.introTitle, { color: palette.onAccent }]}>
          How much do you really have to give?
        </Text>
        <Text style={[styles.introCopy, { color: palette.onAccent }]}>
          A two-minute check-in creates a kinder, more realistic plan for your day.
        </Text>
      </View>

      <Scale
        label="Energy"
        detail="How physically capable do you feel?"
        icon="battery-half-outline"
        value={energy}
        onChange={setEnergy}
      />

      <Scale
        label="Sleep quality"
        detail="How restorative was your sleep?"
        icon="bed-outline"
        value={sleep}
        onChange={setSleep}
      />

      <Scale
        label="Nausea"
        detail="How much is nausea affecting you?"
        icon="water-outline"
        value={nausea}
        onChange={setNausea}
      />

      <Scale
        label="Discomfort"
        detail="Consider pain, heaviness and tension."
        icon="body-outline"
        value={discomfort}
        onChange={setDiscomfort}
      />

      <View
        style={[
          styles.planCard,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <View style={styles.planTop}>
          <View
            style={[
              styles.planIcon,
              { backgroundColor: palette.accentSoft },
            ]}
          >
            <Ionicons name={plan.icon} size={24} color={palette.accent} />
          </View>

          <View style={styles.planHeading}>
            <Text style={[styles.planLabel, { color: palette.accent }]}>
              {plan.label.toUpperCase()}
            </Text>
            <Text style={[styles.planTitle, { color: palette.ink }]}>
              {plan.headline}
            </Text>
          </View>

          <View
            style={[
              styles.capacityBadge,
              { backgroundColor: palette.accentSoft },
            ]}
          >
            <Text style={[styles.capacityValue, { color: palette.accent }]}>
              {capacity}%
            </Text>
            <Text style={[styles.capacityLabel, { color: palette.text }]}>
              capacity
            </Text>
          </View>
        </View>

        <Text style={[styles.planCopy, { color: palette.text }]}>
          {plan.copy}
        </Text>

        <View style={styles.priorityList}>
          {plan.priorities.map((priority, index) => (
            <View key={priority} style={styles.priorityRow}>
              <View
                style={[
                  styles.priorityNumber,
                  { backgroundColor: palette.accentSoft },
                ]}
              >
                <Text style={[styles.priorityNumberText, { color: palette.accent }]}>
                  {index + 1}
                </Text>
              </View>
              <Text style={[styles.priorityText, { color: palette.ink }]}>
                {priority}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <AnimatedPressable
        onPress={savePlan}
        style={[
          styles.saveButton,
          { backgroundColor: palette.accent },
        ]}
      >
        <Ionicons
          name={saved ? 'checkmark-circle' : 'sparkles'}
          size={20}
          color={palette.onAccent}
        />
        <Text style={[styles.saveButtonText, { color: palette.onAccent }]}>
          {saved ? 'Plan saved for today' : 'Create today’s pace'}
        </Text>
      </AnimatedPressable>

      <Text style={[styles.disclaimer, { color: palette.muted }]}>
        Preggy Pace supports everyday planning and does not replace medical advice.
      </Text>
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
    letterSpacing: 1.2,
  },
  title: {
    ...type.hero,
    fontSize: 32,
    lineHeight: 38,
    marginTop: 2,
  },
  introCard: {
    minHeight: 230,
    borderRadius: 32,
    padding: 23,
    marginBottom: 14,
    justifyContent: 'flex-end',
  },
  introIcon: {
    position: 'absolute',
    right: 20,
    top: 20,
    width: 48,
    height: 48,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  introLabel: {
    ...type.tiny,
    letterSpacing: 1.1,
    opacity: 0.8,
  },
  introTitle: {
    ...type.title,
    fontSize: 28,
    lineHeight: 34,
    marginTop: 7,
    maxWidth: 290,
  },
  introCopy: {
    ...type.body,
    marginTop: 9,
    opacity: 0.85,
    maxWidth: 310,
  },
  scaleCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 25,
    padding: 16,
    marginBottom: 11,
  },
  scaleTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  scaleIcon: {
    width: 42,
    height: 42,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleCopy: {
    flex: 1,
    paddingHorizontal: 11,
  },
  scaleTitle: {
    ...type.bodyStrong,
  },
  scaleDetail: {
    ...type.small,
    marginTop: 1,
  },
  scaleValue: {
    ...type.bodyStrong,
  },
  scaleOptions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  scaleButton: {
    flex: 1,
    height: 40,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleButtonText: {
    ...type.small,
    fontWeight: '800',
  },
  planCard: {
    borderRadius: 29,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 19,
    marginTop: 5,
  },
  planTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  planIcon: {
    width: 48,
    height: 48,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planHeading: {
    flex: 1,
    paddingHorizontal: 12,
  },
  planLabel: {
    ...type.tiny,
    letterSpacing: 0.8,
  },
  planTitle: {
    ...type.bodyStrong,
    fontSize: 18,
    marginTop: 2,
  },
  capacityBadge: {
    width: 65,
    height: 65,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capacityValue: {
    ...type.bodyStrong,
    fontSize: 18,
  },
  capacityLabel: {
    ...type.tiny,
    fontSize: 8,
  },
  planCopy: {
    ...type.body,
    marginTop: 17,
  },
  priorityList: {
    marginTop: 16,
    gap: 10,
  },
  priorityRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  priorityNumber: {
    width: 29,
    height: 29,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  priorityNumberText: {
    ...type.small,
    fontWeight: '800',
  },
  priorityText: {
    ...type.bodyStrong,
    flex: 1,
  },
  saveButton: {
    minHeight: 58,
    borderRadius: 20,
    marginTop: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  saveButtonText: {
    ...type.bodyStrong,
  },
  disclaimer: {
    ...type.tiny,
    textAlign: 'center',
    marginTop: 14,
    paddingHorizontal: 24,
  },
});
