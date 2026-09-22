import { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { supabase } from '../lib/supabase';

const PRIORITIES = [
  { key: 'tinggi', label: 'Tinggi', color: '#E05C5C', bg: '#FCE4E4' },
  { key: 'sedang', label: 'Sedang', color: '#D19B4F', bg: '#FBF0DE' },
  { key: 'rendah', label: 'Rendah', color: '#4A9B6E', bg: '#E4F5EB' },
];

function getPriorityInfo(key) {
  return PRIORITIES.find((p) => p.key === key) || PRIORITIES[1];
}

function toDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDueLabel(dateStr, timeStr) {
  if (!dateStr) return null;
  const date = new Date(dateStr + 'T00:00:00');
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);

  const isSameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  let label;
  if (isSameDay(date, today)) label = 'Hari ini';
  else if (isSameDay(date, tomorrow)) label = 'Besok';
  else label = date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

  return timeStr ? `${label}, ${timeStr}` : label;
}

function formatCompletedTime(completedAt) {
  if (!completedAt) return '';
  return new Date(completedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export default function TasksScreen({ onNavigate, activeTab, onAddTask }) {
  const insets = useSafeAreaInsets();
  const [tasks, setTasks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ongoing'); // semua | ongoing | selesai
  const [searchQuery, setSearchQuery] = useState('');
  const [sortByPriority, setSortByPriority] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState('sedang');
  const [taskDate, setTaskDate] = useState(new Date());
  const [taskTime, setTaskTime] = useState('');
  const [taskCategoryId, setTaskCategoryId] = useState(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [subtasks, setSubtasks] = useState([]);
  const [newSubtaskText, setNewSubtaskText] = useState('');

  // Lookup cepat id kategori -> data kategori, dipakai buat render badge di kartu tugas.
  const categoryMap = useMemo(() => {
    const map = {};
    categories.forEach((c) => { map[c.id] = c; });
    return map;
  }, [categories]);

  useEffect(() => {
    fetchTasks();
    fetchCategories();
  }, []);

  async function fetchTasks() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', user.id)
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('due_time', { ascending: true });

    setTasks(data || []);
    setLoading(false);
  }

  async function fetchCategories() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from('categories')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });

    setCategories(data || []);
  }

  // Dipakai HANYA untuk edit task yang sudah ada.
  // Pembuatan task baru sekarang lewat CreateTaskScreen (lihat tombol FAB di bawah).
  function openEditTask(task) {
    setEditingId(task.id);
    setTaskTitle(task.title || '');
    setTaskDesc(task.description || '');
    setTaskPriority(task.priority || 'sedang');
    setTaskDate(task.due_date ? new Date(task.due_date + 'T00:00:00') : new Date());
    setTaskTime(task.due_time || '');
    setTaskCategoryId(task.category_id || null);
    setSubtasks(Array.isArray(task.subtasks) ? task.subtasks : []);
    setNewSubtaskText('');
    setModalVisible(true);
  }

  function addSubtaskField() {
    if (!newSubtaskText.trim()) return;
    setSubtasks([...subtasks, { title: newSubtaskText.trim(), done: false }]);
    setNewSubtaskText('');
  }

  function toggleSubtaskField(index) {
    const updated = [...subtasks];
    updated[index] = { ...updated[index], done: !updated[index].done };
    setSubtasks(updated);
  }

  function removeSubtaskField(index) {
    setSubtasks(subtasks.filter((_, i) => i !== index));
  }

  async function saveTask() {
    if (!taskTitle.trim()) {
      setModalVisible(false);
      return;
    }

    const payload = {
      title: taskTitle,
      description: taskDesc || null,
      priority: taskPriority,
      due_date: toDateString(taskDate),
      due_time: taskTime || null,
      category_id: taskCategoryId,
      subtasks,
    };

    // editingId selalu ada di titik ini karena modal ini cuma dibuka lewat openEditTask()
    await supabase.from('tasks').update(payload).eq('id', editingId);

    setModalVisible(false);
    fetchTasks();
  }

  async function toggleTask(task) {
    const nowDone = !task.is_done;
    await supabase
      .from('tasks')
      .update({ is_done: nowDone, completed_at: nowDone ? new Date().toISOString() : null })
      .eq('id', task.id);
    fetchTasks();
  }

  async function deleteTask(id) {
    await supabase.from('tasks').delete().eq('id', id);
    fetchTasks();
  }

  const todayStr = toDateString(new Date());
  const activeCount = tasks.filter((t) => !t.is_done).length;
  const doneTodayCount = tasks.filter(
    (t) => t.is_done && t.completed_at && t.completed_at.slice(0, 10) === todayStr
  ).length;
  const doneCount = tasks.filter((t) => t.is_done).length;

  const processedTasks = useMemo(() => {
    let list = [...tasks];

    if (filter === 'ongoing') list = list.filter((t) => !t.is_done);
    if (filter === 'selesai') list = list.filter((t) => t.is_done);

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (t) =>
          (t.title || '').toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q)
      );
    }

    if (sortByPriority) {
      const order = { tinggi: 0, sedang: 1, rendah: 2 };
      list.sort((a, b) => (order[a.priority] ?? 1) - (order[b.priority] ?? 1));
    }

    return list;
  }, [tasks, filter, searchQuery, sortByPriority]);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>Lamora</Text>
          <Text style={styles.brandSubtitle}>Tugas Saya</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity style={styles.headerIconButton} activeOpacity={0.7}>
            <Ionicons name="notifications-outline" size={18} color="#8B6FD1" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerIconButton} activeOpacity={0.7}>
            <Ionicons name="menu-outline" size={18} color="#8B6FD1" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>Tugas & To-Do</Text>
        <Text style={styles.pageSubtitle}>Kelola target & progres harianmu</Text>

        <View style={styles.summaryCard}>
          <View style={styles.summaryHeaderRow}>
            <View style={styles.summaryDot} />
            <Text style={styles.summaryLabel}>RINGKASAN HARI INI</Text>
          </View>
          <Text style={styles.summaryValue}>{activeCount} Tugas Aktif</Text>
          <Text style={styles.summarySubtitle}>
            {doneTodayCount} selesai hari ini • Tetap semangat!
          </Text>
        </View>

        <View style={styles.filterTabs}>
          {[
            { key: 'semua', label: `Semua (${tasks.length})` },
            { key: 'ongoing', label: `Ongoing (${activeCount})` },
            { key: 'selesai', label: `Selesai (${doneCount})` },
          ].map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterTab, filter === f.key && styles.filterTabActive]}
              onPress={() => setFilter(f.key)}
              activeOpacity={0.7}
            >
              <Text style={[styles.filterTabText, filter === f.key && styles.filterTabTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.searchRow}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={16} color="#B3A6D9" />
            <TextInput
              style={styles.searchInput}
              placeholder="Cari aktivitas atau catatan..."
              placeholderTextColor="#C6B8E8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
          <TouchableOpacity
            style={[styles.sortButton, sortByPriority && styles.sortButtonActive]}
            onPress={() => setSortByPriority(!sortByPriority)}
            activeOpacity={0.7}
          >
            <Ionicons
              name="swap-vertical"
              size={14}
              color={sortByPriority ? '#fff' : '#8B6FD1'}
            />
            <Text style={[styles.sortButtonText, sortByPriority && styles.sortButtonTextActive]}>
              Prioritas
            </Text>
          </TouchableOpacity>
        </View>

        {!loading && processedTasks.length === 0 && (
          <View style={styles.emptyState}>
            <Ionicons name="checkbox-outline" size={48} color="#C6B8E8" />
            <Text style={styles.emptyTitle}>Tidak ada tugas</Text>
            <Text style={styles.emptySubtitle}>Ketuk tombol + untuk menambah tugas baru</Text>
          </View>
        )}

        {processedTasks.map((task) => {
          const priorityInfo = getPriorityInfo(task.priority);
          const category = task.category_id ? categoryMap[task.category_id] : null;
          const subtaskList = Array.isArray(task.subtasks) ? task.subtasks : [];
          const doneSubtasks = subtaskList.filter((s) => s.done).length;
          const totalSubtasks = subtaskList.length;
          const progress = totalSubtasks > 0 ? (doneSubtasks / totalSubtasks) * 100 : task.is_done ? 100 : 0;
          const dueLabel = formatDueLabel(task.due_date, task.due_time);

          return (
            <TouchableOpacity
              key={task.id}
              style={styles.taskCard}
              onPress={() => openEditTask(task)}
              onLongPress={() => deleteTask(task.id)}
              activeOpacity={0.7}
            >
              <View style={styles.taskTopRow}>
                <TouchableOpacity
                  onPress={() => toggleTask(task)}
                  style={[styles.checkbox, task.is_done && styles.checkboxDone]}
                  activeOpacity={0.7}
                >
                  {task.is_done && <Ionicons name="checkmark" size={14} color="#fff" />}
                </TouchableOpacity>

                <View style={{ flex: 1 }}>
                  <View style={styles.taskTitleRow}>
                    <Text
                      style={[styles.taskTitle, task.is_done && styles.taskTitleDone]}
                      numberOfLines={1}
                    >
                      {task.title}
                    </Text>
                    {task.is_done ? (
                      <View style={styles.doneBadge}>
                        <Ionicons name="checkmark" size={10} color="#4A9B6E" />
                        <Text style={styles.doneBadgeText}>Selesai</Text>
                      </View>
                    ) : (
                      <View style={[styles.priorityBadge, { backgroundColor: priorityInfo.bg }]}>
                        <View style={[styles.priorityDot, { backgroundColor: priorityInfo.color }]} />
                        <Text style={[styles.priorityBadgeText, { color: priorityInfo.color }]}>
                          {priorityInfo.label}
                        </Text>
                      </View>
                    )}
                  </View>

                  {category && (
                    <View style={styles.categoryBadgeRow}>
                      <View style={[styles.categoryBadgeDot, { backgroundColor: category.color || '#8B6FD1' }]} />
                      <Text style={styles.categoryBadgeText}>{category.name}</Text>
                    </View>
                  )}

                  {task.description ? (
                    <Text style={styles.taskDescription} numberOfLines={1}>
                      {task.description}
                    </Text>
                  ) : null}

                  {(totalSubtasks > 0 || task.is_done) && (
                    <View style={styles.progressBarBg}>
                      <View
                        style={[
                          styles.progressBarFill,
                          { width: `${progress}%` },
                          task.is_done && { backgroundColor: '#8B6FD1' },
                        ]}
                      />
                    </View>
                  )}

                  <View style={styles.taskFooterRow}>
                    {totalSubtasks > 0 ? (
                      <View style={styles.footerItem}>
                        <Ionicons name="list-outline" size={12} color="#A794D1" />
                        <Text style={styles.footerText}>
                          {doneSubtasks}/{totalSubtasks} sub-tugas
                        </Text>
                      </View>
                    ) : task.is_done ? (
                      <View style={styles.footerItem}>
                        <Ionicons name="checkmark-circle-outline" size={12} color="#A794D1" />
                        <Text style={styles.footerText}>Semua selesai</Text>
                      </View>
                    ) : (
                      <View />
                    )}

                    {task.is_done ? (
                      <Text style={styles.footerText}>
                        Pukul {formatCompletedTime(task.completed_at)} tadi
                      </Text>
                    ) : dueLabel ? (
                      <View style={styles.footerItem}>
                        <Ionicons name="time-outline" size={12} color="#A794D1" />
                        <Text style={styles.footerText}>{dueLabel}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <TouchableOpacity
        style={[styles.fab, { bottom: insets.bottom + 90 }]}
        onPress={onAddTask}
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={24} color="#fff" />
      </TouchableOpacity>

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
              onPress={() => onNavigate(item.name)}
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

      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalContent} contentContainerStyle={{ paddingBottom: 20 }}>
            <Text style={styles.modalTitle}>Edit Tugas</Text>

            <TextInput
              style={styles.modalInput}
              placeholder="Judul tugas"
              value={taskTitle}
              onChangeText={setTaskTitle}
            />

            <TextInput
              style={[styles.modalInput, { height: 70 }]}
              placeholder="Deskripsi (opsional)"
              value={taskDesc}
              onChangeText={setTaskDesc}
              multiline
              textAlignVertical="top"
            />

            <Text style={styles.fieldLabel}>Prioritas</Text>
            <View style={styles.priorityChipRow}>
              {PRIORITIES.map((p) => (
                <TouchableOpacity
                  key={p.key}
                  style={[
                    styles.priorityChip,
                    { borderColor: p.color },
                    taskPriority === p.key && { backgroundColor: p.color },
                  ]}
                  onPress={() => setTaskPriority(p.key)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.priorityChipText,
                      { color: taskPriority === p.key ? '#fff' : p.color },
                    ]}
                  >
                    {p.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {categories.length > 0 && (
              <>
                <Text style={styles.fieldLabel}>Kategori</Text>
                <View style={styles.categoryChipRow}>
                  {categories.map((c) => (
                    <TouchableOpacity
                      key={c.id}
                      style={[
                        styles.categoryChip,
                        taskCategoryId === c.id && styles.categoryChipActive,
                      ]}
                      onPress={() =>
                        setTaskCategoryId((prev) => (prev === c.id ? null : c.id))
                      }
                      activeOpacity={0.7}
                    >
                      <View style={[styles.categoryDot, { backgroundColor: c.color || '#8B6FD1' }]} />
                      <Text
                        style={[
                          styles.categoryChipText,
                          taskCategoryId === c.id && styles.categoryChipTextActive,
                        ]}
                      >
                        {c.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            <TouchableOpacity
              style={styles.dateButton}
              onPress={() => setShowDatePicker(true)}
              activeOpacity={0.7}
            >
              <Ionicons name="calendar-outline" size={16} color="#8B6FD1" />
              <Text style={styles.dateButtonText}>
                {taskDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
              </Text>
            </TouchableOpacity>

            {showDatePicker && (
              <DateTimePicker
                value={taskDate}
                mode="date"
                display={Platform.OS === 'ios' ? 'inline' : 'default'}
                onChange={(event, selectedDate) => {
                  setShowDatePicker(Platform.OS === 'ios');
                  if (selectedDate) setTaskDate(selectedDate);
                }}
              />
            )}

            <TextInput
              style={styles.modalInput}
              placeholder="Jam (contoh: 18:00) - opsional"
              value={taskTime}
              onChangeText={setTaskTime}
            />

            <Text style={styles.fieldLabel}>Sub-tugas</Text>
            {subtasks.map((s, index) => (
              <View key={index} style={styles.subtaskRow}>
                <TouchableOpacity onPress={() => toggleSubtaskField(index)} activeOpacity={0.7}>
                  <View style={[styles.subtaskCheckbox, s.done && styles.subtaskCheckboxDone]}>
                    {s.done && <Ionicons name="checkmark" size={11} color="#fff" />}
                  </View>
                </TouchableOpacity>
                <Text style={[styles.subtaskText, s.done && styles.subtaskTextDone]}>{s.title}</Text>
                <TouchableOpacity onPress={() => removeSubtaskField(index)} activeOpacity={0.7}>
                  <Ionicons name="close" size={16} color="#C6B8E8" />
                </TouchableOpacity>
              </View>
            ))}
            <View style={styles.addSubtaskRow}>
              <TextInput
                style={styles.addSubtaskInput}
                placeholder="Tambah sub-tugas..."
                value={newSubtaskText}
                onChangeText={setNewSubtaskText}
                onSubmitEditing={addSubtaskField}
              />
              <TouchableOpacity onPress={addSubtaskField} style={styles.addSubtaskButton} activeOpacity={0.7}>
                <Ionicons name="add" size={18} color="#8B6FD1" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalButtonRow}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setModalVisible(false)}
                activeOpacity={0.7}
              >
                <Text style={styles.modalCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveButton} onPress={saveTask} activeOpacity={0.7}>
                <Text style={styles.modalSaveText}>Simpan</Text>
              </TouchableOpacity>
            </View>

            {editingId ? (
              <TouchableOpacity
                style={styles.modalDeleteButton}
                onPress={() => {
                  deleteTask(editingId);
                  setModalVisible(false);
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.modalDeleteText}>Hapus Tugas</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F3EBFF' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 12,
  },
  brand: { fontSize: 18, fontWeight: '700', color: '#8B6FD1' },
  brandSubtitle: { fontSize: 11, color: '#A794D1' },
  headerIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: { paddingHorizontal: 20, paddingBottom: 100 },
  pageTitle: { fontSize: 24, fontWeight: '700', color: '#3A2E5C' },
  pageSubtitle: { fontSize: 13, color: '#A794D1', marginBottom: 16 },
  summaryCard: {
    backgroundColor: '#E6DAF7',
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
  },
  summaryHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  summaryDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#8B6FD1' },
  summaryLabel: { fontSize: 10, fontWeight: '700', color: '#8B6FD1', letterSpacing: 0.5 },
  summaryValue: { fontSize: 22, fontWeight: '700', color: '#3A2E5C', marginBottom: 4 },
  summarySubtitle: { fontSize: 12, color: '#6B5A94' },
  filterTabs: {
    flexDirection: 'row',
    backgroundColor: '#EDE4FA',
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
  },
  filterTab: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  filterTabActive: { backgroundColor: '#8B6FD1' },
  filterTabText: { fontSize: 11, fontWeight: '600', color: '#8B6FD1' },
  filterTabTextActive: { color: '#fff' },
  searchRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#3A2E5C' },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  sortButtonActive: { backgroundColor: '#8B6FD1' },
  sortButtonText: { fontSize: 12, color: '#8B6FD1', fontWeight: '600' },
  sortButtonTextActive: { color: '#fff' },
  emptyState: { alignItems: 'center', marginTop: 50, paddingHorizontal: 40 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#3A2E5C', marginTop: 12 },
  emptySubtitle: { fontSize: 13, color: '#A794D1', marginTop: 4, textAlign: 'center' },
  taskCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  taskTopRow: { flexDirection: 'row', gap: 12 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#C6B8E8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxDone: { backgroundColor: '#8B6FD1', borderColor: '#8B6FD1' },
  taskTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 },
  taskTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: '#3A2E5C', marginRight: 8 },
  taskTitleDone: { textDecorationLine: 'line-through', color: '#B3A6D9' },
  priorityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  priorityDot: { width: 5, height: 5, borderRadius: 2.5 },
  priorityBadgeText: { fontSize: 10, fontWeight: '700' },
  doneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#E4F5EB',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  doneBadgeText: { fontSize: 10, fontWeight: '700', color: '#4A9B6E' },
  categoryBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 },
  categoryBadgeDot: { width: 6, height: 6, borderRadius: 3 },
  categoryBadgeText: { fontSize: 11, fontWeight: '600', color: '#8C7FAE' },
  taskDescription: { fontSize: 12, color: '#8C7FAE', marginBottom: 8 },
  progressBarBg: { height: 5, backgroundColor: '#EDE4FA', borderRadius: 3, marginBottom: 8 },
  progressBarFill: { height: 5, backgroundColor: '#4A9B6E', borderRadius: 3 },
  taskFooterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  footerItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  footerText: { fontSize: 11, color: '#A794D1' },
  fab: {
    position: 'absolute',
    right: 20,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#8B6FD1',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 5,
  },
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
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '85%' },
  modalTitle: { fontSize: 16, fontWeight: '700', color: '#3A2E5C', marginBottom: 16 },
  modalInput: { backgroundColor: '#F3EBFF', borderRadius: 12, padding: 14, marginBottom: 12, fontSize: 14 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#3A2E5C', marginBottom: 8 },
  priorityChipRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  priorityChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  priorityChipText: { fontSize: 12, fontWeight: '700' },
  categoryChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F3EBFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  categoryChipActive: { backgroundColor: '#3A2E5C' },
  categoryDot: { width: 7, height: 7, borderRadius: 4 },
  categoryChipText: { fontSize: 12, fontWeight: '600', color: '#8C7FAE' },
  categoryChipTextActive: { color: '#fff' },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F3EBFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  dateButtonText: { fontSize: 14, color: '#5B4A82', fontWeight: '500' },
  subtaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  subtaskCheckbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#C6B8E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtaskCheckboxDone: { backgroundColor: '#8B6FD1', borderColor: '#8B6FD1' },
  subtaskText: { flex: 1, fontSize: 13, color: '#3A2E5C' },
  subtaskTextDone: { textDecorationLine: 'line-through', color: '#B3A6D9' },
  addSubtaskRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  addSubtaskInput: {
    flex: 1,
    backgroundColor: '#F3EBFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  addSubtaskButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F3EBFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalButtonRow: { flexDirection: 'row', gap: 12, marginTop: 8 },
  modalCancelButton: { flex: 1, padding: 14, borderRadius: 12, backgroundColor: '#EDE4FA', alignItems: 'center' },
  modalCancelText: { color: '#8B6FD1', fontWeight: '600' },
  modalSaveButton: { flex: 1, padding: 14, borderRadius: 12, backgroundColor: '#8B6FD1', alignItems: 'center' },
  modalSaveText: { color: '#fff', fontWeight: '600' },
  modalDeleteButton: { marginTop: 14, alignItems: 'center' },
  modalDeleteText: { color: '#D9534F', fontWeight: '600', fontSize: 13 },
});