import { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RichEditor, RichToolbar, actions } from 'react-native-pell-rich-editor';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useAudioRecorder, RecordingPresets, AudioModule } from 'expo-audio';
import { supabase } from '../lib/supabase';

const COLORS = [
  { hex: '#FFFFFF', label: 'Putih' },
  { hex: '#F3EBFF', label: 'Lavender' },
  { hex: '#FFE9EF', label: 'Blush' },
  { hex: '#E8F6EE', label: 'Mint' },
  { hex: '#FFF3E0', label: 'Peach' },
];

export default function NoteEditorScreen({ note, onClose, onSaved, onDeleted }) {
  const insets = useSafeAreaInsets();
  const richText = useRef();
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [title, setTitle] = useState(note?.title || '');
  const [tag, setTag] = useState(note?.tag || '');
  const [color, setColor] = useState(note?.color || COLORS[0].hex);
  const [markdownMode, setMarkdownMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadLabel, setUploadLabel] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [noteId, setNoteId] = useState(note?.id || null);
  const [attachments, setAttachments] = useState([]);

  const [categories, setCategories] = useState([]);
  const [categoryId, setCategoryId] = useState(note?.category_id || null);
  const [isPinned, setIsPinned] = useState(note?.is_pinned || false);
  const [checklist, setChecklist] = useState(
    Array.isArray(note?.checklist) ? note.checklist : []
  );
  const [newChecklistText, setNewChecklistText] = useState('');

  useEffect(() => {
    if (noteId) fetchAttachments();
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

  function addChecklistItem() {
    if (!newChecklistText.trim()) return;
    setChecklist([...checklist, { title: newChecklistText.trim(), done: false }]);
    setNewChecklistText('');
  }

  function toggleChecklistItem(index) {
    const updated = [...checklist];
    updated[index] = { ...updated[index], done: !updated[index].done };
    setChecklist(updated);
  }

  function removeChecklistItem(index) {
    setChecklist(checklist.filter((_, i) => i !== index));
  }

  async function fetchAttachments() {
    const { data } = await supabase
      .from('note_attachments')
      .select('*')
      .eq('note_id', noteId)
      .order('created_at', { ascending: true });
    setAttachments(data || []);
  }

  async function ensureNoteSaved() {
    if (noteId) return noteId;

    const html = await richText.current?.getContentHtml();
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from('notes')
      .insert({
        user_id: user.id,
        title,
        content: html || '',
        color,
        tag: tag || null,
        category_id: categoryId,
        is_pinned: isPinned,
        checklist,
      })
      .select()
      .single();

    if (error) {
      Alert.alert('Gagal', 'Tidak bisa menyimpan catatan.');
      return null;
    }
    setNoteId(data.id);
    return data.id;
  }

  async function uploadToStorage(uri, fileName, contentType) {
    const { data: { user } } = await supabase.auth.getUser();
    const path = `${user.id}/${Date.now()}-${fileName}`;

    const file = new File(uri);
    const arrayBuffer = await file.arrayBuffer();

    const { error } = await supabase.storage
      .from('note-media')
      .upload(path, arrayBuffer, { contentType, upsert: false });

    if (error) throw error;

    const { data } = supabase.storage.from('note-media').getPublicUrl(path);
    return data.publicUrl;
  }

  async function handlePickImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Izin dibutuhkan', 'Aplikasi butuh akses galeri untuk memilih gambar.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.4,
    });

    if (result.canceled) return;

    try {
      setUploading(true);
      setUploadLabel('Mengunggah gambar...');
      const asset = result.assets[0];
      const fileName = asset.fileName || `image-${Date.now()}.jpg`;
      const url = await uploadToStorage(asset.uri, fileName, 'image/jpeg');
      richText.current?.insertImage(url);
    } catch (e) {
      Alert.alert('Gagal', 'Tidak bisa mengunggah gambar. ' + (e?.message || ''));
    } finally {
      setUploading(false);
      setUploadLabel('');
    }
  }

  async function handleToggleRecording() {
    if (isRecording) {
      try {
        setUploading(true);
        setUploadLabel('Mengunggah catatan suara...');
        await audioRecorder.stop();
        const uri = audioRecorder.uri;
        setIsRecording(false);

        if (!uri) throw new Error('Rekaman tidak ditemukan');

        const fileName = `voice-${Date.now()}.m4a`;
        const url = await uploadToStorage(uri, fileName, 'audio/m4a');
        richText.current?.insertHTML(
          `<div style="margin:8px 0;"><audio controls src="${url}" style="width:100%;"></audio></div>`
        );
      } catch (e) {
        Alert.alert('Gagal', 'Tidak bisa mengunggah catatan suara. ' + (e?.message || ''));
      } finally {
        setUploading(false);
        setUploadLabel('');
      }
      return;
    }

    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Izin dibutuhkan', 'Aplikasi butuh akses mikrofon untuk merekam.');
      return;
    }

    try {
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      setIsRecording(true);
    } catch (e) {
      Alert.alert('Gagal', 'Tidak bisa memulai rekaman. ' + (e?.message || ''));
    }
  }

  async function handlePickAttachment() {
    const savedId = await ensureNoteSaved();
    if (!savedId) return;

    const result = await DocumentPicker.getDocumentAsync({ type: '*/*' });
    if (result.canceled) return;

    try {
      setUploading(true);
      setUploadLabel('Mengunggah lampiran...');
      const asset = result.assets[0];
      const url = await uploadToStorage(asset.uri, asset.name, asset.mimeType || 'application/octet-stream');

      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from('note_attachments').insert({
        note_id: savedId,
        user_id: user.id,
        file_name: asset.name,
        file_url: url,
        file_type: asset.mimeType || '',
      });

      fetchAttachments();
    } catch (e) {
      Alert.alert('Gagal', 'Tidak bisa mengunggah lampiran. ' + (e?.message || ''));
    } finally {
      setUploading(false);
      setUploadLabel('');
    }
  }

  async function removeAttachment(id) {
    await supabase.from('note_attachments').delete().eq('id', id);
    fetchAttachments();
  }

  async function handleSave() {
    const html = await richText.current?.getContentHtml();
    if (!title.trim() && (!html || html === '<br>' || html.trim() === '')) {
      onClose();
      return;
    }

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();

    if (noteId) {
      await supabase
        .from('notes')
        .update({
          title,
          content: html,
          color,
          tag: tag || null,
          category_id: categoryId,
          is_pinned: isPinned,
          checklist,
          updated_at: new Date().toISOString(),
        })
        .eq('id', noteId);
    } else {
      await supabase.from('notes').insert({
        user_id: user.id,
        title,
        content: html,
        color,
        tag: tag || null,
        category_id: categoryId,
        is_pinned: isPinned,
        checklist,
      });
    }

    setSaving(false);
    onSaved();
  }

  function handleDelete() {
    Alert.alert('Hapus Catatan', 'Yakin ingin menghapus catatan ini?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('notes').delete().eq('id', noteId);
          onDeleted();
        },
      },
    ]);
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} activeOpacity={0.7} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={20} color="#3A2E5C" />
          </TouchableOpacity>
          <TextInput
            style={styles.titleInput}
            placeholder="Judul catatan..."
            placeholderTextColor="#C6B8E8"
            value={title}
            onChangeText={setTitle}
          />
          {uploading ? (
            <ActivityIndicator size="small" color="#8B6FD1" style={{ marginHorizontal: 8 }} />
          ) : (
            <TouchableOpacity onPress={handleSave} activeOpacity={0.7} disabled={saving} style={styles.iconButton}>
              <Ionicons name="checkmark-circle" size={22} color="#8B6FD1" />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => setIsPinned(!isPinned)}
            activeOpacity={0.7}
            style={styles.iconButton}
          >
            <Ionicons name={isPinned ? 'bookmark' : 'bookmark-outline'} size={19} color="#8B6FD1" />
          </TouchableOpacity>
          <TouchableOpacity onPress={handlePickAttachment} activeOpacity={0.7} style={styles.iconButton} disabled={uploading}>
            <Ionicons name="attach-outline" size={20} color="#8B6FD1" />
          </TouchableOpacity>
          {noteId ? (
            <TouchableOpacity onPress={handleDelete} activeOpacity={0.7} style={styles.iconButton}>
              <Ionicons name="ellipsis-horizontal" size={18} color="#8B6FD1" />
            </TouchableOpacity>
          ) : null}
        </View>

        {uploading && uploadLabel ? (
          <Text style={styles.uploadStatusText}>{uploadLabel}</Text>
        ) : null}

        <View style={styles.tagInputWrapper}>
          <Ionicons name="pricetag-outline" size={14} color="#B3A6D9" />
          <TextInput
            style={styles.tagInput}
            placeholder="Tambah tag, pisah dengan koma (mis: Personal, Ide)"
            placeholderTextColor="#C6B8E8"
            value={tag}
            onChangeText={setTag}
          />
        </View>

        {categories.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryRow}
          >
            {categories.map((c) => {
              const isActive = categoryId === c.id;
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.categoryChip, isActive && { backgroundColor: c.color || '#8B6FD1' }]}
                  onPress={() => setCategoryId((prev) => (prev === c.id ? null : c.id))}
                  activeOpacity={0.7}
                >
                  <View style={[styles.categoryDot, { backgroundColor: isActive ? '#fff' : (c.color || '#8B6FD1') }]} />
                  <Text style={[styles.categoryChipText, isActive && styles.categoryChipTextActive]}>
                    {c.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        <View style={styles.checklistSection}>
          {checklist.map((item, index) => (
            <View key={index} style={styles.checklistEditRow}>
              <TouchableOpacity onPress={() => toggleChecklistItem(index)} activeOpacity={0.7}>
                <View style={[styles.checklistCheckbox, item.done && styles.checklistCheckboxDone]}>
                  {item.done && <Ionicons name="checkmark" size={11} color="#fff" />}
                </View>
              </TouchableOpacity>
              <Text style={[styles.checklistEditText, item.done && styles.checklistEditTextDone]}>
                {item.title}
              </Text>
              <TouchableOpacity onPress={() => removeChecklistItem(index)} activeOpacity={0.7}>
                <Ionicons name="close" size={16} color="#C6B8E8" />
              </TouchableOpacity>
            </View>
          ))}
          <View style={styles.addChecklistRow}>
            <Ionicons name="checkbox-outline" size={16} color="#B3A6D9" />
            <TextInput
              style={styles.addChecklistInput}
              placeholder="Tambah item checklist..."
              placeholderTextColor="#C6B8E8"
              value={newChecklistText}
              onChangeText={setNewChecklistText}
              onSubmitEditing={addChecklistItem}
            />
            <TouchableOpacity onPress={addChecklistItem} activeOpacity={0.7}>
              <Ionicons name="add-circle" size={20} color="#8B6FD1" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.colorRowWrapper}>
            {COLORS.map((c) => (
              <TouchableOpacity
                key={c.hex}
                style={[
                  styles.colorDot,
                  { backgroundColor: c.hex },
                  color === c.hex && styles.colorDotActive,
                ]}
                onPress={() => setColor(c.hex)}
                activeOpacity={0.7}
              >
                {color === c.hex && <Ionicons name="checkmark" size={12} color="#8B6FD1" />}
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.markdownRow}>
            <Text style={styles.markdownLabel}>Markdown</Text>
            <TouchableOpacity
              style={[styles.toggle, markdownMode && styles.toggleOn]}
              onPress={() => setMarkdownMode(!markdownMode)}
              activeOpacity={0.8}
            >
              <View style={[styles.toggleKnob, markdownMode && styles.toggleKnobOn]} />
            </TouchableOpacity>
          </View>
        </View>

        {attachments.length > 0 && (
          <View style={styles.attachmentRow}>
            {attachments.map((a) => (
              <View key={a.id} style={styles.attachmentChip}>
                <Ionicons name="document-text-outline" size={14} color="#8B6FD1" />
                <Text style={styles.attachmentChipText} numberOfLines={1}>
                  {a.file_name}
                </Text>
                <TouchableOpacity onPress={() => removeAttachment(a.id)} activeOpacity={0.7}>
                  <Ionicons name="close-circle" size={16} color="#C6B8E8" />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        <View style={[styles.editorWrapper, { backgroundColor: color }]}>
          <RichEditor
            ref={richText}
            initialContentHTML={note?.content || ''}
            placeholder="Mulai menulis..."
            editorStyle={{
              backgroundColor: color,
              placeholderColor: '#B3A6D9',
              color: '#3A2E5C',
              contentCSSText: 'font-size: 15px; line-height: 1.6; padding: 14px 6px 6px 6px;',
            }}
            style={styles.editor}
          />
        </View>

        <RichToolbar
          editor={richText}
          selectedIconTint="#8B6FD1"
          iconTint="#B3A6D9"
          style={styles.toolbar}
          actions={[
            actions.setBold,
            actions.setItalic,
            actions.setUnderline,
            actions.heading1,
            actions.insertBulletsList,
            actions.insertOrderedList,
          ]}
          iconMap={{
            [actions.heading1]: ({ tintColor }) => (
              <Text style={{ color: tintColor, fontWeight: '700', fontSize: 13 }}>H1</Text>
            ),
          }}
        />
        <View style={[styles.extraToolbarRow, { paddingBottom: insets.bottom + 10 }]}>
          <TouchableOpacity onPress={handlePickImage} activeOpacity={0.7} style={styles.extraIconButton} disabled={uploading}>
            <Ionicons name="image-outline" size={18} color="#8B6FD1" />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleToggleRecording}
            activeOpacity={0.7}
            style={[styles.extraIconButton, isRecording && styles.extraIconButtonRecording]}
            disabled={uploading}
          >
            <Ionicons name={isRecording ? 'stop' : 'mic-outline'} size={18} color={isRecording ? '#fff' : '#8B6FD1'} />
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 6,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#3A2E5C',
    marginHorizontal: 4,
  },
  uploadStatusText: {
    fontSize: 11,
    color: '#8B6FD1',
    paddingHorizontal: 20,
    marginBottom: 6,
  },
  tagInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8F5FF',
    marginHorizontal: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    marginBottom: 10,
  },
  tagInput: {
    flex: 1,
    fontSize: 12,
    color: '#5B4A82',
  },
  categoryRow: { paddingHorizontal: 20, gap: 8, marginBottom: 10 },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8F5FF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
  },
  categoryDot: { width: 7, height: 7, borderRadius: 4 },
  categoryChipText: { fontSize: 12, fontWeight: '600', color: '#8C7FAE' },
  categoryChipTextActive: { color: '#fff' },
  checklistSection: { paddingHorizontal: 20, marginBottom: 10 },
  checklistEditRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  checklistCheckbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#C6B8E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checklistCheckboxDone: { backgroundColor: '#8B6FD1', borderColor: '#8B6FD1' },
  checklistEditText: { flex: 1, fontSize: 13, color: '#3A2E5C' },
  checklistEditTextDone: { textDecorationLine: 'line-through', color: '#B3A6D9' },
  addChecklistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8F5FF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  addChecklistInput: { flex: 1, fontSize: 12, color: '#5B4A82' },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  colorRowWrapper: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#F8F5FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  colorDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(139,111,209,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorDotActive: { borderWidth: 2, borderColor: '#8B6FD1' },
  markdownRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  markdownLabel: { fontSize: 12, color: '#A794D1', fontWeight: '500' },
  toggle: {
    width: 40,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E6DAF7',
    padding: 2,
    justifyContent: 'center',
  },
  toggleOn: { backgroundColor: '#8B6FD1' },
  toggleKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },
  toggleKnobOn: { alignSelf: 'flex-end' },
  attachmentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  attachmentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F3EBFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    maxWidth: 160,
  },
  attachmentChipText: { fontSize: 11, color: '#5B4A82', flexShrink: 1 },
  editorWrapper: {
    flex: 1,
    marginHorizontal: 20,
    marginBottom: 10,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(139,111,209,0.12)',
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 2,
  },
  editor: { flex: 1 },
  toolbar: {
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#EDE4FA',
    height: 46,
  },
  extraToolbarRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    backgroundColor: '#fff',
    paddingTop: 8,
  },
  extraIconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3EBFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  extraIconButtonRecording: { backgroundColor: '#E05C5C' },
});