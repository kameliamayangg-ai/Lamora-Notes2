import { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT, useLocale } from '../lib/i18n';
import { usePremium, isOverLimit, showLimitAlert } from '../lib/premium';
import {
  fetchHabitsWithWeekStatus,
  toggleHabitLog,
  computeStreak,
  WEEKDAY_LABELS,
} from '../lib/habits';

function toDateString(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function HabitsScreen({ onNavigate }) {
  const T = useTheme();
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [habits, setHabits] = useState([]);
  const [streaks, setStreaks] = useState({});
  const [loading, setLoading] = useState(true);
  const locale = useLocale();
  const { isPremium } = usePremium();
  const todayStr = toDateString(new Date());
  const todayIndex = (new Date().getDay() + 6) % 7; // 0 = Senin

  const loadHabits = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const list = await fetchHabitsWithWeekStatus(user.id);
    setHabits(list);
    setLoading(false);

    const streakEntries = await Promise.all(
      list.map(async (h) => [h.id, await computeStreak(h.id)])
    );
    setStreaks(Object.fromEntries(streakEntries));
  }, []);

  useEffect(() => {
    loadHabits();
  }, [loadHabits]);

  async function handleToggleDay(habit, dayIndex) {
    const dateStr = habit.weekDates[dayIndex];
    if (dateStr > todayStr) return; // tidak bisa centang hari depan

    // Update optimis di UI
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habit.id) return h;
        const nextStatus = [...h.weekStatus];
        nextStatus[dayIndex] = !nextStatus[dayIndex];
        return { ...h, weekStatus: nextStatus };
      })
    );

    await toggleHabitLog(habit.id, dateStr);
    const newStreak = await computeStreak(habit.id);
    setStreaks((prev) => ({ ...prev, [habit.id]: newStreak }));
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate && onNavigate('Home')} activeOpacity={0.7} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('habits.title')}</Text>
        <TouchableOpacity
          style={styles.addButton}
          activeOpacity={0.8}
          onPress={() => {
            if (isOverLimit(isPremium, 'habits', habits.length)) {
              showLimitAlert({
                key: 'habits',
                locale,
                onUpgrade: () => onNavigate && onNavigate('SettingsSubscription'),
              });
              return;
            }
            onNavigate && onNavigate('CreateHabit');
          }}
        >
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.greetingTitle}>{t('habits.greeting')}</Text>
        <Text style={styles.greetingSubtitle}>{t('habits.greetingSub')}</Text>

        {!loading && habits.length === 0 && (
          <View style={styles.emptyState}>
            <Ionicons name="sparkles-outline" size={48} color={T.border} />
            <Text style={styles.emptyText}>{t('habits.empty')}</Text>
          </View>
        )}

        {habits.map((habit) => {
          const doneCount = habit.weekStatus.filter(Boolean).length;
          const progress = Math.round((doneCount / 7) * 100);

          return (
            <TouchableOpacity
              key={habit.id}
              style={styles.habitCard}
              activeOpacity={0.85}
              onPress={() => onNavigate && onNavigate('HabitsDetail', { habitId: habit.id })}
            >
              <View style={styles.habitTopRow}>
                <View style={styles.habitIconWrapper}>
                  <Ionicons name={habit.icon || 'sparkles-outline'} size={20} color={T.primary} />
                </View>
                <Text style={styles.habitTitle}>{habit.title}</Text>
                <View style={styles.streakBadge}>
                  <Text style={styles.streakText}>{t('habits.streak', { n: streaks[habit.id] ?? 0 })}</Text>
                </View>
              </View>

              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progress}%` }]} />
              </View>

              <View style={styles.dayRow}>
                {WEEKDAY_LABELS.map((label, idx) => {
                  const isDone = habit.weekStatus[idx];
                  const isToday = idx === todayIndex;
                  const isFuture = habit.weekDates[idx] > todayStr;
                  return (
                    <TouchableOpacity
                      key={idx}
                      style={[
                        styles.dayCircle,
                        isDone && styles.dayCircleDone,
                        isToday && styles.dayCircleToday,
                        isFuture && { opacity: 0.3 }
                      ]}
                      activeOpacity={0.7}
                      disabled={isFuture}
                      onPress={() => handleToggleDay(habit, idx)}
                    >
                      <Text style={[styles.dayCircleText, isDone && styles.dayCircleTextDone]}>
                        {t('weekdayShort.' + idx)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: T.bgSubtle },
  headerTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.card,
  },

  container: { paddingHorizontal: 20, paddingBottom: 40 },
  greetingTitle: { fontSize: T.fs(22), fontWeight: '800', color: T.textPrimary, marginTop: 8 },
  greetingSubtitle: { fontSize: T.fs(14), color: T.textSecondary, marginTop: 4, marginBottom: 24 },

  emptyState: { alignItems: 'center', paddingVertical: 40, gap: 12 },
  emptyText: { fontSize: T.fs(14), color: T.textSecondary, textAlign: 'center' },

  habitCard: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  habitTopRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  habitIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: T.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  habitTitle: { flex: 1, fontSize: T.fs(16), fontWeight: '700', color: T.textPrimary },
  streakBadge: { backgroundColor: T.warningSoft, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 4 },
  streakText: { fontSize: T.fs(12), fontWeight: '700', color: T.warning },

  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: T.bgSubtle,
    overflow: 'hidden',
    marginBottom: 16,
  },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: T.primary },

  dayRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: T.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  dayCircleDone: { backgroundColor: T.primary, ...SHADOW.card },
  dayCircleToday: { borderColor: T.primary },
  dayCircleText: { fontSize: T.fs(12), fontWeight: '700', color: T.textMuted },
  dayCircleTextDone: { color: '#fff' },
});