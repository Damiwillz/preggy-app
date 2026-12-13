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

import { Header } from '@/components/layout/Header';
import { Screen } from '@/components/layout/Screen';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { type } from '@/constants/typography';
import { useAppTheme } from '@/context/AppThemeContext';

type VisitorPlan = {
  days: string[];
  visitingWindow: string;
  duration: string;
  rules: string[];
  photoPermission: string;
  holdingPermission: string;
  quietHours: string;
  message: string;
  updatedAt: number | null;
};

type Rule = {
  id: string;
  title: string;
  copy: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
};

const STORAGE_KEY = 'preggy:visitor-plan';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const DURATIONS = ['30 minutes', '1 hour', '2 hours'];

const PHOTO_OPTIONS = [
  'Ask before taking photos',
  'Private photos only',
  'No photos for now',
];

const HOLDING_OPTIONS = [
  'Ask before holding baby',
  'Parents only for now',
  'Holding is welcome',
];

const RULES: Rule[] = [
  {
    id: 'ask-first',
    title: 'Ask before visiting',
    copy: 'Please wait for confirmation before travelling or arriving.',
    icon: 'chatbubble-outline',
  },
  {
    id: 'stay-home-sick',
    title: 'Stay home when unwell',
    copy: 'Reschedule for coughs, fever, colds or infections.',
    icon: 'thermometer-outline',
  },
  {
    id: 'wash-hands',
    title: 'Wash hands first',
    copy: 'Clean hands before touching or holding the baby.',
    icon: 'water-outline',
  },
  {
    id: 'no-kissing',
    title: 'Please do not kiss baby',
    copy: 'This includes the face, hands and feet.',
    icon: 'shield-checkmark-outline',
  },
  {
    id: 'no-social',
    title: 'No social-media posts',
    copy: 'Do not post photos or announcements without permission.',
    icon: 'camera-outline',
  },
  {
    id: 'no-feeding',
    title: 'Ask before feeding baby',
    copy: 'Parents will guide feeding method, amount and timing.',
    icon: 'restaurant-outline',
  },
  {
    id: 'helpful-visits',
    title: 'Support instead of hosting',
    copy: 'Practical help is more useful than expecting to be hosted.',
    icon: 'heart-outline',
  },
  {
    id: 'leave-on-time',
    title: 'Please respect the end time',
    copy: 'Short visits protect feeding, recovery and rest.',
    icon: 'time-outline',
  },
];

const EMPTY_PLAN: VisitorPlan = {
  days: [],
  visitingWindow: '',
  duration: '1 hour',
  rules: [],
  photoPermission: 'Ask before taking photos',
  holdingPermission: 'Ask before holding baby',
  quietHours: '',
  message: '',
  updatedAt: null,
};

function parsePlan(raw: string | null): VisitorPlan {
  if (!raw) return EMPTY_PLAN;

  try {
    const parsed = JSON.parse(raw);

    return {
      ...EMPTY_PLAN,
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
      days: Array.isArray(parsed?.days) ? parsed.days : [],
      rules: Array.isArray(parsed?.rules)
        ? parsed.rules
        : Array.isArray(parsed?.selectedRules)
          ? parsed.selectedRules
          : [],
      message:
        typeof parsed?.message === 'string'
          ? parsed.message
          : typeof parsed?.personalNote === 'string'
            ? parsed.personalNote
            : '',
    };
  } catch {
    return EMPTY_PLAN;
  }
}

export default function VisitorGateScreen() {
  const { palette } = useAppTheme();

  const [plan, setPlan] = useState<VisitorPlan>(EMPTY_PLAN);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => setPlan(parsePlan(value)))
      .catch((error) => {
        console.log('Visitor Gate load error:', error);
      });
  }, []);

  const selectedRules = useMemo(
    () => RULES.filter((rule) => plan.rules.includes(rule.id)),
    [plan.rules]
  );

  function toggleDay(day: string) {
    setPlan((current) => ({
      ...current,
      days: current.days.includes(day)
        ? current.days.filter((item) => item !== day)
        : [...current.days, day],
    }));
  }

  function toggleRule(ruleId: string) {
    setPlan((current) => ({
      ...current,
      rules: current.rules.includes(ruleId)
        ? current.rules.filter((item) => item !== ruleId)
        : [...current.rules, ruleId],
    }));
  }

  async function persistPlan() {
    const next: VisitorPlan = {
      ...plan,
      visitingWindow: plan.visitingWindow.trim(),
      quietHours: plan.quietHours.trim(),
      message: plan.message.trim(),
      updatedAt: Date.now(),
    };

    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(next)
    );

    setPlan(next);
    return next;
  }

  async function savePlan() {
    setSaving(true);

    try {
      await persistPlan();
      Alert.alert(
        'Visitor Gate saved',
        'Your family visiting boundaries are ready.'
      );
    } catch {
      Alert.alert('Could not save', 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  function createMessage(saved: VisitorPlan) {
    const savedRules = RULES.filter((rule) =>
      saved.rules.includes(rule.id)
    );

    const lines = [
      'Our Visitor Gate',
      '',
      'We are excited for you to meet our baby. These boundaries will help us protect recovery, feeding, bonding and rest.',
    ];

    if (saved.days.length > 0) {
      lines.push('', 'Visiting days: ' + saved.days.join(', '));
    }

    if (saved.visitingWindow) {
      lines.push('Visiting time: ' + saved.visitingWindow);
    }

    if (saved.duration) {
      lines.push('Maximum visit: ' + saved.duration);
    }

    lines.push(
      '',
      'Photos: ' + saved.photoPermission,
      'Holding baby: ' + saved.holdingPermission
    );

    if (savedRules.length > 0) {
      lines.push(
        '',
        'Our visiting boundaries:',
        ...savedRules.map((rule) => '• ' + rule.title)
      );
    }

    if (saved.quietHours) {
      lines.push('', 'Quiet hours: ' + saved.quietHours);
    }

    if (saved.message) {
      lines.push('', saved.message);
    }

    lines.push(
      '',
      'Thank you for respecting our family and supporting us.'
    );

    return lines.join('\n');
  }

  async function sharePlan() {
    if (
      plan.days.length === 0 &&
      !plan.visitingWindow.trim() &&
      plan.rules.length === 0
    ) {
      Alert.alert(
        'Create your Visitor Gate',
        'Choose visiting days, a visiting time or at least one boundary.'
      );
      return;
    }

    setSaving(true);

    try {
      const saved = await persistPlan();

      await Share.share({
        title: 'Our Visitor Gate',
        message: createMessage(saved),
      });
    } catch {
      Alert.alert('Could not share', 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen bottomSpace={80}>
      <Header title="Visitor Gate" back />

      <View
        style={[
          styles.hero,
          { backgroundColor: palette.accent },
        ]}
      >
        <View style={styles.heroTop}>
          <View style={styles.heroIcon}>
            <Ionicons
              name="shield-checkmark"
              size={27}
              color={palette.accent}
            />
          </View>

          <View style={styles.selectedBadge}>
            <Text style={[styles.selectedValue, { color: palette.onAccent }]}>
              {plan.rules.length}
            </Text>
            <Text style={[styles.selectedLabel, { color: palette.onAccent }]}>
              rules
            </Text>
          </View>
        </View>

        <Text style={[styles.heroLabel, { color: palette.onAccent }]}>
          PROTECT YOUR FAMILY’S PEACE
        </Text>

        <Text style={[styles.heroTitle, { color: palette.onAccent }]}>
          Visits that feel supportive.
        </Text>

        <Text style={[styles.heroCopy, { color: palette.onAccent }]}>
          Create one clear visitor message instead of repeating your boundaries.
        </Text>
      </View>

      <SectionHeading
        number="01"
        title="When can people visit?"
        copy="Choose the days that usually work."
      />

      <View style={styles.dayRow}>
        {DAYS.map((day) => {
          const selected = plan.days.includes(day);

          return (
            <AnimatedPressable
              key={day}
              onPress={() => toggleDay(day)}
              style={[
                styles.dayButton,
                {
                  backgroundColor: selected
                    ? palette.accent
                    : palette.surface,
                  borderColor: selected
                    ? palette.accent
                    : palette.line,
                },
              ]}
            >
              <Text
                style={[
                  styles.dayText,
                  {
                    color: selected
                      ? palette.onAccent
                      : palette.text,
                  },
                ]}
              >
                {day}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>

      <View
        style={[
          styles.detailsCard,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <Text style={[styles.fieldLabel, { color: palette.ink }]}>
          Visiting window
        </Text>

        <View
          style={[
            styles.inputShell,
            {
              backgroundColor: palette.softSurface,
              borderColor: palette.line,
            },
          ]}
        >
          <Ionicons
            name="time-outline"
            size={20}
            color={palette.accent}
          />
          <TextInput
            value={plan.visitingWindow}
            onChangeText={(value) =>
              setPlan((current) => ({
                ...current,
                visitingWindow: value,
              }))
            }
            placeholder="For example, 2 PM to 5 PM"
            placeholderTextColor={palette.muted}
            style={[styles.input, { color: palette.ink }]}
          />
        </View>

        <Text style={[styles.fieldLabel, { color: palette.ink }]}>
          Maximum visit length
        </Text>

        <View style={styles.optionRow}>
          {DURATIONS.map((duration) => {
            const selected = plan.duration === duration;

            return (
              <AnimatedPressable
                key={duration}
                onPress={() =>
                  setPlan((current) => ({
                    ...current,
                    duration,
                  }))
                }
                style={[
                  styles.optionButton,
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
                    styles.optionText,
                    {
                      color: selected
                        ? palette.onAccent
                        : palette.text,
                    },
                  ]}
                >
                  {duration}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </View>

      <SectionHeading
        number="02"
        title="Choose your boundaries"
        copy="Tap every rule you want visitors to follow."
      />

      <View style={styles.ruleList}>
        {RULES.map((rule) => {
          const selected = plan.rules.includes(rule.id);

          return (
            <AnimatedPressable
              key={rule.id}
              onPress={() => toggleRule(rule.id)}
              style={[
                styles.ruleCard,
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
              <View
                style={[
                  styles.ruleIcon,
                  {
                    backgroundColor: selected
                      ? palette.accent
                      : palette.accentSoft,
                  },
                ]}
              >
                <Ionicons
                  name={rule.icon}
                  size={21}
                  color={
                    selected
                      ? palette.onAccent
                      : palette.accent
                  }
                />
              </View>

              <View style={styles.ruleCopy}>
                <Text style={[styles.ruleTitle, { color: palette.ink }]}>
                  {rule.title}
                </Text>
                <Text style={[styles.ruleDetail, { color: palette.text }]}>
                  {rule.copy}
                </Text>
              </View>

              <Ionicons
                name={
                  selected
                    ? 'checkmark-circle'
                    : 'ellipse-outline'
                }
                size={23}
                color={
                  selected ? palette.accent : palette.muted
                }
              />
            </AnimatedPressable>
          );
        })}
      </View>

      <SectionHeading
        number="03"
        title="Photos and holding"
        copy="Remove uncertainty before visitors arrive."
      />

      <ChoiceCard
        icon="camera-outline"
        title="Photo permission"
        options={PHOTO_OPTIONS}
        value={plan.photoPermission}
        onChange={(photoPermission) =>
          setPlan((current) => ({
            ...current,
            photoPermission,
          }))
        }
      />

      <ChoiceCard
        icon="person-outline"
        title="Holding baby"
        options={HOLDING_OPTIONS}
        value={plan.holdingPermission}
        onChange={(holdingPermission) =>
          setPlan((current) => ({
            ...current,
            holdingPermission,
          }))
        }
      />

      <SectionHeading
        number="04"
        title="Add a personal message"
        copy="Keep it warm, clear and in your own voice."
      />

      <View
        style={[
          styles.detailsCard,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <Text style={[styles.fieldLabel, { color: palette.ink }]}>
          Quiet hours
        </Text>

        <View
          style={[
            styles.inputShell,
            {
              backgroundColor: palette.softSurface,
              borderColor: palette.line,
            },
          ]}
        >
          <Ionicons
            name="moon-outline"
            size={20}
            color={palette.accent}
          />
          <TextInput
            value={plan.quietHours}
            onChangeText={(value) =>
              setPlan((current) => ({
                ...current,
                quietHours: value,
              }))
            }
            placeholder="For example, 7 PM to 10 AM"
            placeholderTextColor={palette.muted}
            style={[styles.input, { color: palette.ink }]}
          />
        </View>

        <Text style={[styles.fieldLabel, { color: palette.ink }]}>
          Family message
        </Text>

        <TextInput
          value={plan.message}
          onChangeText={(value) =>
            setPlan((current) => ({
              ...current,
              message: value,
            }))
          }
          placeholder="Thank you for giving us time to rest and settle in..."
          placeholderTextColor={palette.muted}
          multiline
          maxLength={300}
          style={[
            styles.messageInput,
            {
              backgroundColor: palette.softSurface,
              borderColor: palette.line,
              color: palette.ink,
            },
          ]}
        />

        <Text style={[styles.characterCount, { color: palette.muted }]}>
          {plan.message.length}/300
        </Text>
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
        <View style={styles.previewTop}>
          <Ionicons
            name="document-text-outline"
            size={20}
            color={palette.accent}
          />
          <Text style={[styles.previewLabel, { color: palette.accent }]}>
            VISITOR CARD PREVIEW
          </Text>
        </View>

        <Text style={[styles.previewText, { color: palette.ink }]}>
          {createMessage(plan)}
        </Text>
      </View>

      <AnimatedPressable
        disabled={saving}
        onPress={() => void sharePlan()}
        style={[
          styles.shareButton,
          { backgroundColor: palette.accent },
          saving && styles.disabled,
        ]}
      >
        <Ionicons
          name="share-outline"
          size={21}
          color={palette.onAccent}
        />
        <Text style={[styles.shareText, { color: palette.onAccent }]}>
          Share Visitor Gate
        </Text>
      </AnimatedPressable>

      <AnimatedPressable
        disabled={saving}
        onPress={() => void savePlan()}
        style={[
          styles.saveButton,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
          saving && styles.disabled,
        ]}
      >
        <Ionicons
          name="bookmark-outline"
          size={20}
          color={palette.accent}
        />
        <Text style={[styles.saveText, { color: palette.ink }]}>
          Save without sharing
        </Text>
      </AnimatedPressable>
    </Screen>
  );

  function SectionHeading({
    number,
    title,
    copy,
  }: {
    number: string;
    title: string;
    copy: string;
  }) {
    return (
      <View style={styles.sectionHeading}>
        <Text style={[styles.sectionNumber, { color: palette.accent }]}>
          {number}
        </Text>
        <View style={styles.sectionHeadingCopy}>
          <Text style={[styles.sectionTitle, { color: palette.ink }]}>
            {title}
          </Text>
          <Text style={[styles.sectionCopy, { color: palette.text }]}>
            {copy}
          </Text>
        </View>
      </View>
    );
  }

  function ChoiceCard({
    icon,
    title,
    options,
    value,
    onChange,
  }: {
    icon: React.ComponentProps<typeof Ionicons>['name'];
    title: string;
    options: string[];
    value: string;
    onChange: (value: string) => void;
  }) {
    return (
      <View
        style={[
          styles.choiceCard,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <View style={styles.choiceHeading}>
          <View
            style={[
              styles.choiceIcon,
              { backgroundColor: palette.accentSoft },
            ]}
          >
            <Ionicons name={icon} size={21} color={palette.accent} />
          </View>
          <Text style={[styles.choiceTitle, { color: palette.ink }]}>
            {title}
          </Text>
        </View>

        <View style={styles.choiceList}>
          {options.map((option) => {
            const selected = value === option;

            return (
              <AnimatedPressable
                key={option}
                onPress={() => onChange(option)}
                style={[
                  styles.choiceOption,
                  {
                    backgroundColor: selected
                      ? palette.accentSoft
                      : palette.softSurface,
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
                  size={20}
                  color={
                    selected ? palette.accent : palette.muted
                  }
                />
                <Text style={[styles.choiceText, { color: palette.ink }]}>
                  {option}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  hero: {
    minHeight: 270,
    borderRadius: 32,
    padding: 22,
    marginTop: 10,
    justifyContent: 'flex-end',
  },
  heroTop: {
    position: 'absolute',
    top: 20,
    left: 22,
    right: 22,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroIcon: {
    width: 53,
    height: 53,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedBadge: {
    width: 65,
    height: 65,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.17)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedValue: {
    ...type.title,
    fontSize: 21,
  },
  selectedLabel: {
    ...type.tiny,
    fontSize: 8,
    opacity: 0.8,
  },
  heroLabel: {
    ...type.tiny,
    letterSpacing: 1,
    opacity: 0.8,
  },
  heroTitle: {
    ...type.title,
    fontSize: 29,
    lineHeight: 35,
    marginTop: 7,
  },
  heroCopy: {
    ...type.body,
    lineHeight: 22,
    marginTop: 8,
    opacity: 0.86,
  },
  sectionHeading: {
    minHeight: 94,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingBottom: 14,
  },
  sectionNumber: {
    ...type.title,
    fontSize: 25,
    width: 45,
  },
  sectionHeadingCopy: {
    flex: 1,
  },
  sectionTitle: {
    ...type.title,
    fontSize: 22,
    lineHeight: 28,
  },
  sectionCopy: {
    ...type.small,
    marginTop: 3,
  },
  dayRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 11,
  },
  dayButton: {
    flex: 1,
    height: 45,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    ...type.tiny,
    fontSize: 9,
  },
  detailsCard: {
    borderRadius: 25,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 5,
  },
  fieldLabel: {
    ...type.bodyStrong,
    marginBottom: 8,
  },
  inputShell: {
    minHeight: 53,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 13,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  input: {
    flex: 1,
    ...type.body,
  },
  optionRow: {
    flexDirection: 'row',
    gap: 7,
  },
  optionButton: {
    flex: 1,
    minHeight: 43,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    ...type.tiny,
    fontSize: 9,
    textAlign: 'center',
  },
  ruleList: {
    gap: 9,
  },
  ruleCard: {
    minHeight: 89,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  ruleIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleCopy: {
    flex: 1,
    paddingHorizontal: 12,
  },
  ruleTitle: {
    ...type.bodyStrong,
  },
  ruleDetail: {
    ...type.small,
    marginTop: 3,
  },
  choiceCard: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 15,
    marginBottom: 10,
  },
  choiceHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 13,
  },
  choiceIcon: {
    width: 43,
    height: 43,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  choiceTitle: {
    ...type.bodyStrong,
    fontSize: 17,
  },
  choiceList: {
    gap: 8,
  },
  choiceOption: {
    minHeight: 48,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  choiceText: {
    ...type.small,
    fontWeight: '700',
    flex: 1,
  },
  messageInput: {
    minHeight: 115,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    textAlignVertical: 'top',
    ...type.body,
  },
  characterCount: {
    ...type.tiny,
    textAlign: 'right',
    marginTop: 7,
  },
  previewCard: {
    borderRadius: 25,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    marginTop: 13,
    marginBottom: 14,
  },
  previewTop: {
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
  disabled: {
    opacity: 0.6,
  },
});
