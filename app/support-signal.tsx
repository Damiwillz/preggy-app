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

type Mood = 'good' | 'tired' | 'overwhelmed' | 'unwell';
type Urgency = 'gentle' | 'soon' | 'now';

type SavedSignal = {
  mood: Mood;
  needs: string[];
  boundary: string;
  note: string;
  urgency: Urgency;
  savedAt: string;
};

const MOODS: Array<{
  id: Mood;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
}> = [
  { id: 'good', label: 'Doing okay', icon: 'sunny-outline' },
  { id: 'tired', label: 'Very tired', icon: 'moon-outline' },
  { id: 'overwhelmed', label: 'Overwhelmed', icon: 'cloud-outline' },
  { id: 'unwell', label: 'Not feeling well', icon: 'medkit-outline' },
];

const NEEDS = [
  { label: 'Rest', icon: 'bed-outline' },
  { label: 'Food', icon: 'restaurant-outline' },
  { label: 'Water', icon: 'water-outline' },
  { label: 'Help with chores', icon: 'home-outline' },
  { label: 'Quiet time', icon: 'volume-mute-outline' },
  { label: 'Company', icon: 'people-outline' },
  { label: 'A hug', icon: 'heart-outline' },
  { label: 'Help with appointments', icon: 'calendar-outline' },
] as const;

const BOUNDARIES = [
  'Please give me quiet time',
  'Please do not give advice right now',
  'Please check before touching me',
  'Please help without asking me to organise it',
];

const STORAGE_KEY = 'preggy:support-signal';

function todayKey() {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export default function SupportSignalScreen() {
  const { palette } = useAppTheme();

  const [mood, setMood] = useState<Mood>('tired');
  const [needs, setNeeds] = useState<string[]>([]);
  const [boundary, setBoundary] = useState('');
  const [note, setNote] = useState('');
  const [urgency, setUrgency] = useState<Urgency>('gentle');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    async function loadSignal() {
      try {
        const raw = await AsyncStorage.getItem(
          STORAGE_KEY + ':' + todayKey()
        );

        if (!raw) return;

        const signal = JSON.parse(raw) as SavedSignal;
        setMood(signal.mood);
        setNeeds(signal.needs);
        setBoundary(signal.boundary);
        setNote(signal.note);
        setUrgency(signal.urgency);
        setSaved(true);
      } catch {
        setSaved(false);
      }
    }

    void loadSignal();
  }, []);

  const moodText = useMemo(() => {
    switch (mood) {
      case 'good':
        return 'I am doing okay today';
      case 'tired':
        return 'I am feeling very tired today';
      case 'overwhelmed':
        return 'I am feeling overwhelmed today';
      case 'unwell':
        return 'I am not feeling well today';
    }
  }, [mood]);

  const urgencyText = useMemo(() => {
    switch (urgency) {
      case 'gentle':
        return 'There is no rush, but your support would mean a lot.';
      case 'soon':
        return 'I could really use your help soon.';
      case 'now':
        return 'I really need your support right now.';
    }
  }, [urgency]);

  const message = useMemo(() => {
    const parts = [moodText + '.'];

    if (needs.length > 0) {
      parts.push('What would help me: ' + needs.join(', ') + '.');
    }

    if (boundary) {
      parts.push(boundary + '.');
    }

    if (note.trim()) {
      parts.push(note.trim());
    }

    parts.push(urgencyText);
    return parts.join('\n\n');
  }, [boundary, moodText, needs, note, urgencyText]);

  function toggleNeed(label: string) {
    setSaved(false);
    setNeeds((current) =>
      current.includes(label)
        ? current.filter((item) => item !== label)
        : [...current, label]
    );
  }

  async function saveSignal() {
    const signal: SavedSignal = {
      mood,
      needs,
      boundary,
      note: note.trim(),
      urgency,
      savedAt: new Date().toISOString(),
    };

    try {
      await AsyncStorage.setItem(
        STORAGE_KEY + ':' + todayKey(),
        JSON.stringify(signal)
      );
      setSaved(true);
      Alert.alert('Signal saved', 'Your support signal is ready.');
    } catch {
      Alert.alert('Could not save', 'Please try again in a moment.');
    }
  }

  async function shareSignal() {
    if (needs.length === 0 && !note.trim()) {
      Alert.alert(
        'Choose what you need',
        'Select at least one kind of support or add a personal message.'
      );
      return;
    }

    await saveSignal();

    try {
      await Share.share({
        title: 'My Support Signal',
        message,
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
            PRIVATE DAILY CHECK-IN
          </Text>
          <Text style={[styles.title, { color: palette.ink }]}>
            Support Signal
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.hero,
          { backgroundColor: palette.accent },
        ]}
      >
        <View style={styles.heroIcon}>
          <Ionicons name="heart" size={26} color={palette.accent} />
        </View>

        <Text style={[styles.heroKicker, { color: palette.onAccent }]}>
          YOU DO NOT HAVE TO EXPLAIN EVERYTHING
        </Text>

        <Text style={[styles.heroTitle, { color: palette.onAccent }]}>
          Tell your people what you need today.
        </Text>

        <Text style={[styles.heroCopy, { color: palette.onAccent }]}>
          Create a clear, caring message for your partner, family or support person.
        </Text>
      </View>

      <View style={styles.sectionHeading}>
        <Text style={[styles.sectionNumber, { color: palette.accent }]}>
          01
        </Text>
        <View>
          <Text style={[styles.sectionTitle, { color: palette.ink }]}>
            How are you feeling?
          </Text>
          <Text style={[styles.sectionCopy, { color: palette.text }]}>
            Choose the closest match.
          </Text>
        </View>
      </View>

      <View style={styles.moodGrid}>
        {MOODS.map((item) => {
          const selected = mood === item.id;

          return (
            <AnimatedPressable
              key={item.id}
              onPress={() => {
                setMood(item.id);
                setSaved(false);
              }}
              style={[
                styles.moodCard,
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
              <View
                style={[
                  styles.moodIcon,
                  {
                    backgroundColor: selected
                      ? 'rgba(255,255,255,0.18)'
                      : palette.accentSoft,
                  },
                ]}
              >
                <Ionicons
                  name={item.icon}
                  size={22}
                  color={selected ? palette.onAccent : palette.accent}
                />
              </View>

              <Text
                style={[
                  styles.moodLabel,
                  {
                    color: selected ? palette.onAccent : palette.ink,
                  },
                ]}
              >
                {item.label}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>

      <View style={styles.sectionHeading}>
        <Text style={[styles.sectionNumber, { color: palette.accent }]}>
          02
        </Text>
        <View>
          <Text style={[styles.sectionTitle, { color: palette.ink }]}>
            What would help?
          </Text>
          <Text style={[styles.sectionCopy, { color: palette.text }]}>
            Select as many as you need.
          </Text>
        </View>
      </View>

      <View style={styles.needWrap}>
        {NEEDS.map((item) => {
          const selected = needs.includes(item.label);

          return (
            <AnimatedPressable
              key={item.label}
              onPress={() => toggleNeed(item.label)}
              style={[
                styles.needChip,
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
                name={item.icon}
                size={18}
                color={selected ? palette.accent : palette.text}
              />
              <Text
                style={[
                  styles.needText,
                  { color: selected ? palette.accent : palette.ink },
                ]}
              >
                {item.label}
              </Text>

              {selected ? (
                <Ionicons
                  name="checkmark-circle"
                  size={17}
                  color={palette.accent}
                />
              ) : null}
            </AnimatedPressable>
          );
        })}
      </View>

      <View style={styles.sectionHeading}>
        <Text style={[styles.sectionNumber, { color: palette.accent }]}>
          03
        </Text>
        <View>
          <Text style={[styles.sectionTitle, { color: palette.ink }]}>
            Set a boundary
          </Text>
          <Text style={[styles.sectionCopy, { color: palette.text }]}>
            This is optional.
          </Text>
        </View>
      </View>

      <View style={styles.boundaryList}>
        {BOUNDARIES.map((item) => {
          const selected = boundary === item;

          return (
            <AnimatedPressable
              key={item}
              onPress={() => {
                setBoundary(selected ? '' : item);
                setSaved(false);
              }}
              style={[
                styles.boundaryCard,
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
                name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                size={21}
                color={selected ? palette.accent : palette.muted}
              />
              <Text
                style={[
                  styles.boundaryText,
                  { color: palette.ink },
                ]}
              >
                {item}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>

      <View style={styles.sectionHeading}>
        <Text style={[styles.sectionNumber, { color: palette.accent }]}>
          04
        </Text>
        <View>
          <Text style={[styles.sectionTitle, { color: palette.ink }]}>
            How soon?
          </Text>
          <Text style={[styles.sectionCopy, { color: palette.text }]}>
            Help them understand the urgency.
          </Text>
        </View>
      </View>

      <View style={styles.urgencyRow}>
        {[
          { id: 'gentle', label: 'No rush' },
          { id: 'soon', label: 'Help soon' },
          { id: 'now', label: 'Need you now' },
        ].map((item) => {
          const selected = urgency === item.id;

          return (
            <AnimatedPressable
              key={item.id}
              onPress={() => {
                setUrgency(item.id as Urgency);
                setSaved(false);
              }}
              style={[
                styles.urgencyButton,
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
                  styles.urgencyText,
                  {
                    color: selected
                      ? palette.onAccent
                      : palette.ink,
                  },
                ]}
              >
                {item.label}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>

      <View
        style={[
          styles.noteCard,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <Text style={[styles.noteLabel, { color: palette.ink }]}>
          Add your own words
        </Text>

        <TextInput
          value={note}
          onChangeText={(value) => {
            setNote(value);
            setSaved(false);
          }}
          placeholder="Anything else you want them to know..."
          placeholderTextColor={palette.muted}
          multiline
          maxLength={240}
          style={[
            styles.noteInput,
            {
              color: palette.ink,
              backgroundColor: palette.softSurface,
              borderColor: palette.line,
            },
          ]}
        />

        <Text style={[styles.characterCount, { color: palette.muted }]}>
          {note.length}/240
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
            name="chatbubble-ellipses-outline"
            size={20}
            color={palette.accent}
          />
          <Text style={[styles.previewLabel, { color: palette.accent }]}>
            MESSAGE PREVIEW
          </Text>
        </View>

        <Text style={[styles.previewText, { color: palette.ink }]}>
          {message}
        </Text>
      </View>

      <AnimatedPressable
        onPress={shareSignal}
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
        <Text style={[styles.shareButtonText, { color: palette.onAccent }]}>
          Share my Support Signal
        </Text>
      </AnimatedPressable>

      <AnimatedPressable
        onPress={saveSignal}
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
        <Text style={[styles.saveButtonText, { color: palette.ink }]}>
          {saved ? 'Saved for today' : 'Save without sharing'}
        </Text>
      </AnimatedPressable>

      <Text style={[styles.disclaimer, { color: palette.muted }]}>
        Support Signal is for everyday communication. For urgent medical concerns, contact your care provider or emergency services.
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
    letterSpacing: 1.1,
  },
  title: {
    ...type.hero,
    fontSize: 31,
    lineHeight: 38,
    marginTop: 2,
  },
  hero: {
    minHeight: 250,
    borderRadius: 32,
    padding: 23,
    justifyContent: 'flex-end',
    marginBottom: 22,
  },
  heroIcon: {
    position: 'absolute',
    right: 20,
    top: 20,
    width: 52,
    height: 52,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroKicker: {
    ...type.tiny,
    letterSpacing: 1,
    opacity: 0.8,
  },
  heroTitle: {
    ...type.title,
    fontSize: 29,
    lineHeight: 35,
    marginTop: 7,
    maxWidth: 300,
  },
  heroCopy: {
    ...type.body,
    marginTop: 9,
    opacity: 0.85,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 13,
  },
  sectionNumber: {
    ...type.title,
    fontSize: 25,
    width: 45,
  },
  sectionTitle: {
    ...type.bodyStrong,
    fontSize: 19,
  },
  sectionCopy: {
    ...type.small,
    marginTop: 1,
  },
  moodGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  moodCard: {
    width: '48%',
    minHeight: 112,
    borderRadius: 23,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    justifyContent: 'space-between',
  },
  moodIcon: {
    width: 42,
    height: 42,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moodLabel: {
    ...type.bodyStrong,
    marginTop: 13,
  },
  needWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginBottom: 20,
  },
  needChip: {
    minHeight: 48,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  needText: {
    ...type.small,
    fontWeight: '700',
  },
  boundaryList: {
    gap: 9,
    marginBottom: 20,
  },
  boundaryCard: {
    minHeight: 57,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  boundaryText: {
    ...type.small,
    flex: 1,
    fontWeight: '700',
  },
  urgencyRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  urgencyButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  urgencyText: {
    ...type.tiny,
    fontSize: 10,
    textAlign: 'center',
  },
  noteCard: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 13,
  },
  noteLabel: {
    ...type.bodyStrong,
    marginBottom: 10,
  },
  noteInput: {
    minHeight: 105,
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
    ...type.body,
    lineHeight: 23,
  },
  shareButton: {
    minHeight: 60,
    borderRadius: 20,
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
  disclaimer: {
    ...type.tiny,
    textAlign: 'center',
    lineHeight: 17,
    paddingHorizontal: 22,
    marginTop: 15,
  },
});
