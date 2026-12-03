import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useLocale } from '../lib/i18n';

/* ------------------------------------------------------------------ */
/* HELPER                                                              */
/* ------------------------------------------------------------------ */
const DAY = 24 * 60 * 60 * 1000;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// 0 = hari ini, 1 = kemarin, ... 13 = 13 hari lalu. Di luar rentang -> -1
function dayIndex(iso, todayStart) {
  const d = startOfDay(new Date(iso));
  const idx = Math.round((todayStart.getTime() - d.getTime()) / DAY);
  return idx >= 0 && idx <= 13 ? idx : -1;
}

function sumWeeks(buckets) {
  let thisWeek = 0;
  let lastWeek = 0;
  buckets.forEach((v, i) => {
    if (i <= 6) thisWeek += v;
    else lastWeek += v;
  });
  return { thisWeek, lastWeek };
}

function Delta({ thisWeek, lastWeek, en }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  if (thisWeek === 0 && lastWeek === 0) return <Text style={styles.deltaNeutral}>—</Text>;
  if (lastWeek === 0) return <Text style={[styles.delta, { color: T.success }]}>{en ? 'New' : 'Baru'}</Text>;
  const pct = Math.round(((thisWeek - lastWeek) / lastWeek) * 100);
  if (pct === 0) return <Text style={styles.deltaNeutral}>0%</Text>;
  const up = pct > 0;
  return (
    <Text style={[styles.delta, { color: up ? T.success : T.danger }]}>
      {up ? '▲' : '▼'} {Math.abs(pct)}%
    </Text>
  );
}

/* ------------------------------------------------------------------ */
/* LAYAR                                                               */
/* ------------------------------------------------------------------ */
export default function WeeklyInsightsScreen({ onBack, onNavigate }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const en = locale === 'en-US';

  const tx = en
    ? {
        title: 'Weekly Insights',
        range: 'Last 7 days vs the 7 days before',
        tasks: 'Tasks done',
        notes: 'New notes',
        study: 'Study time',
        chart: 'Tasks completed per day',
        insights: 'Insights',
        empty: 'Not enough activity yet. Complete a few tasks or write some notes and come back.',
        best: (day, n) => `Your most productive day was ${day} with ${n} task${n === 1 ? '' : 's'} done.`,
        peak: (a, b) => `You are most active around ${a}–${b}. Put your hardest work in that window.`,
        overdue: (n) => `${n} task${n === 1 ? ' is' : 's are'} overdue. Pick one to finish first.`,
        better: 'You finished more tasks than last week. Keep the rhythm.',
        worse: 'You finished fewer tasks than last week. Try planning 3 priorities each morning.',
        none: 'No tasks completed this week yet. Start with one small task today.',
        unitH: 'h',
        unitM: 'm',
        loadError: 'Could not load some data',
      }
    : {
        title: 'Wawasan Mingguan',
        range: '7 hari terakhir dibanding 7 hari sebelumnya',
        tasks: 'Tugas selesai',
        notes: 'Catatan baru',
        study: 'Waktu belajar',
        chart: 'Tugas selesai per hari',
        insights: 'Wawasan',
        empty: 'Aktivitasmu belum cukup. Selesaikan beberapa tugas atau tulis catatan, lalu kembali ke sini.',
        best: (day, n) => `Hari paling produktifmu adalah ${day}, dengan ${n} tugas selesai.`,
        peak: (a, b) => `Kamu paling aktif sekitar jam ${a}–${b}. Taruh pekerjaan tersulit di rentang itu.`,
        overdue: (n) => `${n} tugas sudah lewat tenggat. Pilih satu untuk diselesaikan dulu.`,
        better: 'Tugas yang kamu selesaikan lebih banyak dari minggu lalu. Pertahankan ritmenya.',
        worse: 'Tugas yang kamu selesaikan lebih sedikit dari minggu lalu. Coba rencanakan 3 prioritas tiap pagi.',
        none: 'Belum ada tugas selesai minggu ini. Mulai dari satu tugas kecil hari ini.',
        unitH: 'j',
        unitM: 'm',
        loadError: 'Sebagian data gagal dimuat',
      };

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [warn, setWarn] = useState(false);
  const [tasksDone, setTasksDone] = useState([]); // completed_at
  const [notes, setNotes] = useState([]); // created_at
  const [studies, setStudies] = useState([]); // { started_at, duration_minutes }
  const [overdue, setOverdue] = useState(0);

  const goBack = onBack || (() => onNavigate?.('Home'));

  const load = useCallback(async () => {
    setWarn(false);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    const todayStart = startOfDay(new Date());
    const since = new Date(todayStart.getTime() - 13 * DAY).toISOString();
    const todayStr = `${todayStart.getFullYear()}-${String(todayStart.getMonth() + 1).padStart(2, '0')}-${String(todayStart.getDate()).padStart(2, '0')}`;

    const [t, n, s, o] = await Promise.all([
      supabase
        .from('tasks')
        .select('completed_at')
        .eq('user_id', user.id)
        .eq('is_done', true)
        .not('completed_at', 'is', null)
        .gte('completed_at', since),
      supabase.from('notes').select('created_at').eq('user_id', user.id).gte('created_at', since),
      supabase.from('study_sessions').select('started_at, duration_minutes').eq('user_id', user.id).gte('started_at', since),
      supabase
        .from('tasks')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_done', false)
        .lt('due_date', todayStr),
    ]);

    // tabel study_sessions boleh belum ada: dianggap kosong tanpa peringatan
    if (t.error || n.error || o.error) setWarn(true);
    setTasksDone(t.data || []);
    setNotes(n.data || []);
    setStudies(s.error ? [] : s.data || []);
    setOverdue(o.error ? 0 : o.count || 0);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const todayStart = startOfDay(new Date());
    const taskBuckets = new Array(14).fill(0);
    const noteBuckets = new Array(14).fill(0);
    const studyBuckets = new Array(14).fill(0);
    const hours = new Array(24).fill(0);

    tasksDone.forEach((r) => {
      const i = dayIndex(r.completed_at, todayStart);
      if (i >= 0) {
        taskBuckets[i] += 1;
        if (i <= 6) hours[new Date(r.completed_at).getHours()] += 1;
      }
    });
    notes.forEach((r) => {
      const i = dayIndex(r.created_at, todayStart);
      if (i >= 0) noteBuckets[i] += 1;
    });
    studies.forEach((r) => {
      const i = dayIndex(r.started_at, todayStart);
      if (i >= 0) studyBuckets[i] += r.duration_minutes || 0;
    });

    // 7 hari terakhir, urut dari yang tertua ke hari ini
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(todayStart.getTime() - i * DAY);
      days.push({
        label: d.toLocaleDateString(locale, { weekday: 'short' }),
        full: d.toLocaleDateString(locale, { weekday: 'long' }),
        value: taskBuckets[i],
        isToday: i === 0,
      });
    }

    const tasks = sumWeeks(taskBuckets);
    const total14 = taskBuckets.reduce((a, b) => a + b, 0) + noteBuckets.reduce((a, b) => a + b, 0) + studyBuckets.reduce((a, b) => a + b, 0);

    // jam paling aktif (jendela 2 jam)
    let bestH = -1;
    let bestV = 0;
    for (let h = 0; h < 23; h++) {
      const v = hours[h] + hours[h + 1];
      if (v > bestV) {
        bestV = v;
        bestH = h;
      }
    }

    const bestDay = days.reduce((a, b) => (b.value > a.value ? b : a), days[0]);

    return {
      days,
      tasks,
      notes: sumWeeks(noteBuckets),
      study: sumWeeks(studyBuckets),
      maxDay: Math.max(1, ...days.map((d) => d.value)),
      empty: total14 === 0,
      bestDay: bestDay.value > 0 ? bestDay : null,
      peak: bestH >= 0 && tasks.thisWeek >= 3 ? [bestH, bestH + 2] : null,
    };
  }, [tasksDone, notes, studies, locale]);

  const fmtStudy = (min) => {
    if (!min) return `0${tx.unitM}`;
    if (min < 60) return `${min}${tx.unitM}`;
    return `${Math.round((min / 60) * 10) / 10}${tx.unitH}`;
  };
  const pad = (h) => `${String(h).padStart(2, '0')}:00`;

  const lines = [];
  if (!stats.empty) {
    if (stats.tasks.thisWeek === 0) lines.push(tx.none);
    else {
      if (stats.bestDay) lines.push(tx.best(stats.bestDay.full, stats.bestDay.value));
      if (stats.peak) lines.push(tx.peak(pad(stats.peak[0]), pad(stats.peak[1])));
      if (stats.tasks.lastWeek > 0) {
        if (stats.tasks.thisWeek > stats.tasks.lastWeek) lines.push(tx.better);
        else if (stats.tasks.thisWeek < stats.tasks.lastWeek) lines.push(tx.worse);
      }
    }
    if (overdue > 0) lines.push(tx.overdue(overdue));
  }

  function StatCard({ label, value, week, icon }) {
    return (
      <View style={styles.statCard}>
        <View style={styles.statTop}>
          <Ionicons name={icon} size={18} color={T.primary} />
          <Delta thisWeek={week.thisWeek} lastWeek={week.lastWeek} en={en} />
        </View>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} activeOpacity={0.7} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{tx.title}</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={T.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + 32 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={T.primary}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
            />
          }
        >
          <Text style={styles.range}>{tx.range}</Text>
          {warn && <Text style={styles.warn}>{tx.loadError}</Text>}

          <View style={styles.grid}>
            <StatCard label={tx.tasks} value={stats.tasks.thisWeek} week={stats.tasks} icon="checkmark-circle-outline" />
            <StatCard label={tx.notes} value={stats.notes.thisWeek} week={stats.notes} icon="document-text-outline" />
            <StatCard label={tx.study} value={fmtStudy(stats.study.thisWeek)} week={stats.study} icon="book-outline" />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{tx.chart}</Text>
            <View style={styles.chartRow}>
              {stats.days.map((d, i) => (
                <View key={i} style={styles.barCol}>
                  <Text style={styles.barValue}>{d.value > 0 ? d.value : ''}</Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height: `${(d.value / stats.maxDay) * 100}%`,
                          backgroundColor: d.isToday ? T.primary : T.primary + '88',
                          minHeight: d.value > 0 ? 6 : 0,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.barLabel, d.isToday && { color: T.primary, fontWeight: '800' }]}>{d.label}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.insightCard}>
            <View style={styles.insightHead}>
              <Ionicons name="sparkles" size={18} color={T.primary} />
              <Text style={styles.cardTitle}>{tx.insights}</Text>
            </View>
            {stats.empty ? (
              <Text style={styles.insightText}>{tx.empty}</Text>
            ) : (
              lines.map((l, i) => (
                <View key={i} style={styles.insightRow}>
                  <Text style={styles.bullet}>•</Text>
                  <Text style={styles.insightText}>{l}</Text>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: T.bgSubtle },
  headerTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },

  container: { paddingHorizontal: 20 },
  range: { fontSize: T.fs(13), color: T.textSecondary, marginBottom: 14 },
  warn: { fontSize: T.fs(12), color: T.danger, marginBottom: 10 },

  grid: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  statCard: {
    flex: 1,
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  statTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  statValue: { fontSize: T.fs(24), fontWeight: '800', color: T.textPrimary },
  statLabel: { fontSize: T.fs(11), color: T.textSecondary, marginTop: 2 },
  delta: { fontSize: T.fs(11), fontWeight: '800' },
  deltaNeutral: { fontSize: T.fs(11), fontWeight: '700', color: T.textMuted },

  card: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  cardTitle: { fontSize: T.fs(15), fontWeight: '800', color: T.textPrimary },
  chartRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, height: 150 },
  barCol: { flex: 1, alignItems: 'center' },
  barValue: { fontSize: T.fs(11), color: T.textSecondary, height: 16, fontWeight: '700' },
  barTrack: { flex: 1, width: 18, justifyContent: 'flex-end', backgroundColor: T.bgSubtle, borderRadius: 9, overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 9 },
  barLabel: { fontSize: T.fs(11), color: T.textMuted, marginTop: 6, fontWeight: '600' },

  insightCard: { backgroundColor: T.primarySoft, borderRadius: RADIUS.lg, padding: 18 },
  insightHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  insightRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  bullet: { color: T.primary, fontWeight: '800', fontSize: T.fs(14) },
  insightText: { flex: 1, fontSize: T.fs(13), lineHeight: T.fs(20), color: T.textSecondary },
});