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
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { supabase } from '../lib/supabase';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT, useLocale } from '../lib/i18n';
// Sesuaikan path import ini jika TasksScreen ada di dalam folder components
import BottomNav from '../components/ui/BottomNav'; 

const priorities = (T) => [
  { key: 'darurat', label: 'Darurat', color: '#B42318', bg: T.dangerSoft },
  { key: 'tinggi', label: 'Tinggi', color: T.danger, bg: T.dangerSoft },
  { key: 'sedang', label: 'Sedang', color: T.warning, bg: T.warningSoft },
  { key: 'rendah', label: 'Rendah', color: T.success, bg: T.successSoft },
];

function getPriorityInfo(key, T) {
  const list = priorities(T);
  return list.find((p) => p.key === key) || list[1];
}

// Status tiga tahap: 'todo' | 'in_progress' | 'done' (is_done tetap jadi acuan "selesai")
function taskStatus(task) {
  if (task.is_done) return 'done';
  return task.status === 'in_progress' ? 'in_progress' : 'todo';
}

function toDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDueLabel(dateStr, timeStr, t, locale) {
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
  if (isSameDay(date, today)) label = t('tasks.today');
  else if (isSameDay(date, tomorrow)) label = t('tasks.tomorrow');
  else label = date.toLocaleDateString(locale, { day: 'numeric', month: 'short' });

  return timeStr ? `${label}, ${timeStr}` : label;
}

function formatCompletedTime(completedAt, locale) {
  if (!completedAt) return '';
  return new Date(completedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

export default function TasksScreen({ onNavigate, activeTab, onAddTask }) {
  const T = useTheme();
  const t = useT();
  const locale = useLocale();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [tasks, setTasks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('todo'); 
  const [searchQuery, setSearchQuery] = useState('');
  const [sortByPriority, setSortByPriority] = useState(false);

  // State untuk Modal Edit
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
  const [taskStatusSel, setTaskStatusSel] = useState('todo');
  const [taskOrigStatus, setTaskOrigStatus] = useState('todo');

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

  function openEditTask(task) {
    setEditingId(task.id);
    setTaskTitle(task.title || '');
    setTaskDesc(task.description || '');
    setTaskPriority(task.priority || 'sedang');
    setTaskStatusSel(taskStatus(task));
    setTaskOrigStatus(taskStatus(task));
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

    // status hanya dikirim kalau diubah (aman walau kolom status belum ada)
    if (taskStatusSel !== taskOrigStatus) payload.status = taskStatusSel;

    const { error } = await supabase.from('tasks').update(payload).eq('id', editingId);
    if (error) Alert.alert(t('common.failed'), error.message);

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

  // Ketuk pil status di kartu: pindah antara Belum <-> Proses
  async function setStage(task, next) {
    setTasks((prev) => prev.map((x) => (x.id === task.id ? { ...x, status: next } : x)));
    const { error } = await supabase.from('tasks').update({ status: next }).eq('id', task.id);
    if (error) {
      Alert.alert(t('common.failed'), error.message);
      fetchTasks();
    }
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
  const progressCount = tasks.filter((t) => taskStatus(t) === 'in_progress').length;
  const todoCount = tasks.filter((t) => taskStatus(t) === 'todo').length;

  const processedTasks = useMemo(() => {
    let list = [...tasks];

    if (filter === 'todo') list = list.filter((t) => taskStatus(t) === 'todo');
    if (filter === 'proses') list = list.filter((t) => taskStatus(t) === 'in_progress');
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
      const order = { darurat: 0, tinggi: 1, sedang: 2, rendah: 3 };
      list.sort((a, b) => (order[a.priority] ?? 2) - (order[b.priority] ?? 2));
    }

    return list;
  }, [tasks, filter, searchQuery, sortByPriority]);

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <View>
          <Text style={styles.brand}>Lamora</Text>
          <Text style={styles.brandSubtitle}>{t('tasks.mine')}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity style={styles.headerIconButton} activeOpacity={0.7}>
            <Ionicons name="notifications-outline" size={20} color={T.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerIconButton} activeOpacity={0.7}>
            <Ionicons name="menu-outline" size={20} color={T.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>{t('tasks.pageTitle')}</Text>
        <Text style={styles.pageSubtitle}>{t('tasks.pageSub')}</Text>

        {/* SUMMARY CARD BARU */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryHeaderRow}>
            <View style={styles.summaryDot} />
            <Text style={styles.summaryLabel}>{t('tasks.summary')}</Text>
          </View>
          <Text style={styles.summaryValue}>{t('tasks.active', { n: activeCount })}</Text>
          <Text style={styles.summarySubtitle}>
            {t('tasks.doneToday', { n: doneTodayCount })}
          </Text>
        </View>

        <View style={styles.filterTabs}>
          {[
            { key: 'semua', label: t('tasks.fAll', { n: tasks.length }) },
            { key: 'todo', label: t('tasks.fTodo', { n: todoCount }) },
            { key: 'proses', label: t('tasks.fProgress', { n: progressCount }) },
            { key: 'selesai', label: t('tasks.fDone', { n: doneCount }) },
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
            <Ionicons name="search" size={18} color={T.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder={t('tasks.search')}
              placeholderTextColor={T.textMuted}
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
              size={16}
              color={sortByPriority ? '#fff' : T.primary}
            />
            <Text style={[styles.sortButtonText, sortByPriority && styles.sortButtonTextActive]}>
              {t('prio.title')}
            </Text>
          </TouchableOpacity>
        </View>

        {!loading && processedTasks.length === 0 && (
          <View style={styles.emptyState}>
            <Ionicons name="checkbox-outline" size={48} color={T.border} />
            <Text style={styles.emptyTitle}>{t('tasks.emptyTitle')}</Text>
            <Text style={styles.emptySubtitle}>{t('tasks.emptySub')}</Text>
          </View>
        )}

        {processedTasks.map((task) => {
          const priorityInfo = getPriorityInfo(task.priority, T);
          const st = taskStatus(task);
          const category = task.category_id ? categoryMap[task.category_id] : null;
          const subtaskList = Array.isArray(task.subtasks) ? task.subtasks : [];
          const doneSubtasks = subtaskList.filter((s) => s.done).length;
          const totalSubtasks = subtaskList.length;
          const progress = totalSubtasks > 0 ? (doneSubtasks / totalSubtasks) * 100 : task.is_done ? 100 : 0;
          const dueLabel = formatDueLabel(task.due_date, task.due_time, t, locale);

          return (
            <TouchableOpacity
              key={task.id}
              style={styles.taskCard}
              onPress={() => openEditTask(task)}
              onLongPress={() => deleteTask(task.id)}
              activeOpacity={0.8}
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
                      <View style={[styles.badge, { backgroundColor: T.successSoft }]}>
                        <Ionicons name="checkmark" size={10} color={T.success} />
                        <Text style={[styles.badgeText, { color: T.success }]}>{t('tasks.doneBadge')}</Text>
                      </View>
                    ) : (
                      <View style={[styles.badge, { backgroundColor: priorityInfo.bg }]}>
                        <View style={[styles.priorityDot, { backgroundColor: priorityInfo.color }]} />
                        <Text style={[styles.badgeText, { color: priorityInfo.color }]}>
                          {t('prio.' + priorityInfo.key)}
                        </Text>
                      </View>
                    )}
                  </View>

                  {!task.is_done && (
                    <TouchableOpacity
                      style={[styles.statusPill, st === 'in_progress' && styles.statusPillOn]}
                      onPress={() => setStage(task, st === 'in_progress' ? 'todo' : 'in_progress')}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name={st === 'in_progress' ? 'play-circle' : 'ellipse-outline'}
                        size={12}
                        color={st === 'in_progress' ? '#fff' : T.textSecondary}
                      />
                      <Text style={[styles.statusPillText, st === 'in_progress' && { color: '#fff' }]}>
                        {t(st === 'in_progress' ? 'tasks.stProgress' : 'tasks.stTodo')}
                      </Text>
                    </TouchableOpacity>
                  )}

                  {category && (
                    <View style={styles.categoryBadgeRow}>
                      <View style={[styles.categoryBadgeDot, { backgroundColor: category.color || T.primary }]} />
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
                          task.is_done && { backgroundColor: T.primary },
                        ]}
                      />
                    </View>
                  )}

                  <View style={styles.taskFooterRow}>
                    {totalSubtasks > 0 ? (
                      <View style={styles.footerItem}>
                        <Ionicons name="list-outline" size={14} color={T.textMuted} />
                        <Text style={styles.footerText}>
                          {t('tasks.subtasks', { done: doneSubtasks, total: totalSubtasks })}
                        </Text>
                      </View>
                    ) : task.is_done ? (
                      <View style={styles.footerItem}>
                        <Ionicons name="checkmark-circle-outline" size={14} color={T.textMuted} />
                        <Text style={styles.footerText}>{t('tasks.allDone')}</Text>
                      </View>
                    ) : (
                      <View />
                    )}

                    {task.is_done ? (
                      <Text style={styles.footerText}>
                        {t('tasks.completedAt', { time: formatCompletedTime(task.completed_at, locale) })}
                      </Text>
                    ) : dueLabel ? (
                      <View style={styles.footerItem}>
                        <Ionicons name="time-outline" size={14} color={T.textMuted} />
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

      {/* FAB Tambah Tugas */}
      <TouchableOpacity
        style={[styles.fab, { bottom: insets.bottom + 90 }]}
        onPress={onAddTask}
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={24} color="#fff" />
      </TouchableOpacity>

      <BottomNav activeTab={activeTab} onNavigate={onNavigate} />

      {/* MODAL EDIT TUGAS */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalContent} contentContainerStyle={{ paddingBottom: 40 }}>
            <Text style={styles.modalTitle}>{t('tasks.edit')}</Text>

            <TextInput
              style={styles.modalInput}
              placeholder={t('tasks.titlePh')}
              placeholderTextColor={T.textMuted}
              value={taskTitle}
              onChangeText={setTaskTitle}
            />

            <TextInput
              style={[styles.modalInput, { height: 80, textAlignVertical: 'top' }]}
              placeholder={t('tasks.descPh')}
              placeholderTextColor={T.textMuted}
              value={taskDesc}
              onChangeText={setTaskDesc}
              multiline
            />

            <Text style={styles.fieldLabel}>{t('prio.title')}</Text>
            <View style={styles.priorityChipRow}>
              {priorities(T).map((p) => (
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
                    {t('prio.' + p.key)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>{t('tasks.statusLabel')}</Text>
            <View style={styles.priorityChipRow}>
              {[
                { key: 'todo', label: t('tasks.stTodo'), color: T.textSecondary },
                { key: 'in_progress', label: t('tasks.stProgress'), color: T.info },
                { key: 'done', label: t('tasks.stDone'), color: T.success },
              ].map((o) => (
                <TouchableOpacity
                  key={o.key}
                  style={[
                    styles.priorityChip,
                    { borderColor: o.color },
                    taskStatusSel === o.key && { backgroundColor: o.color },
                  ]}
                  onPress={() => setTaskStatusSel(o.key)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.priorityChipText, { color: taskStatusSel === o.key ? '#fff' : o.color }]}>
                    {o.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {categories.length > 0 && (
              <>
                <Text style={styles.fieldLabel}>{t('tasks.category')}</Text>
                <View style={styles.categoryChipRow}>
                  {categories.map((c) => (
                    <TouchableOpacity
                      key={c.id}
                      style={[
                        styles.categoryChip,
                        taskCategoryId === c.id && { backgroundColor: T.primary, borderColor: T.primary },
                      ]}
                      onPress={() =>
                        setTaskCategoryId((prev) => (prev === c.id ? null : c.id))
                      }
                      activeOpacity={0.7}
                    >
                      <View style={[styles.categoryDot, { backgroundColor: taskCategoryId === c.id ? '#fff' : (c.color || T.primary) }]} />
                      <Text
                        style={[
                          styles.categoryChipText,
                          taskCategoryId === c.id && { color: '#fff' },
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
              <Ionicons name="calendar-outline" size={18} color={T.primary} />
              <Text style={styles.dateButtonText}>
                {taskDate.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}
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
              placeholder={t('tasks.timePh')}
              placeholderTextColor={T.textMuted}
              value={taskTime}
              onChangeText={setTaskTime}
            />

            <Text style={styles.fieldLabel}>{t('tasks.subLabel')}</Text>
            {subtasks.map((s, index) => (
              <View key={index} style={styles.subtaskRow}>
                <TouchableOpacity onPress={() => toggleSubtaskField(index)} activeOpacity={0.7}>
                  <View style={[styles.subtaskCheckbox, s.done && styles.subtaskCheckboxDone]}>
                    {s.done && <Ionicons name="checkmark" size={12} color="#fff" />}
                  </View>
                </TouchableOpacity>
                <Text style={[styles.subtaskText, s.done && styles.subtaskTextDone]}>{s.title}</Text>
                <TouchableOpacity onPress={() => removeSubtaskField(index)} activeOpacity={0.7}>
                  <Ionicons name="close" size={18} color={T.textMuted} />
                </TouchableOpacity>
              </View>
            ))}
            <View style={styles.addSubtaskRow}>
              <TextInput
                style={styles.addSubtaskInput}
                placeholder={t('tasks.addSubPh')}
                placeholderTextColor={T.textMuted}
                value={newSubtaskText}
                onChangeText={setNewSubtaskText}
                onSubmitEditing={addSubtaskField}
              />
              <TouchableOpacity onPress={addSubtaskField} style={styles.addSubtaskButton} activeOpacity={0.7}>
                <Ionicons name="add" size={20} color={T.primary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalButtonRow}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setModalVisible(false)}
                activeOpacity={0.7}
              >
                <Text style={styles.modalCancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveButton} onPress={saveTask} activeOpacity={0.8}>
                <Text style={styles.modalSaveText}>{t('tasks.save')}</Text>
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
                <Text style={styles.modalDeleteText}>{t('tasks.deleteTask')}</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  brand: { fontSize: T.fs(18), fontWeight: '700', color: T.primary },
  brandSubtitle: { fontSize: T.fs(12), color: T.textSecondary },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: T.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: { paddingHorizontal: 20, paddingBottom: 100 },
  
  pageTitle: { fontSize: T.fs(24), fontWeight: '800', color: T.textPrimary },
  pageSubtitle: { fontSize: T.fs(14), color: T.textSecondary, marginBottom: 20 },
  
  summaryCard: {
    backgroundColor: T.primarySoft, // Menggunakan warna soft, bukan ungu gelap
    borderRadius: RADIUS.lg,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: T.primary + '20', 
  },
  summaryHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  summaryDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: T.primary },
  summaryLabel: { fontSize: T.fs(11), fontWeight: '700', color: T.primary, letterSpacing: 0.5 },
  summaryValue: { fontSize: T.fs(24), fontWeight: '800', color: T.textPrimary, marginBottom: 4 },
  summarySubtitle: { fontSize: T.fs(13), color: T.textSecondary },
  
  filterTabs: {
    flexDirection: 'row',
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    padding: 4,
    marginBottom: 16,
  },
  filterTab: { flex: 1, paddingVertical: 10, borderRadius: RADIUS.sm, alignItems: 'center' },
  filterTabActive: { backgroundColor: '#fff', ...SHADOW.card }, // Tab aktif jadi putih bersih
  filterTabText: { fontSize: T.fs(11), fontWeight: '600', color: T.textSecondary },
  filterTabTextActive: { color: T.primary },
  
  searchRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  searchInput: { flex: 1, fontSize: T.fs(14), color: T.textPrimary },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  sortButtonActive: { backgroundColor: T.primary, borderColor: T.primary },
  sortButtonText: { fontSize: T.fs(13), color: T.primary, fontWeight: '600' },
  sortButtonTextActive: { color: '#fff' },
  
  emptyState: { alignItems: 'center', marginTop: 60, paddingHorizontal: 40 },
  emptyTitle: { fontSize: T.fs(16), fontWeight: '700', color: T.textPrimary, marginTop: 16 },
  emptySubtitle: { fontSize: T.fs(14), color: T.textSecondary, marginTop: 6, textAlign: 'center' },
  
  taskCard: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  taskTopRow: { flexDirection: 'row', gap: 14 },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12, // Bulat sempurna
    borderWidth: 2,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxDone: { backgroundColor: T.primary, borderColor: T.primary },
  taskTitleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 4 },
  taskTitle: { flex: 1, fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary, marginRight: 10 },
  taskTitleDone: { textDecorationLine: 'line-through', color: T.textMuted },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 6,
  },
  statusPillOn: { backgroundColor: T.info },
  statusPillText: { fontSize: T.fs(11), fontWeight: '700', color: T.textSecondary },
  priorityDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: T.fs(10), fontWeight: '700' },
  categoryBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  categoryBadgeDot: { width: 8, height: 8, borderRadius: 4 },
  categoryBadgeText: { fontSize: T.fs(12), fontWeight: '600', color: T.textSecondary },
  taskDescription: { fontSize: T.fs(13), color: T.textSecondary, marginBottom: 10 },
  progressBarBg: { height: 6, backgroundColor: T.bgSubtle, borderRadius: 3, marginBottom: 10, overflow: 'hidden' },
  progressBarFill: { height: 6, backgroundColor: T.success, borderRadius: 3 },
  taskFooterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  footerItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  footerText: { fontSize: T.fs(12), color: T.textMuted, fontWeight: '500' },
  
  fab: {
    position: 'absolute',
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: T.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },

  // MODAL STYLES
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: T.surface, borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: 24, maxHeight: '90%' },
  modalTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary, marginBottom: 20 },
  modalInput: { backgroundColor: T.bgSubtle, borderWidth: 1, borderColor: T.borderSoft, borderRadius: RADIUS.md, padding: 14, marginBottom: 14, fontSize: T.fs(15), color: T.textPrimary },
  fieldLabel: { fontSize: T.fs(13), fontWeight: '700', color: T.textPrimary, marginBottom: 10 },
  priorityChipRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  priorityChip: { flex: 1, paddingVertical: 10, borderRadius: RADIUS.md, borderWidth: 1.5, alignItems: 'center' },
  priorityChipText: { fontSize: T.fs(13), fontWeight: '700' },
  categoryChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  categoryChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: T.bgSubtle, borderWidth: 1, borderColor: T.borderSoft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.pill },
  categoryDot: { width: 8, height: 8, borderRadius: 4 },
  categoryChipText: { fontSize: T.fs(13), fontWeight: '600', color: T.textSecondary },
  dateButton: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: T.bgSubtle, borderWidth: 1, borderColor: T.borderSoft, borderRadius: RADIUS.md, padding: 14, marginBottom: 14 },
  dateButtonText: { fontSize: T.fs(15), color: T.textPrimary, fontWeight: '500' },
  subtaskRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  subtaskCheckbox: { width: 20, height: 20, borderRadius: 6, borderWidth: 2, borderColor: T.border, alignItems: 'center', justifyContent: 'center' },
  subtaskCheckboxDone: { backgroundColor: T.primary, borderColor: T.primary },
  subtaskText: { flex: 1, fontSize: T.fs(14), color: T.textPrimary },
  subtaskTextDone: { textDecorationLine: 'line-through', color: T.textMuted },
  addSubtaskRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 20 },
  addSubtaskInput: { flex: 1, backgroundColor: T.bgSubtle, borderWidth: 1, borderColor: T.borderSoft, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: T.fs(14), color: T.textPrimary },
  addSubtaskButton: { width: 44, height: 44, borderRadius: RADIUS.md, backgroundColor: T.primarySoft, alignItems: 'center', justifyContent: 'center' },
  modalButtonRow: { flexDirection: 'row', gap: 12, marginTop: 10 },
  modalCancelButton: { flex: 1, padding: 16, borderRadius: RADIUS.md, backgroundColor: T.bgSubtle, alignItems: 'center' },
  modalCancelText: { color: T.textSecondary, fontWeight: '700', fontSize: T.fs(15) },
  modalSaveButton: { flex: 1, padding: 16, borderRadius: RADIUS.md, backgroundColor: T.primary, alignItems: 'center' },
  modalSaveText: { color: '#fff', fontWeight: '700', fontSize: T.fs(15) },
  modalDeleteButton: { marginTop: 20, alignItems: 'center', padding: 10 },
  modalDeleteText: { color: T.danger, fontWeight: '700', fontSize: T.fs(14) },
});