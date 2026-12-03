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

const DAY = 24 * 60 * 60 * 1000;
const PAGE_DAYS = 30; // tiap "muat lebih banyak" menambah 30 hari
const MAX_PER_TYPE = 300;

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayKey = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const stripHtml = (html) =>
  (html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

export default function TimelineScreen({ onBack, onNavigate }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const en = locale === 'en-US';

  const tx = en
    ? {
        title: 'Timeline',
        all: 'All',
        notes: 'Notes',
        tasks: 'Tasks',
        today: 'Today',
        yesterday: 'Yesterday',
        noteMade: 'Note created',
        taskDone: 'Task completed',
        untitled: 'Untitled',
        empty: 'Nothing in this period yet.',
        emptyHint: 'Write a note or finish a task and it will show up here.',
        more: (n) => `Load earlier (${n} more days)`,
        loadError: 'Could not load some data',
      }
    : {
        title: 'Timeline',
        all: 'Semua',
        notes: 'Catatan',
        tasks: 'Tugas',
        today: 'Hari ini',
        yesterday: 'Kemarin',
        noteMade: 'Catatan dibuat',
        taskDone: 'Tugas selesai',
        untitled: 'Tanpa judul',
        empty: 'Belum ada aktivitas di periode ini.',
        emptyHint: 'Tulis catatan atau selesaikan tugas, maka akan muncul di sini.',
        more: (n) => `Muat lebih awal (${n} hari lagi)`,
        loadError: 'Sebagian data gagal dimuat',
      };

  const [days, setDays] = useState(PAGE_DAYS);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [warn, setWarn] = useState(false);
  const [notes, setNotes] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all' | 'note' | 'task'

  const goBack = onBack || (() => onNavigate?.('Home'));

  const load = useCallback(async (range) => {
    setWarn(false);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    const since = new Date(startOfDay(new Date()).getTime() - range * DAY).toISOString();
    const [n, t] = await Promise.all([
      supabase
        .from('notes')
        .select('id, title, content, created_at')
        .eq('user_id', user.id)
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(MAX_PER_TYPE),
      supabase
        .from('tasks')
        .select('id, title, completed_at')
        .eq('user_id', user.id)
        .eq('is_done', true)
        .not('completed_at', 'is', null)
        .gte('completed_at', since)
        .order('completed_at', { ascending: false })
        .limit(MAX_PER_TYPE),
    ]);
    if (n.error || t.error) setWarn(true);
    setNotes(n.data || []);
    setTasks(t.data || []);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    load(days);
  }, [load, days]);

  // gabungkan, urutkan dari yang terbaru, kelompokkan per tanggal
  const groups = useMemo(() => {
    const items = [];
    if (filter !== 'task') {
      notes.forEach((x) =>
        items.push({ key: `n-${x.id}`, type: 'note', at: x.created_at, title: x.title, snippet: stripHtml(x.content) })
      );
    }
    if (filter !== 'note') {
      tasks.forEach((x) => items.push({ key: `t-${x.id}`, type: 'task', at: x.completed_at, title: x.title }));
    }
    items.sort((a, b) => new Date(b.at) - new Date(a.at));

    const map = new Map();
    items.forEach((it) => {
      const k = dayKey(it.at);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(it);
    });
    return [...map.entries()].map(([k, list]) => ({ key: k, at: list[0].at, list }));
  }, [notes, tasks, filter]);

  function dayLabel(iso) {
    const k = dayKey(iso);
    const now = new Date();
    if (k === dayKey(now.toISOString())) return tx.today;
    if (k === dayKey(new Date(now.getTime() - DAY).toISOString())) return tx.yesterday;
    return new Date(iso).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  const timeOf = (iso) => new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

  const chips = [
    { id: 'all', label: tx.all },
    { id: 'note', label: tx.notes },
    { id: 'task', label: tx.tasks },
  ];

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} activeOpacity={0.7} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{tx.title}</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.chipRow}>
        {chips.map((c) => (
          <TouchableOpacity
            key={c.id}
            style={[styles.chip, filter === c.id && styles.chipOn]}
            onPress={() => setFilter(c.id)}
            activeOpacity={0.8}
          >
            <Text style={[styles.chipText, filter === c.id && { color: '#fff' }]}>{c.label}</Text>
          </TouchableOpacity>
        ))}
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
                load(days);
              }}
            />
          }
        >
          {warn && <Text style={styles.warn}>{tx.loadError}</Text>}

          {groups.length === 0 && (
            <View style={styles.emptyBox}>
              <Ionicons name="time-outline" size={44} color={T.border} />
              <Text style={styles.emptyTitle}>{tx.empty}</Text>
              <Text style={styles.emptyHint}>{tx.emptyHint}</Text>
            </View>
          )}

          {groups.map((g) => (
            <View key={g.key} style={styles.group}>
              <Text style={styles.dayLabel}>{dayLabel(g.at)}</Text>
              {g.list.map((it, i) => {
                const isNote = it.type === 'note';
                const color = isNote ? T.primary : T.success;
                const last = i === g.list.length - 1;
                return (
                  <View key={it.key} style={styles.row}>
                    <View style={styles.rail}>
                      <View style={[styles.dot, { backgroundColor: color }]}>
                        <Ionicons name={isNote ? 'document-text' : 'checkmark'} size={12} color="#fff" />
                      </View>
                      {!last && <View style={styles.line} />}
                    </View>
                    <View style={styles.card}>
                      <View style={styles.cardTop}>
                        <Text style={[styles.kind, { color }]}>{isNote ? tx.noteMade : tx.taskDone}</Text>
                        <Text style={styles.time}>{timeOf(it.at)}</Text>
                      </View>
                      <Text style={styles.title} numberOfLines={2}>{it.title || tx.untitled}</Text>
                      {!!it.snippet && <Text style={styles.snippet} numberOfLines={2}>{it.snippet}</Text>}
                    </View>
                  </View>
                );
              })}
            </View>
          ))}

          {days < 365 && !loading && (
            <TouchableOpacity
              style={styles.moreBtn}
              onPress={() => {
                setLoading(true);
                setDays((d) => d + PAGE_DAYS);
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.moreText}>{tx.more(PAGE_DAYS)}</Text>
            </TouchableOpacity>
          )}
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

  chipRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, marginBottom: 8 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: RADIUS.pill, backgroundColor: T.bgSubtle },
  chipOn: { backgroundColor: T.primary },
  chipText: { fontSize: T.fs(13), fontWeight: '700', color: T.textSecondary },

  container: { paddingHorizontal: 20, paddingTop: 8 },
  warn: { fontSize: T.fs(12), color: T.danger, marginBottom: 10 },

  emptyBox: { alignItems: 'center', paddingVertical: 60, gap: 10 },
  emptyTitle: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  emptyHint: { fontSize: T.fs(13), color: T.textSecondary, textAlign: 'center', paddingHorizontal: 24 },

  group: { marginBottom: 18 },
  dayLabel: { fontSize: T.fs(13), fontWeight: '800', color: T.textSecondary, marginBottom: 12 },

  row: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center', width: 24 },
  dot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  line: { flex: 1, width: 2, backgroundColor: T.borderSoft, marginVertical: 2 },

  card: {
    flex: 1,
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  kind: { fontSize: T.fs(11), fontWeight: '800' },
  time: { fontSize: T.fs(11), color: T.textMuted },
  title: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  snippet: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 4, lineHeight: T.fs(17) },

  moreBtn: { alignItems: 'center', paddingVertical: 14, borderRadius: RADIUS.md, backgroundColor: T.bgSubtle, marginTop: 4 },
  moreText: { fontSize: T.fs(13), fontWeight: '700', color: T.primary },
});