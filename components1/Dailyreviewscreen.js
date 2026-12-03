import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg'; // npx expo install react-native-svg
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { COLORS, RADIUS, SHADOW } from '../lib/theme';

/* ------------------------------------------------------------------ */
/* KONFIGURASI — sesuaikan jika nama kolom tabel `tasks` kamu berbeda  */
/* ------------------------------------------------------------------ */
const TASKS = {
  table: 'tasks',
  title: 'title',
  doneFlag: 'is_done', // boolean: tugas sudah selesai
  doneAt: 'completed_at', // timestamptz: kapan selesai (diisi trigger, lihat SQL)
};

// Target harian untuk menghitung Skor Produktivitas
const GOALS = { tasks: 5, notes: 3, studyMin: 180 };

const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/* ------------------------------------------------------------------ */
/* HELPER                                                              */
/* ------------------------------------------------------------------ */

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const isToday = (iso) => {
  const t = new Date(iso);
  const n = new Date();
  return t.getFullYear() === n.getFullYear() && t.getMonth() === n.getMonth() && t.getDate() === n.getDate();
};

function formatStudy(min) {
  if (!min) return '0j';
  if (min < 60) return `${min}m`;
  return `${Math.round((min / 60) * 10) / 10}j`;
}

function calcScore({ tasks, notes, studyMin }) {
  const t = Math.min(tasks / GOALS.tasks, 1) * 40;
  const n = Math.min(notes / GOALS.notes, 1) * 20;
  const s = Math.min(studyMin / GOALS.studyMin, 1) * 40;
  return Math.round(t + n + s);
}

function heroMessage(score) {
  if (score >= 70) return 'Hari yang produktif!';
  if (score >= 40) return 'Lumayan, terus semangat!';
  return 'Besok pasti lebih baik.';
}

// Saran besok berdasarkan pola 14 hari terakhir (jam paling aktif)
function buildSuggestion({ history, studies, todayDone, studyMin }) {
  const buckets = new Array(24).fill(0);
  history.forEach((t) => {
    buckets[new Date(t[TASKS.doneAt]).getHours()] += 1;
  });
  studies.forEach((s) => {
    buckets[new Date(s.started_at).getHours()] += Math.max(1, Math.round(s.duration_minutes / 30));
  });
  const total = buckets.reduce((a, b) => a + b, 0);

  if (total >= 4) {
    let best = -1;
    let bestH = 0;
    for (let h = 0; h < 23; h++) {
      const v = buckets[h] + buckets[h + 1];
      if (v > best) {
        best = v;
        bestH = h;
      }
    }
    const f = (h) => `${String(h).padStart(2, '0')}:00`;
    return `Kamu paling aktif di jam ${f(bestH)}-${f(bestH + 2)}. Jadwalkan tugas yang paling berat di jam itu.`;
  }
  if (todayDone === 0) return 'Mulai dari satu tugas kecil besok pagi, momentum akan ikut datang.';
  if (studyMin < 60) return 'Sisihkan satu sesi belajar singkat besok, 25 menit pun sudah cukup.';
  return 'Pertahankan ritme hari ini. Pilih 3 tugas prioritas sebelum tidur supaya besok langsung jalan.';
}

/* ------------------------------------------------------------------ */
/* KOMPONEN KECIL                                                      */
/* ------------------------------------------------------------------ */

function ScoreRing({ score, size = 30, stroke = 5 }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={COLORS.primarySoft} strokeWidth={stroke} fill="none" />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={COLORS.primary}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${c * (score / 100)} ${c}`}
      />
    </Svg>
  );
}

function StatCard({ value, label, icon }) {
  return (
    <View style={styles.statCard}>
      <View style={styles.statValueRow}>
        {icon}
        <Text style={styles.statValue}>{value}</Text>
      </View>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* LAYAR                                                               */
/* ------------------------------------------------------------------ */

export default function DailyReviewScreen({ onBack, onNavigate }) {
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [history, setHistory] = useState([]); // tugas selesai 14 hari terakhir
  const [studies, setStudies] = useState([]); // sesi belajar 14 hari terakhir
  const [notesToday, setNotesToday] = useState(0);

  const load = useCallback(async () => {
    setError(null);
    const { data: u } = await supabase.auth.getUser();
    const uid = u?.user?.id;
    if (!uid) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const todayStart = startOfDay(new Date());
    const tomorrowStart = addDays(todayStart, 1);
    const since = addDays(todayStart, -14).toISOString();

    const [tasksRes, notesRes, studyRes] = await Promise.all([
      supabase
        .from(TASKS.table)
        .select(`id, ${TASKS.title}, ${TASKS.doneAt}`)
        .eq('user_id', uid)
        .eq(TASKS.doneFlag, true)
        .not(TASKS.doneAt, 'is', null)
        .gte(TASKS.doneAt, since)
        .order(TASKS.doneAt, { ascending: false }),
      supabase
        .from('notes')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', uid)
        .gte('created_at', todayStart.toISOString())
        .lt('created_at', tomorrowStart.toISOString()),
      supabase
        .from('study_sessions')
        .select('started_at, duration_minutes')
        .eq('user_id', uid)
        .gte('started_at', since),
    ]);

    if (tasksRes.error) setError(`Gagal memuat tugas: ${tasksRes.error.message}`);
    setHistory(tasksRes.data || []);
    setNotesToday(notesRes.error ? 0 : notesRes.count || 0);
    setStudies(studyRes.error ? [] : studyRes.data || []); // tabel belum ada -> dianggap 0

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const doneToday = history.filter((t) => isToday(t[TASKS.doneAt]));
    const studyMin = studies.filter((s) => isToday(s.started_at)).reduce((sum, s) => sum + (s.duration_minutes || 0), 0);
    const score = calcScore({ tasks: doneToday.length, notes: notesToday, studyMin });
    return {
      doneToday,
      studyMin,
      score,
      suggestion: buildSuggestion({ history, studies, todayDone: doneToday.length, studyMin }),
    };
  }, [history, studies, notesToday]);

  const now = new Date();
  const dateLabel = `${DAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`;
  const goBack = onBack || (() => onNavigate?.('Home'));

  return (
    <View style={styles.screen}>
      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={goBack} style={styles.backButton} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={22} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} pointerEvents="none">Ringkasan Malam Ini</Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={COLORS.primary}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
            />
          }
        >
          {/* HERO */}
          <View style={styles.hero}>
            <View style={styles.heroBlobA} />
            <View style={styles.heroBlobB} />
            <View style={styles.heroLeft}>
              <Ionicons name="moon-outline" size={40} color="#fff" />
              <Ionicons name="star" size={10} color="#FFE8A3" style={styles.starA} />
              <Ionicons name="star" size={7} color="#FFE8A3" style={styles.starB} />
            </View>
            <View style={styles.heroRight}>
              <Text style={styles.heroDate}>{dateLabel}</Text>
              <Text style={styles.heroSub}>{heroMessage(stats.score)}</Text>
            </View>
          </View>

          {error && <Text style={styles.errorText}>{error}</Text>}

          {/* STATISTIK */}
          <View style={styles.grid}>
            <StatCard value={stats.doneToday.length} label="Tugas Selesai" />
            <StatCard value={notesToday} label="Catatan Baru" />
            <StatCard value={formatStudy(stats.studyMin)} label="Jam Belajar" />
            <StatCard value={stats.score} label="Skor Produktivitas" icon={<ScoreRing score={stats.score} />} />
          </View>

          {/* SARAN */}
          <View style={styles.suggestion}>
            <View style={styles.suggestionHeader}>
              <Ionicons name="sparkles" size={20} color={COLORS.primary} />
              <Text style={styles.suggestionTitle}>Saran untuk Besok</Text>
            </View>
            <Text style={styles.suggestionText}>{stats.suggestion}</Text>
          </View>

          {/* TUGAS SELESAI */}
          <Text style={styles.sectionTitle}>Tugas Selesai Hari Ini</Text>
          {stats.doneToday.length === 0 ? (
            <Text style={styles.emptyText}>Belum ada tugas yang selesai hari ini.</Text>
          ) : (
            stats.doneToday.map((t) => (
              <View key={t.id} style={styles.taskRow}>
                <View style={styles.checkCircle}>
                  <Ionicons name="checkmark" size={14} color={COLORS.success} />
                </View>
                <Text style={styles.taskTitle} numberOfLines={2}>{t[TASKS.title]}</Text>
              </View>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* STYLES                                                              */
/* ------------------------------------------------------------------ */

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  header: { paddingHorizontal: 20, paddingBottom: 12, alignItems: 'center', justifyContent: 'center' },
  backButton: {
    position: 'absolute',
    left: 20,
    bottom: 8,
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.card,
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary, paddingVertical: 10 },

  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 60 },

  hero: {
    backgroundColor: COLORS.primary,
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    marginBottom: 16,
  },
  heroBlobA: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.14)',
    top: -70,
    left: -40,
  },
  heroBlobB: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.08)',
    bottom: -60,
    right: 40,
  },
  heroLeft: { width: 56, height: 56, justifyContent: 'center' },
  starA: { position: 'absolute', top: 6, right: 2 },
  starB: { position: 'absolute', top: 24, right: 6 },
  heroRight: { alignItems: 'flex-end', flex: 1 },
  heroDate: { fontSize: 17, fontWeight: '800', color: '#fff' },
  heroSub: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 6 },

  errorText: { fontSize: 13, color: COLORS.danger, marginBottom: 12 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 },
  statCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    paddingVertical: 24,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.card,
  },
  statValueRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statValue: { fontSize: 30, fontWeight: '800', color: COLORS.primary },
  statLabel: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary, marginTop: 10 },

  suggestion: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: 20,
    padding: 18,
    marginBottom: 22,
  },
  suggestionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  suggestionTitle: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  suggestionText: { fontSize: 13, lineHeight: 20, color: COLORS.textSecondary },

  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 12 },
  emptyText: { fontSize: 13, color: COLORS.textMuted },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 10,
    ...SHADOW.card,
  },
  checkCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskTitle: { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
});