import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const features = [
  { id: '1', title: 'AI Hub', subtitle: 'Tanya AI', icon: 'hardware-chip-outline', screen: 'AIChat' },
    { id: '2', title: 'Habit Tracker', subtitle: 'Lacak Kebiasaan', icon: 'calendar-outline', screen: 'Habits' },
  { id: '3', title: 'Bookmark', subtitle: 'Simpan', icon: 'bookmark-outline' },
  { id: '4', title: 'Project', subtitle: 'Proyek', icon: 'folder-outline', screen: 'AIChat' },
  { id: '5', title: 'Daily Review', subtitle: 'Tinjauan Harian', icon: 'pulse-outline' },
  { id: '6', title: 'Knowledge Graph', subtitle: 'Peta Ide', icon: 'git-network-outline' },
  { id: '7', title: 'Mind Map', subtitle: 'Visualisasi Ide', icon: 'map-outline' },
  { id: '8', title: 'Voice Notes', subtitle: 'Rekam Ide', icon: 'mic-outline' },
];

function todayString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat Pagi';
  if (hour < 15) return 'Selamat Siang';
  if (hour < 19) return 'Selamat Sore';
  return 'Selamat Malam';
}

export default function HomeScreen({ userName = 'Kamel', onNavigate, activeTab = 'Home', onAddTask }) {
  const insets = useSafeAreaInsets();
  const [tasks, setTasks] = useState([]);
  const [noteCount, setNoteCount] = useState(0);
  const [relatedNotesCount, setRelatedNotesCount] = useState(0);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Cuma ambil tugas dengan tanggal HARI INI, supaya sinkron dengan
    // halaman Tasks (bukan menampilkan semua tugas dari segala tanggal)
    const { data: taskData } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', user.id)
      .eq('due_date', todayString())
      .order('due_time', { ascending: true });

    const { count } = await supabase
      .from('notes')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id);

    setTasks(taskData || []);
    setNoteCount(count || 0);

    // Placeholder sederhana untuk "catatan terkait" - nanti bisa diganti
    // dengan hasil clustering/embedding similarity yang sebenarnya
    setRelatedNotesCount(count && count >= 3 ? 3 : 0);
  }

  async function toggleTask(taskId, currentStatus) {
    const nowDone = !currentStatus;
    // Samakan dengan TasksScreen: isi completed_at juga, supaya
    // "selesai hari ini" & waktu selesai konsisten di kedua layar.
    await supabase
      .from('tasks')
      .update({ is_done: nowDone, completed_at: nowDone ? new Date().toISOString() : null })
      .eq('id', taskId);
    fetchData();
  }

  const doneCount = tasks.filter(t => t.is_done).length;
  const remainingCount = tasks.length - doneCount;
  const progressPercent = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

  return (
    <View style={styles.screen}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{userName.charAt(0).toUpperCase()}</Text>
            </View>
            <View>
              <Text style={styles.greeting}>{getGreeting()}, {userName}!</Text>
              <Text style={styles.greetingSubtitle}>Siap wujudkan ide hari ini?</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.bellButton} activeOpacity={0.7}>
            <Ionicons name="notifications-outline" size={20} color="#8B6FD1" />
          </TouchableOpacity>
        </View>

        {/* Progress Card */}
        <View style={styles.progressCard}>
          {/* dekorasi lingkaran transparan */}
          <View style={styles.progressCardBlobOuter} pointerEvents="none">
            <Ionicons name="cloud-outline" size={22} color="rgba(255,255,255,0.55)" />
          </View>

          <View style={styles.progressTopRow}>
            <Text style={styles.progressLabel}>PROGRESS HARI INI</Text>
            <View style={styles.keepGoingBadge}>
              <Ionicons name="sparkles" size={11} color="#8B6FD1" />
              <Text style={styles.keepGoingText}>Keep it going!</Text>
            </View>
          </View>

          <View style={styles.progressMainRow}>
            <View>
              <Text style={styles.progressPercentValue}>{progressPercent}% Selesai</Text>
              <Text style={styles.progressSubtitle}>
                Tersisa {remainingCount < 0 ? 0 : remainingCount} dari {tasks.length} tugas hari ini
              </Text>
            </View>
            <TouchableOpacity
              style={styles.detailButton}
              activeOpacity={0.7}
              onPress={() => onNavigate && onNavigate('Tasks')}
            >
              <Text style={styles.detailButtonText}>Lihat Detail</Text>
              <Ionicons name="arrow-forward" size={13} color="#fff" />
            </TouchableOpacity>
          </View>

          {/* progress bar berdasarkan data tugas hari ini yang sebenarnya */}
          <View style={styles.chartWrapper}>
            <View style={styles.progressBarTrack}>
              <View
                style={[
                  styles.progressBarFillHome,
                  { width: `${Math.min(100, Math.max(0, progressPercent))}%` },
                ]}
              />
            </View>
            <View style={styles.chartLabelsRow}>
              <Text style={styles.chartLabel}>{doneCount} selesai</Text>
              <Text style={styles.chartLabel}>
                {remainingCount < 0 ? 0 : remainingCount} tersisa
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{noteCount}</Text>
            <Text style={styles.statLabel}>Total Catatan</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>0</Text>
            <Text style={styles.statLabel}>Hari Beruntun</Text>
          </View>
        </View>

        {relatedNotesCount > 0 && (
          <TouchableOpacity style={styles.suggestionCard} activeOpacity={0.7}>
            <View style={styles.suggestionIconWrapper}>
              <Ionicons name="sparkles" size={16} color="#8B6FD1" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.suggestionTitle}>
                {relatedNotesCount} catatan terkait ditemukan
              </Text>
              <Text style={styles.suggestionSubtitle}>Gabung jadi proyek?</Text>
            </View>
          </TouchableOpacity>
        )}

        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Tugas Hari Ini</Text>
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => onAddTask && onAddTask()}
            activeOpacity={0.7}
          >
            <Ionicons name="add" size={20} color="#fff" />
          </TouchableOpacity>
        </View>

        {tasks.length === 0 && (
          <Text style={styles.emptyText}>Belum ada tugas hari ini. Tambah dulu, yuk!</Text>
        )}

        {tasks.map((task) => (
          <TouchableOpacity
            key={task.id}
            style={styles.taskRow}
            onPress={() => toggleTask(task.id, task.is_done)}
            activeOpacity={0.7}
          >
            <View style={[styles.taskCheckbox, task.is_done && styles.taskCheckboxDone]}>
              {task.is_done && <Ionicons name="checkmark" size={14} color="#fff" />}
            </View>
            <Text style={[styles.taskTitle, task.is_done && styles.taskTitleDone]}>
              {task.title}
            </Text>
            <Text style={styles.taskTime}>{task.due_time}</Text>
          </TouchableOpacity>
        ))}

        <Text style={[styles.sectionTitle, { marginTop: 24, marginBottom: 12 }]}>
          Fitur Lainnya
        </Text>
        <View style={styles.featureGrid}>
          {features.map((f) => (
            <TouchableOpacity
              key={f.id}
              style={styles.featureCard}
              activeOpacity={0.7}
              onPress={() => f.screen && onNavigate && onNavigate(f.screen)}
            >
              <View style={styles.featureIconWrapper}>
                <Ionicons name={f.icon} size={20} color="#8B6FD1" />
              </View>
              <Text style={styles.featureTitle}>{f.title}</Text>
              <Text style={styles.featureSubtitle}>{f.subtitle}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <View style={[styles.bottomNav, { paddingBottom: insets.bottom + 8 }]}>
        {[
          { name: 'Home', icon: 'home-outline', activeIcon: 'home' },
          { name: 'Notes', icon: 'document-text-outline', activeIcon: 'document-text' },
          { name: 'Tasks', icon: 'checkbox-outline', activeIcon: 'checkbox' },
          { name: 'Calendar', icon: 'calendar-outline', activeIcon: 'calendar' },
          { name: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
        ].map((item) => {
          const isActive = activeTab === item.name;
          return (
            <TouchableOpacity
              key={item.name}
              style={styles.navItem}
              activeOpacity={0.7}
              onPress={() => onNavigate && onNavigate(item.name)}
            >
              <Ionicons
                name={isActive ? item.activeIcon : item.icon}
                size={24}
                color={isActive ? '#8B6FD1' : '#B3A6D9'}
              />
              <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>
                {item.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F3EBFF' },
  container: { paddingHorizontal: 20, paddingTop: 50, paddingBottom: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  headerLeft: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#8B6FD1', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatarText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  greeting: { fontSize: 15, fontWeight: '700', color: '#3A2E5C' },
  greetingSubtitle: { fontSize: 12, color: '#A794D1' },
  bellButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },

  progressCard: {
    backgroundColor: '#8B6FD1',
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
    overflow: 'hidden',
  },
  progressCardBlobOuter: {
    position: 'absolute',
    top: -10,
    right: -10,
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  progressLabel: { color: '#E4DBFA', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  keepGoingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 4,
  },
  keepGoingText: { color: '#8B6FD1', fontSize: 10, fontWeight: '700' },
  progressMainRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 },
  progressPercentValue: { color: '#fff', fontSize: 26, fontWeight: '800' },
  progressSubtitle: { color: '#E4DBFA', fontSize: 12, marginTop: 2 },
  detailButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 4,
    marginTop: 2,
  },
  detailButtonText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  chartWrapper: { marginTop: 12 },
  progressBarTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.25)',
    overflow: 'hidden',
  },
  progressBarFillHome: {
    height: '100%',
    borderRadius: 5,
    backgroundColor: '#fff',
  },
  chartLabelsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  chartLabel: { color: '#E4DBFA', fontSize: 11, fontWeight: '600' },

  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  statCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  statValue: { fontSize: 24, fontWeight: '700', color: '#8B6FD1' },
  statLabel: { fontSize: 12, color: '#A794D1', marginTop: 2 },

  suggestionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EDE4FA',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    gap: 12,
  },
  suggestionIconWrapper: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionTitle: { fontSize: 13, fontWeight: '700', color: '#3A2E5C' },
  suggestionSubtitle: { fontSize: 12, color: '#8B6FD1', marginTop: 1 },

  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#3A2E5C' },
  addButton: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#8B6FD1', alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 13, color: '#A794D1', marginBottom: 10 },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  taskCheckbox: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#C6B8E8', marginRight: 12, alignItems: 'center', justifyContent: 'center' },
  taskCheckboxDone: { backgroundColor: '#8B6FD1', borderColor: '#8B6FD1' },
  taskTitle: { flex: 1, fontSize: 13, color: '#3A2E5C' },
  taskTitleDone: { textDecorationLine: 'line-through', color: '#B3A6D9' },
  taskTime: { fontSize: 12, color: '#A794D1' },
  featureGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  featureCard: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  featureIconWrapper: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#E6DAF7', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  featureTitle: { fontSize: 13, fontWeight: '700', color: '#3A2E5C' },
  featureSubtitle: { fontSize: 11, color: '#A794D1', marginTop: 2 },
  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#EDE4FA',
  },
  navItem: { alignItems: 'center', paddingVertical: 4, paddingHorizontal: 8 },
  navLabel: { fontSize: 11, color: '#B3A6D9', marginTop: 4, fontWeight: '500' },
  navLabelActive: { color: '#8B6FD1', fontWeight: '600' },
});