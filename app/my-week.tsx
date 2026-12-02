import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Header } from '@/components/layout/Header';
import { Screen } from '@/components/layout/Screen';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { type } from '@/constants/typography';
import { useAppTheme } from '@/context/AppThemeContext';
import { supabase } from '@/lib/supabase';
import {
  getGuestAppointments,
  getGuestMedications,
  isGuestMode,
} from '@/services/guest';

type Appointment = {
  id: string;
  title?: string | null;
  type?: string | null;
  date?: string | null;
  appointment_date?: string | null;
  time?: string | null;
  appointment_time?: string | null;
  clinic?: string | null;
  clinic_name?: string | null;
  location?: string | null;
  status?: string | null;
};

type Medication = {
  id: string;
  name: string;
  dosage?: string | null;
  frequency?: string | null;
  time?: string | null;
  taken?: boolean | null;
};

type CareItem = {
  id: string;
  title: string;
  category: string;
  dueDate: string;
  completed: boolean;
};

type DoctorQuestion = {
  id: string;
  text: string;
  answered: boolean;
  priority?: boolean;
};

type WeekDay = {
  key: string;
  shortDay: string;
  dayNumber: string;
  month: string;
  isToday: boolean;
};

function dateKey(date: Date) {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return year + '-' + month + '-' + day;
}

function buildWeek(): WeekDay[] {
  const today = new Date();

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() + index);

    return {
      key: dateKey(date),
      shortDay: date.toLocaleDateString('en-US', {
        weekday: 'short',
      }),
      dayNumber: String(date.getDate()),
      month: date.toLocaleDateString('en-US', {
        month: 'short',
      }),
      isToday: index === 0,
    };
  });
}

function appointmentDate(item: Appointment) {
  return item.appointment_date || item.date || '';
}

function appointmentTime(item: Appointment) {
  return item.appointment_time || item.time || 'Time not set';
}

function appointmentTitle(item: Appointment) {
  return item.title || item.type || 'Prenatal appointment';
}

function formatFullDate(value: string) {
  const date = new Date(value + 'T12:00:00');

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

function safelyParseList<T>(value: string | null): T[] {
  try {
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function MyWeekScreen() {
  const { palette } = useAppTheme();

  const week = useMemo(buildWeek, []);
  const [selectedDate, setSelectedDate] = useState(week[0].key);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [careItems, setCareItems] = useState<CareItem[]>([]);
  const [questions, setQuestions] = useState<DoctorQuestion[]>([]);
  const [loading, setLoading] = useState(true);

  const loadWeek = useCallback(async () => {
    setLoading(true);

    try {
      const [careRaw, questionRaw] = await Promise.all([
        AsyncStorage.getItem('preggy:care-schedule'),
        AsyncStorage.getItem('preggy:doctor-questions'),
      ]);

      setCareItems(safelyParseList<CareItem>(careRaw));
      setQuestions(safelyParseList<DoctorQuestion>(questionRaw));

      if (await isGuestMode()) {
        const [guestAppointments, guestMedications] =
          await Promise.all([
            getGuestAppointments(),
            getGuestMedications(),
          ]);

        setAppointments(guestAppointments as Appointment[]);
        setMedications(guestMedications as Medication[]);
        return;
      }

      const { data: sessionData } =
        await supabase.auth.getSession();
      const userId = sessionData.session?.user?.id;

      if (!userId) {
        setAppointments([]);
        setMedications([]);
        return;
      }

      const endDate = week[week.length - 1].key;

      const [appointmentResult, medicationResult] =
        await Promise.all([
          supabase
            .from('appointments')
            .select('*')
            .eq('user_id', userId)
            .neq('status', 'Cancelled')
            .or(
              'appointment_date.gte.' +
                week[0].key +
                ',date.gte.' +
                week[0].key
            ),
          supabase
            .from('medications')
            .select('*')
            .eq('user_id', userId),
        ]);

      if (!appointmentResult.error) {
        const relevant = (
          (appointmentResult.data ?? []) as Appointment[]
        ).filter((item) => {
          const value = appointmentDate(item);
          return value >= week[0].key && value <= endDate;
        });

        setAppointments(relevant);
      }

      if (!medicationResult.error) {
        setMedications(
          (medicationResult.data ?? []) as Medication[]
        );
      }
    } catch (error) {
      console.log('My Week load error:', error);
    } finally {
      setLoading(false);
    }
  }, [week]);

  useFocusEffect(
    useCallback(() => {
      void loadWeek();
    }, [loadWeek])
  );

  const selectedAppointments = appointments.filter(
    (item) =>
      appointmentDate(item) === selectedDate &&
      item.status?.toLowerCase() !== 'cancelled'
  );

  const selectedCare = careItems.filter(
    (item) =>
      item.dueDate === selectedDate && !item.completed
  );

  const openQuestions = questions
    .filter((item) => !item.answered)
    .sort((first, second) =>
      Number(Boolean(second.priority)) -
      Number(Boolean(first.priority))
    );

  const upcomingAppointments = appointments.filter(
    (item) =>
      appointmentDate(item) >= week[0].key &&
      item.status?.toLowerCase() !== 'cancelled'
  ).length;

  const upcomingCare = careItems.filter(
    (item) =>
      !item.completed &&
      item.dueDate >= week[0].key &&
      item.dueDate <= week[week.length - 1].key
  ).length;

  const totalPlans =
    upcomingAppointments +
    upcomingCare +
    medications.length +
    openQuestions.length;

  const selectedDay =
    week.find((day) => day.key === selectedDate) ?? week[0];

  return (
    <Screen bottomSpace={80}>
      <Header title="My Week" back />

      <View
        style={[
          styles.hero,
          { backgroundColor: palette.accent },
        ]}
      >
        <View style={styles.heroTop}>
          <View style={styles.heroIcon}>
            <Ionicons
              name="calendar-clear-outline"
              size={31}
              color={palette.onAccent}
            />
          </View>

          <View
            style={[
              styles.planBadge,
              { backgroundColor: palette.onAccent },
            ]}
          >
            <Text
              style={[
                styles.planValue,
                { color: palette.accent },
              ]}
            >
              {totalPlans}
            </Text>
            <Text
              style={[
                styles.planLabel,
                { color: palette.accent },
              ]}
            >
              items
            </Text>
          </View>
        </View>

        <Text
          style={[
            styles.heroTitle,
            { color: palette.onAccent },
          ]}
        >
          Everything important, one week at a time.
        </Text>

        <Text
          style={[
            styles.heroCopy,
            { color: palette.onAccent },
          ]}
        >
          Appointments, medication, care checks and questions in one calm plan.
        </Text>

        <View style={styles.heroStats}>
          <View style={styles.heroStat}>
            <Text
              style={[
                styles.heroStatValue,
                { color: palette.onAccent },
              ]}
            >
              {upcomingAppointments}
            </Text>
            <Text
              style={[
                styles.heroStatLabel,
                { color: palette.onAccent },
              ]}
            >
              visits
            </Text>
          </View>

          <View style={styles.heroDivider} />

          <View style={styles.heroStat}>
            <Text
              style={[
                styles.heroStatValue,
                { color: palette.onAccent },
              ]}
            >
              {upcomingCare}
            </Text>
            <Text
              style={[
                styles.heroStatLabel,
                { color: palette.onAccent },
              ]}
            >
              care checks
            </Text>
          </View>

          <View style={styles.heroDivider} />

          <View style={styles.heroStat}>
            <Text
              style={[
                styles.heroStatValue,
                { color: palette.onAccent },
              ]}
            >
              {openQuestions.length}
            </Text>
            <Text
              style={[
                styles.heroStatLabel,
                { color: palette.onAccent },
              ]}
            >
              questions
            </Text>
          </View>
        </View>
      </View>

      <Text style={[styles.kicker, { color: palette.accent }]}>
        NEXT SEVEN DAYS
      </Text>
      <Text style={[styles.sectionTitle, { color: palette.ink }]}>
        Choose a day
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.calendar}
      >
        {week.map((day) => {
          const selected = day.key === selectedDate;

          return (
            <AnimatedPressable
              key={day.key}
              onPress={() => setSelectedDate(day.key)}
              style={[
                styles.dayCard,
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
                  styles.dayName,
                  {
                    color: selected
                      ? palette.onAccent
                      : palette.text,
                  },
                ]}
              >
                {day.isToday ? 'Today' : day.shortDay}
              </Text>

              <Text
                style={[
                  styles.dayNumber,
                  {
                    color: selected
                      ? palette.onAccent
                      : palette.ink,
                  },
                ]}
              >
                {day.dayNumber}
              </Text>

              <Text
                style={[
                  styles.dayMonth,
                  {
                    color: selected
                      ? palette.onAccent
                      : palette.muted,
                  },
                ]}
              >
                {day.month}
              </Text>
            </AnimatedPressable>
          );
        })}
      </ScrollView>

      <View
        style={[
          styles.dayPlan,
          {
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
      >
        <View style={styles.sectionHeader}>
          <View>
            <Text style={[styles.kicker, { color: palette.accent }]}>
              {selectedDay.isToday ? 'TODAY' : selectedDay.shortDay.toUpperCase()}
            </Text>
            <Text
              style={[
                styles.dayPlanTitle,
                { color: palette.ink },
              ]}
            >
              {formatFullDate(selectedDate)}
            </Text>
          </View>

          {loading ? (
            <ActivityIndicator color={palette.accent} />
          ) : (
            <View
              style={[
                styles.smallBadge,
                { backgroundColor: palette.accentSoft },
              ]}
            >
              <Text
                style={[
                  styles.smallBadgeText,
                  { color: palette.accent },
                ]}
              >
                {selectedAppointments.length +
                  selectedCare.length +
                  medications.length}
              </Text>
            </View>
          )}
        </View>

        {selectedAppointments.map((item) => (
          <AnimatedPressable
            key={'appointment-' + item.id}
            onPress={() =>
              router.push('/(tabs)/appointments' as never)
            }
            style={[
              styles.planItem,
              {
                backgroundColor: palette.canvas,
                borderColor: palette.line,
              },
            ]}
          >
            <View
              style={[
                styles.planIcon,
                { backgroundColor: palette.accentSoft },
              ]}
            >
              <Ionicons
                name="calendar-outline"
                size={21}
                color={palette.accent}
              />
            </View>

            <View style={styles.planCopy}>
              <Text
                style={[
                  styles.planTitle,
                  { color: palette.ink },
                ]}
              >
                {appointmentTitle(item)}
              </Text>
              <Text
                style={[
                  styles.planDetail,
                  { color: palette.text },
                ]}
              >
                {appointmentTime(item)}
                {item.clinic_name || item.location || item.clinic
                  ? ' · ' +
                    String(
                      item.clinic_name ||
                        item.location ||
                        item.clinic
                    )
                  : ''}
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={19}
              color={palette.muted}
            />
          </AnimatedPressable>
        ))}

        {selectedCare.map((item) => (
          <AnimatedPressable
            key={'care-' + item.id}
            onPress={() => router.push('/care-schedule' as never)}
            style={[
              styles.planItem,
              {
                backgroundColor: palette.canvas,
                borderColor: palette.line,
              },
            ]}
          >
            <View
              style={[
                styles.planIcon,
                { backgroundColor: palette.accentSoft },
              ]}
            >
              <Ionicons
                name="medkit-outline"
                size={21}
                color={palette.accent}
              />
            </View>

            <View style={styles.planCopy}>
              <Text
                style={[
                  styles.planTitle,
                  { color: palette.ink },
                ]}
              >
                {item.title}
              </Text>
              <Text
                style={[
                  styles.planDetail,
                  { color: palette.text },
                ]}
              >
                {item.category}
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={19}
              color={palette.muted}
            />
          </AnimatedPressable>
        ))}

        {medications.length > 0 ? (
          <AnimatedPressable
            onPress={() => router.push('/medication' as never)}
            style={[
              styles.planItem,
              {
                backgroundColor: palette.canvas,
                borderColor: palette.line,
              },
            ]}
          >
            <View
              style={[
                styles.planIcon,
                { backgroundColor: palette.accentSoft },
              ]}
            >
              <Ionicons
                name="medical-outline"
                size={21}
                color={palette.accent}
              />
            </View>

            <View style={styles.planCopy}>
              <Text
                style={[
                  styles.planTitle,
                  { color: palette.ink },
                ]}
              >
                Medication routine
              </Text>
              <Text
                style={[
                  styles.planDetail,
                  { color: palette.text },
                ]}
              >
                {medications.length} item
                {medications.length === 1 ? '' : 's'} to review
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={19}
              color={palette.muted}
            />
          </AnimatedPressable>
        ) : null}

        {!loading &&
        !selectedAppointments.length &&
        !selectedCare.length &&
        !medications.length ? (
          <View style={styles.emptyDay}>
            <View
              style={[
                styles.emptyIcon,
                { backgroundColor: palette.accentSoft },
              ]}
            >
              <Ionicons
                name="leaf-outline"
                size={26}
                color={palette.accent}
              />
            </View>

            <Text
              style={[
                styles.emptyTitle,
                { color: palette.ink },
              ]}
            >
              A gentle open day
            </Text>
            <Text
              style={[
                styles.emptyCopy,
                { color: palette.text },
              ]}
            >
              Nothing scheduled yet. Leave space for rest or add something important.
            </Text>
          </View>
        ) : null}
      </View>

      <View
        style={[
          styles.questionCard,
          {
            backgroundColor: palette.accentSoft,
            borderColor: palette.line,
          },
        ]}
      >
        <View style={styles.sectionHeader}>
          <View>
            <Text style={[styles.kicker, { color: palette.accent }]}>
              NEXT VISIT
            </Text>
            <Text
              style={[
                styles.questionTitle,
                { color: palette.ink },
              ]}
            >
              Questions to remember
            </Text>
          </View>

          <AnimatedPressable
            onPress={() => router.push('/doctor-questions' as never)}
            style={[
              styles.addQuestionButton,
              { backgroundColor: palette.accent },
            ]}
          >
            <Ionicons
              name="add"
              size={20}
              color={palette.onAccent}
            />
          </AnimatedPressable>
        </View>

        {openQuestions.slice(0, 3).map((question) => (
          <View
            key={question.id}
            style={[
              styles.questionRow,
              { borderTopColor: palette.line },
            ]}
          >
            <Ionicons
              name={question.priority ? 'star' : 'help-circle-outline'}
              size={19}
              color={palette.accent}
            />
            <Text
              style={[
                styles.questionText,
                { color: palette.text },
              ]}
            >
              {question.text}
            </Text>
          </View>
        ))}

        {!openQuestions.length ? (
          <Text
            style={[
              styles.noQuestions,
              { color: palette.text },
            ]}
          >
            No questions saved. Add one before your next appointment.
          </Text>
        ) : null}
      </View>

      <Text style={[styles.quickTitle, { color: palette.ink }]}>
        Plan something
      </Text>

      <View style={styles.quickGrid}>
        {[
          {
            title: 'Appointment',
            icon: 'calendar-outline' as const,
            route: '/appointment/add',
          },
          {
            title: 'Medication',
            icon: 'medical-outline' as const,
            route: '/medication/add',
          },
          {
            title: 'Care schedule',
            icon: 'clipboard-outline' as const,
            route: '/care-schedule',
          },
          {
            title: 'Daily plan',
            icon: 'list-circle-outline' as const,
            route: '/daily-plan',
          },
        ].map((item) => (
          <AnimatedPressable
            key={item.title}
            onPress={() => router.push(item.route as never)}
            style={[
              styles.quickCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.line,
              },
            ]}
          >
            <View
              style={[
                styles.quickIcon,
                { backgroundColor: palette.accentSoft },
              ]}
            >
              <Ionicons
                name={item.icon}
                size={22}
                color={palette.accent}
              />
            </View>

            <Text
              style={[
                styles.quickCardText,
                { color: palette.ink },
              ]}
            >
              {item.title}
            </Text>
          </AnimatedPressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: 34,
    padding: 23,
    marginTop: 12,
    marginBottom: 21,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  heroIcon: {
    width: 63,
    height: 63,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  planBadge: {
    minWidth: 67,
    height: 59,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planValue: {
    ...type.title,
    fontSize: 22,
    lineHeight: 23,
  },
  planLabel: {
    ...type.tiny,
  },
  heroTitle: {
    ...type.hero,
    fontSize: 33,
    lineHeight: 39,
  },
  heroCopy: {
    ...type.body,
    lineHeight: 23,
    marginTop: 9,
    opacity: 0.88,
  },
  heroStats: {
    flexDirection: 'row',
    marginTop: 23,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.13)',
    paddingVertical: 13,
  },
  heroStat: {
    flex: 1,
    alignItems: 'center',
  },
  heroStatValue: {
    ...type.title,
    fontSize: 20,
  },
  heroStatLabel: {
    ...type.tiny,
    opacity: 0.86,
  },
  heroDivider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  kicker: {
    ...type.tiny,
    letterSpacing: 1.1,
  },
  sectionTitle: {
    ...type.title,
    fontSize: 23,
    marginTop: 3,
  },
  calendar: {
    gap: 9,
    paddingTop: 14,
    paddingBottom: 18,
  },
  dayCard: {
    width: 70,
    minHeight: 94,
    borderWidth: 1,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayName: {
    ...type.tiny,
  },
  dayNumber: {
    ...type.title,
    fontSize: 25,
    marginVertical: 4,
  },
  dayMonth: {
    ...type.tiny,
  },
  dayPlan: {
    borderWidth: 1,
    borderRadius: 28,
    padding: 18,
    marginBottom: 15,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dayPlanTitle: {
    ...type.title,
    fontSize: 21,
    marginTop: 3,
  },
  smallBadge: {
    width: 42,
    height: 42,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBadgeText: {
    ...type.bodyStrong,
  },
  planItem: {
    minHeight: 72,
    borderWidth: 1,
    borderRadius: 20,
    padding: 11,
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  planIcon: {
    width: 43,
    height: 43,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planCopy: {
    flex: 1,
    marginHorizontal: 11,
  },
  planTitle: {
    ...type.bodyStrong,
  },
  planDetail: {
    ...type.small,
    marginTop: 3,
  },
  emptyDay: {
    minHeight: 190,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    ...type.bodyStrong,
    fontSize: 18,
    marginTop: 12,
  },
  emptyCopy: {
    ...type.small,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 5,
  },
  questionCard: {
    borderWidth: 1,
    borderRadius: 27,
    padding: 18,
    marginBottom: 21,
  },
  questionTitle: {
    ...type.title,
    fontSize: 21,
    marginTop: 3,
  },
  addQuestionButton: {
    width: 43,
    height: 43,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questionRow: {
    minHeight: 55,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 12,
    paddingTop: 12,
  },
  questionText: {
    ...type.small,
    flex: 1,
  },
  noQuestions: {
    ...type.small,
    lineHeight: 19,
    marginTop: 15,
  },
  quickTitle: {
    ...type.title,
    fontSize: 23,
    marginBottom: 12,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickCard: {
    width: '48%',
    minHeight: 106,
    borderWidth: 1,
    borderRadius: 23,
    padding: 14,
  },
  quickIcon: {
    width: 42,
    height: 42,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  quickCardText: {
    ...type.bodyStrong,
  },
});
