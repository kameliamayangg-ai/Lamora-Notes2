import { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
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
  const insets = useSafeAreaInsets();
  const [habits, setHabits] = useState([]);
  const [streaks, setStreaks] = useState({});
  const [loading, setLoading] = useState(true);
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
        <TouchableOpacity onPress={() => onNavigate && onNavigate('Home')} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={22} color="#3A2E5C" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Kebiasaan</Text>
        <TouchableOpacity
          style={styles.addButton}
          activeOpacity={0.7}
          onPress={() => onNavigate && onNavigate('CreateHabit')}
        >
          <Ionicons name="add" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.greetingTitle}>Halo, Belajar Apa Hari Ini?</Text>
        <Text style={styles.greetingSubtitle}>Pantau konsistensi belajarmu di Lamora</Text>

        {!loading && habits.length === 0 && (
          <View style={styles.emptyState}>
            <Ionicons name="sparkles-outline" size={28} color="#B3A6D9" />
            <Text style={styles.emptyText}>Belum ada kebiasaan. Tambah yang pertama, yuk!</Text>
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
                  <Ionicons name={habit.icon || 'sparkles-outline'} size={18} color="#8B6FD1" />
                </View>
                <Text style={styles.habitTitle}>{habit.title}</Text>
                <View style={styles.streakBadge}>
                  <Text style={styles.streakText}>🔥 {streaks[habit.id] ?? 0} hari</Text>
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
                      ]}
                      activeOpacity={0.7}
                      disabled={isFuture}
                      onPress={() => handleToggleDay(habit, idx)}
                    >
                      <Text style={[styles.dayCircleText, isDone && styles.dayCircleTextDone]}>
                        {label}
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F3EBFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#3A2E5C' },
  addButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#8B6FD1',
    alignItems: 'center',
    justifyContent: 'center',
  },

  container: { paddingHorizontal: 20, paddingBottom: 30 },
  greetingTitle: { fontSize: 20, fontWeight: '800', color: '#3A2E5C', marginTop: 8 },
  greetingSubtitle: { fontSize: 13, color: '#A794D1', marginTop: 4, marginBottom: 20 },

  emptyState: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  emptyText: { fontSize: 13, color: '#A794D1', textAlign: 'center' },

  habitCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  habitTopRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  habitIconWrapper: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EDE4FA',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  habitTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: '#3A2E5C' },
  streakBadge: { backgroundColor: '#FCEFE3', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  streakText: { fontSize: 11, fontWeight: '700', color: '#B8792F' },

  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#EDE4FA',
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: '#8B6FD1' },

  dayRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F3EBFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  dayCircleDone: { backgroundColor: '#8B6FD1' },
  dayCircleToday: { borderColor: '#8B6FD1' },
  dayCircleText: { fontSize: 11, fontWeight: '700', color: '#B3A6D9' },
  dayCircleTextDone: { color: '#fff' },
});