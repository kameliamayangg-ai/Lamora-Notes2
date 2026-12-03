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
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT, useLocale } from '../lib/i18n';
import { usePremium, ensureQuota } from '../lib/premium';

const priorities = (T) => [
  { key: 'rendah', label: 'Rendah', color: T.success, bg: T.successSoft },
  { key: 'sedang', label: 'Sedang', color: T.warning, bg: T.warningSoft },
  { key: 'tinggi', label: 'Tinggi', color: T.danger, bg: T.dangerSoft },
  { key: 'darurat', label: 'Darurat', color: '#B42318', bg: T.dangerSoft },
];

const categoryColors = (T) => [T.primary, T.success, T.warning, T.info, '#C14F8E'];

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

function fileIconFor(mimeType, T) {
  if (mimeType?.startsWith('image/')) return { name: 'image-outline', bg: T.primarySoft, color: T.primary };
  if (mimeType === 'application/pdf') return { name: 'document-text-outline', bg: T.dangerSoft, color: T.danger };
  return { name: 'document-outline', bg: T.bgSubtle, color: T.textSecondary };
}

export default function CreateTaskScreen({ onClose, onCreated }) {
  const T = useTheme();
  const t = useT();
  const locale = useLocale();
  const { isPremium } = usePremium();
  const styles = useThemedStyles(makeStyles);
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
    const palette = categoryColors(T);
    const color = palette[categories.length % palette.length];
    const { data, error } = await supabase
      .from('categories')
      .insert({ user_id: user.id, name: newCategoryName.trim(), color })
      .select()
      .single();
    setSavingCategory(false);
    if (error) {
      Alert.alert(t('create.addCatFail'), error.message);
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
        // Paket gratis: batas unggahan file per hari
        const okQuota = await ensureQuota({
          isPremium,
          feature: 'file_upload',
          limitKey: 'filesPerDay',
          locale,
        });
        if (!okQuota) {
          const quotaErr = new Error('quota');
          quotaErr.quota = true;
          throw quotaErr;
        }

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
        if (!err.quota) Alert.alert(t('create.uploadFail'), err.message);
        setAttachments((prev) => prev.filter((a) => a.localId !== localId));
        if (err.quota) break; // kuota habis: sisa file di pilihan ini dibatalkan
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
      Alert.alert(t('create.noTitle'));
      return;
    }
    if (attachments.some((a) => a.uploading)) {
      Alert.alert(t('create.waitTitle'), t('create.waitMsg'));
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
      Alert.alert(t('create.createFail'), taskError.message);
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
        Alert.alert(t('create.attachFail'), attachError.message);
      }
    }

    setSaving(false);
    onCreated?.(newTask);
    onClose?.();
  }

  const dueLabel =
    isSameDay(dueDate, today) ? t('create.todayCap') : isSameDay(dueDate, tomorrow) ? t('create.tomorrowCap') : dueDate.toLocaleDateString(locale, { day: 'numeric', month: 'short' });

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={onClose} style={styles.headerIconButton} activeOpacity={0.7}>
          <Ionicons name="close" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('create.title')}</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Judul & deskripsi */}
        <View style={styles.card}>
          <Text style={styles.fieldLabel}>{t('create.label')}</Text>
          <TextInput
            style={styles.titleInput}
            placeholder={t('create.titlePh')}
            placeholderTextColor={T.textMuted}
            value={title}
            onChangeText={setTitle}
            multiline
          />
          <Text style={[styles.fieldLabel, { marginTop: 16 }]}>{t('create.descLabel')}</Text>
          <TextInput
            style={styles.descInput}
            placeholder={t('create.descPh')}
            placeholderTextColor={T.textMuted}
            value={description}
            onChangeText={setDescription}
            multiline
            textAlignVertical="top"
          />
        </View>

        {/* Tenggat, prioritas, kategori */}
        <View style={styles.card}>
          <Text style={styles.fieldLabel}>{t('create.due')}</Text>
          <View style={styles.chipRow}>
            <TouchableOpacity
              style={[styles.dueChip, isSameDay(dueDate, today) && styles.dueChipActive]}
              onPress={() => selectQuickDue('today')}
              activeOpacity={0.7}
            >
              <Ionicons name="calendar-outline" size={16} color={isSameDay(dueDate, today) ? '#fff' : T.primary} />
              <Text style={[styles.dueChipText, isSameDay(dueDate, today) && styles.dueChipTextActive]}>
                {isSameDay(dueDate, today) ? `${dueLabel}, ${dueTime}` : t('create.todayCap')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.dueChip, isSameDay(dueDate, tomorrow) && styles.dueChipActive]}
              onPress={() => selectQuickDue('tomorrow')}
              activeOpacity={0.7}
            >
              <Ionicons name="calendar-outline" size={16} color={isSameDay(dueDate, tomorrow) ? '#fff' : T.primary} />
              <Text style={[styles.dueChipText, isSameDay(dueDate, tomorrow) && styles.dueChipTextActive]}>
                {t('create.tomorrowCap')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.dueChip}
              onPress={() => setShowDatePicker(true)}
              activeOpacity={0.7}
            >
              <Ionicons name="calendar" size={16} color={T.primary} />
              <Text style={styles.dueChipText}>{t('create.other')}</Text>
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
            placeholder={t('create.timePh')}
            onPress={() => setShowTimePicker(true)}
          />

          <Text style={[styles.fieldLabel, { marginTop: 16 }]}>{t('create.priority')}</Text>
          <View style={styles.chipRow}>
            {priorities(T).map((p) => (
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
                  {t('prio.' + p.key)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.fieldLabel, { marginTop: 16 }]}>{t('create.category')}</Text>
          <View style={styles.chipRowWrap}>
            {categories.map((c) => {
              const active = categoryId === c.id;
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[
                    styles.categoryChip,
                    active && { backgroundColor: c.color || T.primary },
                  ]}
                  onPress={() => setCategoryId(active ? null : c.id)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.categoryDot, { backgroundColor: active ? '#fff' : c.color || T.primary }]} />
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
                  placeholder={t('create.catPh')}
                  placeholderTextColor={T.textMuted}
                  value={newCategoryName}
                  onChangeText={setNewCategoryName}
                  autoFocus
                  onSubmitEditing={addCategory}
                />
                {savingCategory ? (
                  <ActivityIndicator size="small" color={T.primary} />
                ) : (
                  <TouchableOpacity onPress={addCategory} activeOpacity={0.7}>
                    <Ionicons name="checkmark" size={20} color={T.primary} />
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <TouchableOpacity
                style={styles.addCategoryChip}
                onPress={() => setAddingCategory(true)}
                activeOpacity={0.7}
              >
                <Ionicons name="add" size={16} color={T.primary} />
                <Text style={styles.addCategoryText}>{t('create.newCat')}</Text>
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
              <Ionicons name="list-outline" size={20} color={T.primary} />
              <Text style={styles.collapsibleTitle}>
                {t('create.addSub')} {subtasks.length > 0 ? `· ${subtasks.length}` : ''}
              </Text>
            </View>
            <Ionicons
              name={subtasksExpanded ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={T.textMuted}
            />
          </TouchableOpacity>

          {subtasksExpanded && (
            <View style={{ marginTop: 16 }}>
              {subtasks.map((s, index) => (
                <View key={index} style={styles.subtaskRow}>
                  <View style={styles.subtaskDot} />
                  <Text style={styles.subtaskText}>{s.title}</Text>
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
            </View>
          )}
        </View>

        {/* Lampiran */}
        <View style={styles.card}>
          <View style={styles.attachHeaderRow}>
            <Text style={styles.fieldLabel}>{t('create.attachments')} {attachments.length > 0 ? `(${attachments.length})` : ''}</Text>
            <TouchableOpacity onPress={pickAttachment} activeOpacity={0.7}>
              <Text style={styles.addFileLink}>{t('create.addFile')}</Text>
            </TouchableOpacity>
          </View>

          {attachments.map((a) => {
            const icon = fileIconFor(a.mime_type, T);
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
                    {a.uploading ? t('create.uploading') : formatFileSize(a.file_size)}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => removeAttachment(a.localId)} activeOpacity={0.7}>
                  <Ionicons name="close-circle" size={20} color={T.textMuted} />
                </TouchableOpacity>
              </View>
            );
          })}

          <TouchableOpacity style={styles.uploadButton} onPress={pickAttachment} activeOpacity={0.7}>
            <Ionicons name="cloud-upload-outline" size={20} color={T.primary} />
            <Text style={styles.uploadButtonText}>{t('create.uploadBtn')}</Text>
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
              <Text style={styles.submitButtonText}>{t('create.title')}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <TimeWheelPicker
        visible={showTimePicker}
        title={t('create.timeTitle')}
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

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bgSubtle },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: T.bgSubtle,
  },
  headerIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  headerTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },
  
  container: { paddingHorizontal: 20, paddingBottom: 40, paddingTop: 8 },
  card: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  fieldLabel: { fontSize: T.fs(11), fontWeight: '800', color: T.textSecondary, letterSpacing: 0.5, marginBottom: 10 },
  
  titleInput: { fontSize: T.fs(18), fontWeight: '700', color: T.textPrimary, padding: 0 },
  descInput: {
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    padding: 14,
    fontSize: T.fs(14),
    color: T.textPrimary,
    minHeight: 80,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  
  chipRow: { flexDirection: 'row', gap: 10 },
  chipRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  dueChipActive: { backgroundColor: T.primary, borderColor: T.primary },
  dueChipText: { fontSize: T.fs(13), fontWeight: '600', color: T.primary },
  dueChipTextActive: { color: '#fff' },
  timeInput: {
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    padding: 14,
    fontSize: T.fs(14),
    color: T.textPrimary,
    marginTop: 10,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  
  priorityChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  priorityChipText: { fontSize: T.fs(13), fontWeight: '700' },
  
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: T.bgSubtle,
    borderWidth: 1,
    borderColor: T.borderSoft,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  categoryDot: { width: 8, height: 8, borderRadius: 4 },
  categoryChipText: { fontSize: T.fs(13), fontWeight: '600', color: T.textSecondary },
  categoryChipTextActive: { color: '#fff' },
  addCategoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: T.primary,
    borderStyle: 'dashed',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: T.primarySoft,
  },
  addCategoryText: { fontSize: T.fs(13), fontWeight: '700', color: T.primary },
  newCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  newCategoryInput: { fontSize: T.fs(13), color: T.textPrimary, minWidth: 120 },
  
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  collapsibleTitle: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  
  subtaskRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  subtaskDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: T.primary },
  subtaskText: { flex: 1, fontSize: T.fs(14), color: T.textPrimary },
  addSubtaskRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  addSubtaskInput: {
    flex: 1,
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: T.fs(14),
    borderWidth: 1,
    borderColor: T.borderSoft,
    color: T.textPrimary,
  },
  addSubtaskButton: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: T.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  attachHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  addFileLink: { fontSize: T.fs(13), fontWeight: '700', color: T.primary },
  attachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  attachmentIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  attachmentName: { fontSize: T.fs(13), fontWeight: '600', color: T.textPrimary },
  attachmentSize: { fontSize: T.fs(12), color: T.textMuted, marginTop: 2 },
  uploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: T.primary,
    borderStyle: 'dashed',
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    marginTop: 8,
    backgroundColor: T.primarySoft,
  },
  uploadButtonText: { fontSize: T.fs(14), fontWeight: '600', color: T.primary },
  
  footer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    backgroundColor: T.bgSubtle,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: T.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 16,
    ...SHADOW.card,
  },
  submitButtonText: { color: '#fff', fontWeight: '800', fontSize: T.fs(16) },
});