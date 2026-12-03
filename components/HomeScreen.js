import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT } from '../lib/i18n';
import Avatar from './ui/Avatar';
import BottomNav from './ui/BottomNav';

/* ------------------------------------------------------------------ */
/* ASET (taruh di folder assets/home/ pada root project)               */
/* ------------------------------------------------------------------ */
const A = {
  moon: require('../assets/home/moon.png'),
  cloud: require('../assets/home/cloud.png'),
  flower: require('../assets/home/flower.png'),
  tulip: require('../assets/home/tulip.png'),
  star: require('../assets/home/star.png'),
  robot: require('../assets/home/robot.png'),
  calendar: require('../assets/home/calendar.png'),
  folder: require('../assets/home/folder.png'),
  clipboard: require('../assets/home/clipboard.png'),
  document: require('../assets/home/document.png'),
  mascot: require('../assets/home/mascot.png'),
};

// Kartu fitur. `image` = ilustrasi 3D, `icon` = ikon vektor cadangan (kalau belum ada ilustrasi).
// Tanpa `screen` -> menampilkan "Segera hadir".
const FEATURES = [
  { id: 'ai', title: 'AI Hub', subKey: 'home.aiSub', image: A.robot, screen: 'AIChat', bg: '#EEEBFD' },
  { id: 'habit', title: 'Habit Tracker', subKey: 'home.habitSub', image: A.calendar, screen: 'Habits', bg: '#E2F6EA' },
  { id: 'project', title: 'Project', subKey: 'home.projectSub', image: A.folder, screen: 'Projects', bg: '#FCEDED' },
  { id: 'review', title: 'Daily Review', subKey: 'home.reviewSub', image: A.clipboard, screen: 'DailyReview', bg: '#E5EEFE' },
  { id: 'graph', title: 'Knowledge Graph', subKey: 'home.graphSub', icon: 'git-network-outline', screen: 'KnowledgeGraph', bg: '#F0E8FD' },
  { id: 'mind', title: 'Mind Map', subKey: 'home.mindSub', icon: 'scan-outline', bg: '#EBEBFE', screen: 'MindMap' },
  { id: 'insights', title: 'Weekly Insights', subKey: 'home.insightsSub', icon: 'bar-chart-outline', bg: '#E8F4FD', screen: 'WeeklyInsights' },
  { id: 'timeline', title: 'Timeline', subKey: 'home.timelineSub', icon: 'time-outline', bg: '#FDF1E3', screen: 'Timeline' },
  { id: 'bookmarks', title: 'Bookmark', subKey: 'home.bookmarksSub', icon: 'bookmark-outline', bg: '#FDE8F0', screen: 'Bookmarks' },
  { id: 'aisearch', title: 'AI Search', subKey: 'home.aiSearchSub', icon: 'search-outline', bg: '#E6F4EA', screen: 'AISearch' },
  { id: 'aiinsights', title: 'AI Insights', subKey: 'home.aiInsightsSub', icon: 'bulb-outline', bg: '#FFF4D6', screen: 'AIInsights' },
];

/* ------------------------------------------------------------------ */
/* HELPER                                                              */
/* ------------------------------------------------------------------ */

function dateString(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const todayString = () => dateString(new Date());

function getGreeting(t) {
  const hour = new Date().getHours();
  if (hour < 11) return t('home.morning');
  if (hour < 15) return t('home.afternoon');
  if (hour < 19) return t('home.evening');
  return t('home.night');
}

// jumlah hari berturut-turut (sampai hari ini / kemarin) yang punya minimal 1 tugas selesai
function calcStreak(rows) {
  const days = new Set((rows || []).map((r) => dateString(new Date(r.completed_at))));
  const cursor = new Date();
  if (!days.has(dateString(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dateString(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

const formatTime = (t) => (t ? String(t).slice(0, 5).replace(':', '.') : '');

/* ------------------------------------------------------------------ */
/* LAYAR                                                               */
/* ------------------------------------------------------------------ */

export default function HomeScreen({ userName = 'Kamel', onNavigate, activeTab = 'Home', onAddTask }) {
  const T = useTheme();
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [tasks, setTasks] = useState([]);
  const [noteCount, setNoteCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [overdueCount, setOverdueCount] = useState(0);
  const [avatarUri, setAvatarUri] = useState(null);

  const fetchData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const since = new Date();
    since.setDate(since.getDate() - 90);

    const [taskRes, noteRes, overdueRes, streakRes, profileRes] = await Promise.all([
      supabase
        .from('tasks')
        .select('*')
        .eq('user_id', user.id)
        .eq('due_date', todayString())
        .order('due_time', { ascending: true }),
      supabase.from('notes').select('*', { count: 'exact', head: true }).eq('user_id', user.id),
      supabase
        .from('tasks')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_done', false)
        .lt('due_date', todayString()),
      supabase
        .from('tasks')
        .select('completed_at')
        .eq('user_id', user.id)
        .eq('is_done', true)
        .not('completed_at', 'is', null)
        .gte('completed_at', since.toISOString()),
      supabase.from('profiles').select('avatar_url').eq('id', user.id).maybeSingle(),
    ]);

    setAvatarUri(profileRes.data?.avatar_url || user.user_metadata?.avatar_url || null);

    setTasks(taskRes.data || []);
    setNoteCount(noteRes.count || 0);
    setOverdueCount(overdueRes.count || 0);
    setStreak(streakRes.error ? 0 : calcStreak(streakRes.data));
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function toggleTask(taskId, currentStatus) {
    const nowDone = !currentStatus;
    await supabase
      .from('tasks')
      .update({ is_done: nowDone, completed_at: nowDone ? new Date().toISOString() : null })
      .eq('id', taskId);
    fetchData();
  }

  function openFeature(f) {
    if (f.screen && onNavigate) onNavigate(f.screen);
    else Alert.alert(t('home.soon'), t('home.featureSoon', { name: f.title }));
  }

  const doneCount = tasks.filter((t) => t.is_done).length;
  const remainingCount = Math.max(0, tasks.length - doneCount);
  const progressPercent = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

  return (
    <View style={styles.screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.container, { paddingTop: insets.top + 10 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* dekorasi pojok kanan atas */}
        <Image source={A.tulip} style={styles.decorTulip} pointerEvents="none" />
        <Image source={A.star} style={styles.decorStarA} pointerEvents="none" />

        {/* SAPAAN */}
        <View style={styles.greetRow}>
          <View style={styles.greetAvatar}>
            <Text style={styles.greetAvatarText}>{userName.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ marginLeft: 14, flex: 1 }}>
            <Text style={styles.greeting} numberOfLines={1}>
              {getGreeting(t)}, {userName}!
            </Text>
            <Text style={styles.greetingSubtitle}>{t('home.ready')}</Text>
          </View>
        </View>

        {/* HERO PROGRESS */}
        <View style={styles.heroShadow}>
          <View style={styles.hero}>
            <View style={styles.heroBlobA} pointerEvents="none" />
            <View style={styles.heroBlobB} pointerEvents="none" />
            <Image source={A.cloud} style={styles.heroCloud} pointerEvents="none" />
            <Image source={A.moon} style={styles.heroMoon} pointerEvents="none" />
            <Image source={A.flower} style={styles.heroFlower} pointerEvents="none" />
            <Image source={A.star} style={styles.heroStar} pointerEvents="none" />

            <View style={styles.heroChip}>
              <Text style={styles.heroChipText}>{t('home.progressChip')}</Text>
            </View>
            <Text style={styles.heroPercent}>{t('home.percent', { n: progressPercent })}</Text>
            <Text style={styles.heroSub}>
              {t('home.remaining', { left: remainingCount, total: tasks.length })}
            </Text>

            <View style={styles.heroButtons}>
              <View style={styles.pillButton}>
                <Ionicons name="sparkles" size={13} color={T.primary} />
                <Text style={styles.pillText}>Keep it going!</Text>
              </View>
              <TouchableOpacity
                style={styles.pillButton}
                activeOpacity={0.8}
                onPress={() => onNavigate && onNavigate('Tasks')}
              >
                <Text style={styles.pillText}>{t('home.viewDetail')}</Text>
                <Ionicons name="arrow-forward" size={13} color={T.primary} />
              </TouchableOpacity>
            </View>

            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${Math.min(100, Math.max(0, progressPercent))}%` }]} />
            </View>
          </View>
        </View>

        {/* STATISTIK */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: T.primarySoft }]}>
              <Ionicons name="checkmark-circle" size={30} color={T.primary} />
            </View>
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={styles.statValue}>{noteCount}</Text>
              <Text style={styles.statLabel} numberOfLines={1}>{t('home.totalNotes')}</Text>
            </View>
            <Image source={A.star} style={styles.statStar} />
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: T.warningSoft }]}>
              <Ionicons name="star" size={26} color={T.star} />
            </View>
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={styles.statValue}>{streak}</Text>
              <Text style={styles.statLabel} numberOfLines={1}>{t('home.streak')}</Text>
            </View>
            <Ionicons name="stats-chart" size={16} color={T.primary} style={{ opacity: 0.7 }} />
          </View>
        </View>

        {/* TUGAS HARI INI */}
        <View style={styles.sectionRow}>
          <View style={styles.sectionTitleWrap}>
            <Image source={A.flower} style={styles.sectionFlower} />
            <Text style={styles.sectionTitle}>{t('home.todayTasks')}</Text>
          </View>
          <TouchableOpacity style={styles.addButton} onPress={() => onAddTask && onAddTask()} activeOpacity={0.8}>
            <Ionicons name="add" size={26} color="#fff" />
          </TouchableOpacity>
        </View>

        {tasks.length === 0 && (
          <View style={styles.empty}>
            <Image source={A.mascot} style={styles.emptyImg} resizeMode="contain" />
            <Text style={styles.emptyText}>{t('home.noTasks')}</Text>
          </View>
        )}

        {tasks.map((task) => (
          <TouchableOpacity
            key={task.id}
            style={styles.taskRow}
            onPress={() => toggleTask(task.id, task.is_done)}
            activeOpacity={0.8}
          >
            <View style={[styles.taskCheck, task.is_done && styles.taskCheckDone]}>
              {task.is_done && <Ionicons name="checkmark" size={16} color="#fff" />}
            </View>
            <Text style={[styles.taskTitle, task.is_done && styles.taskTitleDone]} numberOfLines={2}>
              {task.title}
            </Text>
            {!!task.due_time && (
              <View style={styles.taskTimeWrap}>
                <Text style={styles.taskTime}>{formatTime(task.due_time)}</Text>
                <Ionicons name="time-outline" size={20} color={T.primary} />
              </View>
            )}
          </TouchableOpacity>
        ))}

        {/* FITUR LAINNYA */}
        <View style={styles.featureHeader}>
          <Text style={styles.sectionTitle}>{t('home.moreFeatures')}</Text>
          <Ionicons name="sparkles" size={16} color={T.primary} style={{ marginLeft: 8, opacity: 0.6 }} />
          <View style={styles.featureLine} />
        </View>

        <View style={styles.featureGrid}>
          {FEATURES.map((f) => (
            <TouchableOpacity
              key={f.id}
              style={[styles.featureCard, { backgroundColor: T.tint(f.bg) }]}
              activeOpacity={0.8}
              onPress={() => openFeature(f)}
            >
              {f.image ? (
                <Image source={f.image} style={styles.featureImg} resizeMode="contain" />
              ) : (
                <View style={styles.featureIconCircle}>
                  <Ionicons name={f.icon} size={26} color={T.primary} />
                </View>
              )}
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text style={styles.featureTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  {f.title}
                </Text>
                <Text style={styles.featureSubtitle} numberOfLines={1}>{t(f.subKey)}</Text>
              </View>
              <View style={styles.chevron}>
                <Ionicons name="chevron-forward" size={15} color={T.primaryDark} />
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* TRANSKRIP */}
        <View style={styles.transkripShadow}>
          <View style={styles.transkrip}>
            <Image source={A.flower} style={styles.transkripFlowerA} pointerEvents="none" />
            <Image source={A.flower} style={styles.transkripFlowerB} pointerEvents="none" />
            <View style={styles.transkripIcon}>
              <Image source={A.document} style={styles.transkripImg} resizeMode="contain" />
            </View>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={styles.transkripTitle}>{t('home.transcript')}</Text>
              <Text style={styles.transkripSub}>{t('home.transcriptSub')}</Text>
            </View>
            <TouchableOpacity
              style={styles.openButton}
              activeOpacity={0.8}
              onPress={() => onNavigate && onNavigate('Transcripts')}
            >
              <Text style={styles.openText}>{t('home.open')}</Text>
              <Ionicons name="arrow-forward" size={14} color={T.primaryDark} />
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      <BottomNav activeTab={activeTab} onNavigate={onNavigate} />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* STYLES                                                              */
/* ------------------------------------------------------------------ */

const cardShadow = (T) => ({
  shadowColor: T.primary,
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: T.dark ? 0 : 0.12,
  shadowRadius: 14,
  elevation: 3,
});

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  container: { paddingHorizontal: 20, paddingBottom: 24 },

  // dekorasi
  decorTulip: { position: 'absolute', right: -14, top: 70, width: 92, height: 130, opacity: 0.55, resizeMode: 'contain' },
  decorStarA: { position: 'absolute', left: '44%', top: 26, width: 18, height: 18, opacity: 0.6, resizeMode: 'contain' },

  // header
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  brand: { flexDirection: 'row', alignItems: 'center' },
  logoBox: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow(T),
  },
  logoImg: { width: 32, height: 32, resizeMode: 'contain' },
  brandText: { fontSize: T.fs(25), fontWeight: '800', color: T.primaryDark, marginLeft: 12 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  roundButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow(T),
  },
  redDot: {
    position: 'absolute',
    top: 10,
    right: 11,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: T.danger,
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  profileRing: { padding: 2, borderRadius: 30, backgroundColor: T.surface, ...cardShadow(T) },

  // sapaan
  greetRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  greetAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greetAvatarText: { color: '#fff', fontSize: T.fs(20), fontWeight: '700' },
  greeting: { fontSize: T.fs(19), fontWeight: '800', color: T.textPrimary },
  greetingSubtitle: { fontSize: T.fs(13.5), color: T.textSecondary, marginTop: 3 },

  // hero
  heroShadow: {
    borderRadius: 28,
    marginBottom: 16,
    shadowColor: T.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 6,
    backgroundColor: T.primary,
  },
  hero: { borderRadius: 28, overflow: 'hidden', padding: 18, paddingBottom: 22, minHeight: 172, backgroundColor: T.primary },
  heroBlobA: { position: 'absolute', width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,255,255,0.14)', top: -90, left: -50 },
  heroBlobB: { position: 'absolute', width: 160, height: 160, borderRadius: 80, backgroundColor: 'rgba(255,255,255,0.09)', bottom: -70, right: 30 },
  heroCloud: { position: 'absolute', left: '32%', bottom: -10, width: 170, height: 113, resizeMode: 'contain', opacity: 0.95 },
  heroMoon: { position: 'absolute', left: '46%', top: 38, width: 84, height: 88, resizeMode: 'contain' },
  heroFlower: { position: 'absolute', right: -6, bottom: 8, width: 54, height: 57, resizeMode: 'contain', opacity: 0.9 },
  heroStar: { position: 'absolute', left: '40%', top: 18, width: 16, height: 16, resizeMode: 'contain', opacity: 0.85 },
  heroChip: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  heroChipText: { color: '#fff', fontSize: T.fs(11), fontWeight: '700', letterSpacing: 0.6 },
  heroPercent: { color: '#fff', fontSize: T.fs(28), fontWeight: '800', marginTop: 10 },
  heroSub: { color: 'rgba(255,255,255,0.9)', fontSize: T.fs(13), marginTop: 4 },
  heroButtons: { position: 'absolute', right: 14, top: 16, alignItems: 'flex-end', gap: 8 },
  pillButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pillText: { color: T.primaryDark, fontSize: T.fs(12.5), fontWeight: '700' },
  barTrack: {
    marginTop: 18,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.35)',
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 5, backgroundColor: '#fff' },

  // statistik
  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 22 },
  statCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.surface,
    borderRadius: 22,
    paddingHorizontal: 12,
    paddingVertical: 14,
    ...cardShadow(T),
  },
  statIcon: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: T.fs(24), fontWeight: '800', color: T.textPrimary },
  statLabel: { fontSize: T.fs(11.5), color: T.textSecondary, marginTop: 1 },
  statStar: { width: 18, height: 18, resizeMode: 'contain', opacity: 0.7, alignSelf: 'flex-start' },

  // tugas
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitleWrap: { flexDirection: 'row', alignItems: 'center' },
  sectionFlower: { width: 24, height: 24, resizeMode: 'contain', marginRight: 10 },
  sectionTitle: { fontSize: T.fs(19), fontWeight: '800', color: T.textPrimary },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: T.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 5,
  },
  empty: { alignItems: 'center', paddingVertical: 6, marginBottom: 6 },
  emptyImg: { width: 190, height: 116 },
  emptyText: { fontSize: T.fs(13), color: T.textSecondary, marginTop: 4 },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.surface,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginBottom: 10,
    ...cardShadow(T),
  },
  taskCheck: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: T.border,
    marginRight: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskCheckDone: { backgroundColor: T.primary, borderColor: T.primary },
  taskTitle: { flex: 1, fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  taskTitleDone: { textDecorationLine: 'line-through', color: T.textSecondary },
  taskTimeWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 10 },
  taskTime: { fontSize: T.fs(14), fontWeight: '700', color: T.textSecondary },

  // fitur
  featureHeader: { flexDirection: 'row', alignItems: 'center', marginTop: 22, marginBottom: 14 },
  featureLine: { flex: 1, height: 1, backgroundColor: 'rgba(127,115,252,0.18)', marginLeft: 12 },
  featureGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  featureCard: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 22,
    paddingHorizontal: 10,
    paddingVertical: 12,
    marginBottom: 12,
    minHeight: 78,
  },
  featureImg: { width: 50, height: 50 },
  featureIconCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureTitle: { fontSize: T.fs(14), fontWeight: '800', color: T.textPrimary },
  featureSubtitle: { fontSize: T.fs(11.5), color: T.textSecondary, marginTop: 2 },
  chevron: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },

  // transkrip
  transkripShadow: { borderRadius: 24, marginTop: 4, backgroundColor: T.primarySoft, ...cardShadow(T) },
  transkrip: {
    backgroundColor: T.primarySoft,
    borderRadius: 24,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 16,
  },
  transkripFlowerA: { position: 'absolute', right: 8, top: -6, width: 26, height: 27, resizeMode: 'contain', opacity: 0.55 },
  transkripFlowerB: { position: 'absolute', right: 70, bottom: -8, width: 22, height: 23, resizeMode: 'contain', opacity: 0.4 },
  transkripIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transkripImg: { width: 46, height: 46 },
  transkripTitle: { fontSize: T.fs(17), fontWeight: '800', color: T.textPrimary },
  transkripSub: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 4, lineHeight: T.fs(17) },
  openButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: T.surface,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginLeft: 8,
  },
  openText: { color: T.primaryDark, fontSize: T.fs(14), fontWeight: '800' },
});