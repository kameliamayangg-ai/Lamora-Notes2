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

// Sama persis dengan TasksScreen supaya badge & mapping warna konsisten di seluruh app
const PRIORITIES = [
  { key: 'rendah', label: 'Rendah', color: '#4A9B6E', bg: '#E4F5EB' },
  { key: 'sedang', label: 'Sedang', color: '#D19B4F', bg: '#FBF0DE' },
  { key: 'tinggi', label: 'Tinggi', color: '#E05C5C', bg: '#FCE4E4' },
];

const CATEGORY_COLORS = ['#8B6FD1', '#4A9B6E', '#D19B4F', '#5B9BD1', '#D15B9B'];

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
  if (mimeType?.startsWith('image/')) return { name: 'image-outline', bg: '#EDE4FA', color: '#8B6FD1' };
  if (mimeType === 'application/pdf') return { name: 'document-text-outline', bg: '#FCE4E4', color: '#E05C5C' };
  return { name: 'document-outline', bg: '#EDE4FA', color: '#8B6FD1' };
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
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [categories, setCategories] = useState([]);
  const [categoryId, setCategoryId] = useState(null);
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  const [subtasksExpanded, setSubtasksExpanded] = useState(false);
  const [subtasks, setSubtasks] = useState([]);
  const [newSubtaskText, setNewSubtaskText] = useState('');

  const [attachments, setAttachments] = useState([]); // {localId, file_name, file_size, mime_type, storage_path, uploading}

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
        // Task-nya sudah kebentuk; lampiran gagal disimpan tapi jangan blokir user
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
          <Ionicons name="close" size={20} color="#3A2E5C" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Buat Tugas</Text>
        <TouchableOpacity style={styles.headerIconButton} activeOpacity={0.7}>
          <Ionicons name="ellipsis-horizontal" size={20} color="#3A2E5C" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Judul & deskripsi */}
        <View style={styles.card}>
          <Text style={styles.fieldLabel}>JUDUL TUGAS</Text>
          <TextInput
            style={styles.titleInput}
            placeholder="Judul tugas"
            placeholderTextColor="#C6B8E8"
            value={title}
            onChangeText={setTitle}
            multiline
          />
          <Text style={[styles.fieldLabel, { marginTop: 14 }]}>CATATAN / DESKRIPSI</Text>
          <TextInput
            style={styles.descInput}
            placeholder="Tambahkan catatan..."
            placeholderTextColor="#B3A6D9"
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
              <Ionicons
                name="calendar-outline"
                size={14}
                color={isSameDay(dueDate, today) ? '#fff' : '#8B6FD1'}
              />
              <Text style={[styles.dueChipText, isSameDay(dueDate, today) && styles.dueChipTextActive]}>
                {isSameDay(dueDate, today) ? `${dueLabel}, ${dueTime}` : 'Hari Ini'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.dueChip, isSameDay(dueDate, tomorrow) && styles.dueChipActive]}
              onPress={() => selectQuickDue('tomorrow')}
              activeOpacity={0.7}
            >
              <Ionicons
                name="calendar-outline"
                size={14}
                color={isSameDay(dueDate, tomorrow) ? '#fff' : '#8B6FD1'}
              />
              <Text style={[styles.dueChipText, isSameDay(dueDate, tomorrow) && styles.dueChipTextActive]}>
                Besok
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.dueChip}
              onPress={() => setShowDatePicker(true)}
              activeOpacity={0.7}
            >
              <Ionicons name="calendar" size={14} color="#8B6FD1" />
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

          <TextInput
            style={styles.timeInput}
            placeholder="Jam (contoh: 17:00) - opsional"
            placeholderTextColor="#B3A6D9"
            value={dueTime}
            onChangeText={setDueTime}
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
                    active && { backgroundColor: c.color || '#8B6FD1' },
                  ]}
                  onPress={() => setCategoryId(active ? null : c.id)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.categoryDot, { backgroundColor: active ? '#fff' : c.color || '#8B6FD1' }]} />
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
                  placeholderTextColor="#B3A6D9"
                  value={newCategoryName}
                  onChangeText={setNewCategoryName}
                  autoFocus
                  onSubmitEditing={addCategory}
                />
                {savingCategory ? (
                  <ActivityIndicator size="small" color="#8B6FD1" />
                ) : (
                  <TouchableOpacity onPress={addCategory} activeOpacity={0.7}>
                    <Ionicons name="checkmark" size={18} color="#8B6FD1" />
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <TouchableOpacity
                style={styles.addCategoryChip}
                onPress={() => setAddingCategory(true)}
                activeOpacity={0.7}
              >
                <Ionicons name="add" size={14} color="#8B6FD1" />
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
              <Ionicons name="checkmark-circle-outline" size={18} color="#8B6FD1" />
              <Text style={styles.collapsibleTitle}>
                Tambah subtask (opsional){subtasks.length > 0 ? ` · ${subtasks.length}` : ''}
              </Text>
            </View>
            <Ionicons
              name={subtasksExpanded ? 'chevron-down' : 'chevron-forward'}
              size={16}
              color="#B3A6D9"
            />
          </TouchableOpacity>

          {subtasksExpanded && (
            <View style={{ marginTop: 12 }}>
              {subtasks.map((s, index) => (
                <View key={index} style={styles.subtaskRow}>
                  <View style={styles.subtaskDot} />
                  <Text style={styles.subtaskText}>{s.title}</Text>
                  <TouchableOpacity onPress={() => removeSubtaskField(index)} activeOpacity={0.7}>
                    <Ionicons name="close" size={16} color="#C6B8E8" />
                  </TouchableOpacity>
                </View>
              ))}
              <View style={styles.addSubtaskRow}>
                <TextInput
                  style={styles.addSubtaskInput}
                  placeholder="Tambah sub-tugas..."
                  placeholderTextColor="#B3A6D9"
                  value={newSubtaskText}
                  onChangeText={setNewSubtaskText}
                  onSubmitEditing={addSubtaskField}
                />
                <TouchableOpacity onPress={addSubtaskField} style={styles.addSubtaskButton} activeOpacity={0.7}>
                  <Ionicons name="add" size={18} color="#8B6FD1" />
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
                    <Ionicons name={icon.name} size={18} color={icon.color} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.attachmentName} numberOfLines={1}>{a.file_name}</Text>
                  <Text style={styles.attachmentSize}>
                    {a.uploading ? 'Mengupload...' : formatFileSize(a.file_size)}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => removeAttachment(a.localId)} activeOpacity={0.7}>
                  <Ionicons name="close" size={16} color="#C6B8E8" />
                </TouchableOpacity>
              </View>
            );
          })}

          <TouchableOpacity style={styles.uploadButton} onPress={pickAttachment} activeOpacity={0.7}>
            <Ionicons name="attach-outline" size={16} color="#8B6FD1" />
            <Text style={styles.uploadButtonText}>Upload foto atau dokumen baru</Text>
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
              <Ionicons name="checkmark" size={18} color="#fff" />
              <Text style={styles.submitButtonText}>Buat Tugas</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F3EBFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#3A2E5C' },
  container: { paddingHorizontal: 20, paddingBottom: 40, paddingTop: 8 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 1,
  },
  fieldLabel: { fontSize: 10, fontWeight: '700', color: '#A794D1', letterSpacing: 0.5, marginBottom: 8 },
  titleInput: { fontSize: 18, fontWeight: '700', color: '#3A2E5C', padding: 0 },
  descInput: {
    backgroundColor: '#F3EBFF',
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    color: '#3A2E5C',
    minHeight: 70,
  },
  chipRow: { flexDirection: 'row', gap: 8 },
  chipRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F3EBFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dueChipActive: { backgroundColor: '#8B6FD1' },
  dueChipText: { fontSize: 12, fontWeight: '600', color: '#8B6FD1' },
  dueChipTextActive: { color: '#fff' },
  timeInput: {
    backgroundColor: '#F3EBFF',
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    color: '#3A2E5C',
    marginTop: 10,
  },
  priorityChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  priorityChipText: { fontSize: 12, fontWeight: '700' },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F3EBFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  categoryDot: { width: 6, height: 6, borderRadius: 3 },
  categoryChipText: { fontSize: 12, fontWeight: '600', color: '#5B4A82' },
  categoryChipTextActive: { color: '#fff' },
  addCategoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#D9CCF2',
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  addCategoryText: { fontSize: 12, fontWeight: '600', color: '#8B6FD1' },
  newCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F3EBFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  newCategoryInput: { fontSize: 12, color: '#3A2E5C', minWidth: 100 },
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  collapsibleTitle: { fontSize: 13, fontWeight: '600', color: '#5B4A82' },
  subtaskRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  subtaskDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#C6B8E8' },
  subtaskText: { flex: 1, fontSize: 13, color: '#3A2E5C' },
  addSubtaskRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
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
  attachHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  addFileLink: { fontSize: 12, fontWeight: '700', color: '#8B6FD1' },
  attachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8F5FE',
    borderRadius: 12,
    padding: 10,
    marginTop: 8,
  },
  attachmentIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  attachmentName: { fontSize: 12, fontWeight: '600', color: '#3A2E5C' },
  attachmentSize: { fontSize: 11, color: '#A794D1', marginTop: 2 },
  uploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#D9CCF2',
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 10,
  },
  uploadButtonText: { fontSize: 12, fontWeight: '600', color: '#8B6FD1' },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: '#F3EBFF',
    borderTopWidth: 1,
    borderTopColor: '#EDE4FA',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#5B4FE0',
    borderRadius: 16,
    paddingVertical: 16,
  },
  submitButtonText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});