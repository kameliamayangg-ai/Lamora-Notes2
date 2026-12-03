import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as DocumentPicker from 'expo-document-picker';
import { supabase } from '../lib/supabase';
import TimeWheelPicker, { TimeField } from './ui/TimeWheelPicker';
import { COLORS, RADIUS, FONT, SHADOW } from '../lib/theme';

const PRIORITIES = [
  { key: 'rendah', label: 'Rendah', color: COLORS.success, bg: COLORS.successSoft },
  { key: 'sedang', label: 'Sedang', color: COLORS.warning, bg: COLORS.warningSoft },
  { key: 'tinggi', label: 'Tinggi', color: COLORS.danger, bg: COLORS.dangerSoft },
];

const CATEGORY_COLORS = [COLORS.primary, COLORS.success, COLORS.warning, COLORS.info, '#C14F8E'];

function toDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileIconFor(mimeType) {
  if (mimeType?.startsWith('image/')) return { name: 'image-outline', bg: COLORS.primarySoft, color: COLORS.primary };
  if (mimeType === 'application/pdf') return { name: 'document-text-outline', bg: COLORS.dangerSoft, color: COLORS.danger };
  return { name: 'document-outline', bg: COLORS.bgSubtle, color: COLORS.textSecondary };
}

export default function CreateTaskScreen({ onClose, onCreated }) {
  const insets = useSafeAreaInsets();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('sedang');

  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);

  const [dueDate, setDueDate] = useState(today);
  const [dueTime, setDueTime] = useState('17:00');
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [categories, setCategories] = useState([]);
  const [categoryId, setCategoryId] = useState(null);
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  const [subtasksExpanded, setSubtasksExpanded] = useState(false);
  const [subtasks, setSubtasks] = useState([]);
  const [newSubtaskText, setNewSubtaskText] = useState('');

  const [attachments, setAttachments] = useState([]); 
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchCategories();
  }, []);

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

  async function addCategory() {
    if (!newCategoryName.trim()) {
      setAddingCategory(false);
      return;
    }
    setSavingCategory(true);
    const { data: { user } } = await supabase.auth.getUser();
    const color = CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length];
    const { data, error } = await supabase
      .from('categories')
      .insert({ user_id: user.id, name: newCategoryName.trim(), color })
      .select()
      .single();
    setSavingCategory(false);
    if (error) {
      Alert.alert('Gagal menambah kategori', error.message);
      return;
    }
    setCategories([...categories, data]);
    setCategoryId(data.id);
    setNewCategoryName('');
    setAddingCategory(false);
  }

  function selectQuickDue(which) {
    if (which === 'today') setDueDate(new Date());
    if (which === 'tomorrow') setDueDate(tomorrow);
  }

  function addSubtaskField() {
    if (!newSubtaskText.trim()) return;
    setSubtasks([...subtasks, { title: newSubtaskText.trim(), done: false }]);
    setNewSubtaskText('');
  }

  function removeSubtaskField(index) {
    setSubtasks(subtasks.filter((_, i) => i !== index));
  }

  async function pickAttachment() {
    const result = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    for (const asset of result.assets) {
      const localId = `${Date.now()}-${asset.name}`;
      setAttachments((prev) => [
        ...prev,
        {
          localId,
          file_name: asset.name,
          file_size: asset.size || 0,
          mime_type: asset.mimeType || 'application/octet-stream',
          storage_path: null,
          uploading: true,
        },
      ]);

      try {
        const response = await fetch(asset.uri);
        const arrayBuffer = await response.arrayBuffer();
        const ext = asset.name.includes('.') ? asset.name.split('.').pop() : 'bin';
        const storagePath = `${user.id}/${localId}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from('task-attachments')
          .upload(storagePath, arrayBuffer, {
            contentType: asset.mimeType || 'application/octet-stream',
          });

        if (uploadError) throw uploadError;

        setAttachments((prev) =>
          prev.map((a) =>
            a.localId === localId ? { ...a, storage_path: storagePath, uploading: false } : a
          )
        );
      } catch (err) {
        Alert.alert('Gagal upload file', err.message);
        setAttachments((prev) => prev.filter((a) => a.localId !== localId));
      }
    }
  }

  async function removeAttachment(localId) {
    const attachment = attachments.find((a) => a.localId === localId);
    setAttachments(attachments.filter((a) => a.localId !== localId));
    if (attachment?.storage_path) {
      await supabase.storage.from('task-attachments').remove([attachment.storage_path]);
    }
  }

  async function handleSubmit() {
    if (!title.trim()) {
      Alert.alert('Judul tugas belum diisi');
      return;
    }
    if (attachments.some((a) => a.uploading)) {
      Alert.alert('Tunggu sebentar', 'Masih ada file yang sedang diupload.');
      return;
    }

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();

    const { data: newTask, error: taskError } = await supabase
      .from('tasks')
      .insert({
        user_id: user.id,
        title: title.trim(),
        description: description.trim() || null,
        priority,
        due_date: toDateString(dueDate),
        due_time: dueTime || null,
        subtasks,
        category_id: categoryId,
        is_done: false,
      })
      .select()
      .single();

    if (taskError) {
      setSaving(false);
      Alert.alert('Gagal membuat tugas', taskError.message);
      return;
    }

    if (attachments.length > 0) {
      const rows = attachments.map((a) => ({
        task_id: newTask.id,
        user_id: user.id,
        file_name: a.file_name,
        file_size: a.file_size,
        mime_type: a.mime_type,
        storage_path: a.storage_path,
      }));
      const { error: attachError } = await supabase.from('task_attachments').insert(rows);
      if (attachError) {
        Alert.alert('Tugas dibuat, tapi lampiran gagal tersimpan', attachError.message);
      }
    }

    setSaving(false);
    onCreated?.(newTask);
    onClose?.();
  }

  const dueLabel =
    isSameDay(dueDate, today) ? 'Hari Ini' : isSameDay(dueDate, tomorrow) ? 'Besok' : dueDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={onClose} style={styles.headerIconButton} activeOpacity={0.7}>
          <Ionicons name="close" size={24} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Buat Tugas</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Judul & deskripsi */}
        <View style={styles.card}>
          <Text style={styles.fieldLabel}>JUDUL TUGAS</Text>
          <TextInput
            style={styles.titleInput}
            placeholder="Apa yang ingin dikerjakan?"
            placeholderTextColor={COLORS.textMuted}
            value={title}
            onChangeText={setTitle}
            multiline
          />
          <Text style={[styles.fieldLabel, { marginTop: 16 }]}>CATATAN / DESKRIPSI</Text>
          <TextInput
            style={styles.descInput}
            placeholder="Tambahkan detail..."
            placeholderTextColor={COLORS.textMuted}
            value={description}
            onChangeText={setDescription}
            multiline
            textAlignVertical="top"
          />
        </View>

        {/* Tenggat, prioritas, kategori */}
        <View style={styles.card}>
          <Text style={styles.fieldLabel}>TENGGAT WAKTU</Text>
          <View style={styles.chipRow}>
            <TouchableOpacity
              style={[styles.dueChip, isSameDay(dueDate, today) && styles.dueChipActive]}
              onPress={() => selectQuickDue('today')}
              activeOpacity={0.7}
            >
              <Ionicons name="calendar-outline" size={16} color={isSameDay(dueDate, today) ? '#fff' : COLORS.primary} />
              <Text style={[styles.dueChipText, isSameDay(dueDate, today) && styles.dueChipTextActive]}>
                {isSameDay(dueDate, today) ? `${dueLabel}, ${dueTime}` : 'Hari Ini'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.dueChip, isSameDay(dueDate, tomorrow) && styles.dueChipActive]}
              onPress={() => selectQuickDue('tomorrow')}
              activeOpacity={0.7}
            >
              <Ionicons name="calendar-outline" size={16} color={isSameDay(dueDate, tomorrow) ? '#fff' : COLORS.primary} />
              <Text style={[styles.dueChipText, isSameDay(dueDate, tomorrow) && styles.dueChipTextActive]}>
                Besok
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.dueChip}
              onPress={() => setShowDatePicker(true)}
              activeOpacity={0.7}
            >
              <Ionicons name="calendar" size={16} color={COLORS.primary} />
              <Text style={styles.dueChipText}>Lainnya</Text>
            </TouchableOpacity>
          </View>

          {showDatePicker && (
            <DateTimePicker
              value={dueDate}
              mode="date"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              onChange={(event, selectedDate) => {
                setShowDatePicker(Platform.OS === 'ios');
                if (selectedDate) setDueDate(selectedDate);
              }}
            />
          )}

          <TimeField
            style={{ marginTop: 10 }}
            value={dueTime}
            placeholder="Pilih jam (opsional)"
            onPress={() => setShowTimePicker(true)}
          />

          <Text style={[styles.fieldLabel, { marginTop: 16 }]}>PRIORITAS</Text>
          <View style={styles.chipRow}>
            {PRIORITIES.map((p) => (
              <TouchableOpacity
                key={p.key}
                style={[
                  styles.priorityChip,
                  { borderColor: p.color },
                  priority === p.key && { backgroundColor: p.color },
                ]}
                onPress={() => setPriority(p.key)}
                activeOpacity={0.7}
              >
                <Text style={[styles.priorityChipText, { color: priority === p.key ? '#fff' : p.color }]}>
                  {p.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.fieldLabel, { marginTop: 16 }]}>KATEGORI</Text>
          <View style={styles.chipRowWrap}>
            {categories.map((c) => {
              const active = categoryId === c.id;
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[
                    styles.categoryChip,
                    active && { backgroundColor: c.color || COLORS.primary },
                  ]}
                  onPress={() => setCategoryId(active ? null : c.id)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.categoryDot, { backgroundColor: active ? '#fff' : c.color || COLORS.primary }]} />
                  <Text style={[styles.categoryChipText, active && styles.categoryChipTextActive]}>
                    {c.name}
                  </Text>
                </TouchableOpacity>
              );
            })}

            {addingCategory ? (
              <View style={styles.newCategoryRow}>
                <TextInput
                  style={styles.newCategoryInput}
                  placeholder="Nama kategori"
                  placeholderTextColor={COLORS.textMuted}
                  value={newCategoryName}
                  onChangeText={setNewCategoryName}
                  autoFocus
                  onSubmitEditing={addCategory}
                />
                {savingCategory ? (
                  <ActivityIndicator size="small" color={COLORS.primary} />
                ) : (
                  <TouchableOpacity onPress={addCategory} activeOpacity={0.7}>
                    <Ionicons name="checkmark" size={20} color={COLORS.primary} />
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <TouchableOpacity
                style={styles.addCategoryChip}
                onPress={() => setAddingCategory(true)}
                activeOpacity={0.7}
              >
                <Ionicons name="add" size={16} color={COLORS.primary} />
                <Text style={styles.addCategoryText}>Kategori Baru</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Subtask (collapsible) */}
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.collapsibleHeader}
            onPress={() => setSubtasksExpanded(!subtasksExpanded)}
            activeOpacity={0.7}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="list-outline" size={20} color={COLORS.primary} />
              <Text style={styles.collapsibleTitle}>
                Tambah sub-tugas (opsional) {subtasks.length > 0 ? `· ${subtasks.length}` : ''}
              </Text>
            </View>
            <Ionicons
              name={subtasksExpanded ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={COLORS.textMuted}
            />
          </TouchableOpacity>

          {subtasksExpanded && (
            <View style={{ marginTop: 16 }}>
              {subtasks.map((s, index) => (
                <View key={index} style={styles.subtaskRow}>
                  <View style={styles.subtaskDot} />
                  <Text style={styles.subtaskText}>{s.title}</Text>
                  <TouchableOpacity onPress={() => removeSubtaskField(index)} activeOpacity={0.7}>
                    <Ionicons name="close" size={18} color={COLORS.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
              <View style={styles.addSubtaskRow}>
                <TextInput
                  style={styles.addSubtaskInput}
                  placeholder="Tambah sub-tugas..."
                  placeholderTextColor={COLORS.textMuted}
                  value={newSubtaskText}
                  onChangeText={setNewSubtaskText}
                  onSubmitEditing={addSubtaskField}
                />
                <TouchableOpacity onPress={addSubtaskField} style={styles.addSubtaskButton} activeOpacity={0.7}>
                  <Ionicons name="add" size={20} color={COLORS.primary} />
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        {/* Lampiran */}
        <View style={styles.card}>
          <View style={styles.attachHeaderRow}>
            <Text style={styles.fieldLabel}>LAMPIRAN {attachments.length > 0 ? `(${attachments.length})` : ''}</Text>
            <TouchableOpacity onPress={pickAttachment} activeOpacity={0.7}>
              <Text style={styles.addFileLink}>+ Tambah File</Text>
            </TouchableOpacity>
          </View>

          {attachments.map((a) => {
            const icon = fileIconFor(a.mime_type);
            return (
              <View key={a.localId} style={styles.attachmentRow}>
                <View style={[styles.attachmentIcon, { backgroundColor: icon.bg }]}>
                  {a.uploading ? (
                    <ActivityIndicator size="small" color={icon.color} />
                  ) : (
                    <Ionicons name={icon.name} size={20} color={icon.color} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.attachmentName} numberOfLines={1}>{a.file_name}</Text>
                  <Text style={styles.attachmentSize}>
                    {a.uploading ? 'Mengupload...' : formatFileSize(a.file_size)}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => removeAttachment(a.localId)} activeOpacity={0.7}>
                  <Ionicons name="close-circle" size={20} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>
            );
          })}

          <TouchableOpacity style={styles.uploadButton} onPress={pickAttachment} activeOpacity={0.7}>
            <Ionicons name="cloud-upload-outline" size={20} color={COLORS.primary} />
            <Text style={styles.uploadButtonText}>Upload foto atau dokumen</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
        <TouchableOpacity
          style={[styles.submitButton, saving && { opacity: 0.7 }]}
          onPress={handleSubmit}
          disabled={saving}
          activeOpacity={0.8}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Ionicons name="checkmark-circle" size={20} color="#fff" />
              <Text style={styles.submitButtonText}>Buat Tugas</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <TimeWheelPicker
        visible={showTimePicker}
        title="Jam Tenggat"
        value={dueTime}
        fallback="17:00"
        allowClear={!!dueTime}
        onCancel={() => setShowTimePicker(false)}
        onClear={() => {
          setDueTime('');
          setShowTimePicker(false);
        }}
        onConfirm={(t) => {
          setDueTime(t);
          setShowTimePicker(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bgSubtle },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: COLORS.bgSubtle,
  },
  headerIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  
  container: { paddingHorizontal: 20, paddingBottom: 40, paddingTop: 8 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    ...SHADOW.card,
  },
  fieldLabel: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary, letterSpacing: 0.5, marginBottom: 10 },
  
  titleInput: { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary, padding: 0 },
  descInput: {
    backgroundColor: COLORS.bgSubtle,
    borderRadius: RADIUS.md,
    padding: 14,
    fontSize: 14,
    color: COLORS.textPrimary,
    minHeight: 80,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
  },
  
  chipRow: { flexDirection: 'row', gap: 10 },
  chipRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bgSubtle,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
  },
  dueChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  dueChipText: { fontSize: 13, fontWeight: '600', color: COLORS.primary },
  dueChipTextActive: { color: '#fff' },
  timeInput: {
    backgroundColor: COLORS.bgSubtle,
    borderRadius: RADIUS.md,
    padding: 14,
    fontSize: 14,
    color: COLORS.textPrimary,
    marginTop: 10,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
  },
  
  priorityChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  priorityChipText: { fontSize: 13, fontWeight: '700' },
  
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bgSubtle,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  categoryDot: { width: 8, height: 8, borderRadius: 4 },
  categoryChipText: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  categoryChipTextActive: { color: '#fff' },
  addCategoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderStyle: 'dashed',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: COLORS.primarySoft,
  },
  addCategoryText: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  newCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgSubtle,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
  },
  newCategoryInput: { fontSize: 13, color: COLORS.textPrimary, minWidth: 120 },
  
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  collapsibleTitle: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  
  subtaskRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  subtaskDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.primary },
  subtaskText: { flex: 1, fontSize: 14, color: COLORS.textPrimary },
  addSubtaskRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  addSubtaskInput: {
    flex: 1,
    backgroundColor: COLORS.bgSubtle,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    color: COLORS.textPrimary,
  },
  addSubtaskButton: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  attachHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  addFileLink: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  attachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.bgSubtle,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
  },
  attachmentIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  attachmentName: { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary },
  attachmentSize: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  uploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderStyle: 'dashed',
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    marginTop: 8,
    backgroundColor: COLORS.primarySoft,
  },
  uploadButtonText: { fontSize: 14, fontWeight: '600', color: COLORS.primary },
  
  footer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    backgroundColor: COLORS.bgSubtle,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 16,
    ...SHADOW.card,
  },
  submitButtonText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});