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
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RichEditor, RichToolbar, actions } from 'react-native-pell-rich-editor';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useAudioRecorder, RecordingPresets, AudioModule } from 'expo-audio';
import { supabase } from '../lib/supabase';
import { COLORS, RADIUS, FONT, SHADOW } from '../lib/theme';

// Background kustom (bisa pakai gambar lokal atau warna)
const BACKGROUND_OPTIONS = [
  { id: 'default', type: 'color', value: '#FFFFFF' },
  { id: 'floral', type: 'color', value: '#FFF3E0' }, // Pengganti gambar floral
  { id: 'mint', type: 'color', value: '#E8F6EE' },
  { id: 'peach', type: 'color', value: '#FFE4EC' },
];

export default function NoteEditorScreen({ note, onClose, onSaved, onDeleted }) {
  const insets = useSafeAreaInsets();
  const richText = useRef();
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [title, setTitle] = useState(note?.title || '');
  const [tag, setTag] = useState(note?.tag || '');
  const [bgColor, setBgColor] = useState(note?.color || BACKGROUND_OPTIONS[0].value);
  const [noteId, setNoteId] = useState(note?.id || null);
  
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [attachments, setAttachments] = useState([]);

  // State untuk UI Menu
  const [textMenuVisible, setTextMenuVisible] = useState(false);
  const [textToolbarVisible, setTextToolbarVisible] = useState(false);
  const [moreMenuVisible, setMoreMenuVisible] = useState(false);
  const [bgPickerVisible, setBgPickerVisible] = useState(false);

  const [checklist, setChecklist] = useState(
    Array.isArray(note?.checklist) ? note.checklist : []
  );
  const [newChecklistText, setNewChecklistText] = useState('');
  const [checklistVisible, setChecklistVisible] = useState(false);

  useEffect(() => {
    if (noteId) fetchAttachments();
  }, []);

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

  async function fetchAttachments() {
    const { data } = await supabase
      .from('note_attachments')
      .select('*')
      .eq('note_id', noteId)
      .order('created_at', { ascending: true });
    setAttachments(data || []);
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

  async function handlePickImage(source) {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
    }

    const result = source === 'camera' 
      ? await ImagePicker.launchCameraAsync({ quality: 0.4 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.4 });

    if (result.canceled) return;

    try {
      setUploading(true);
      const asset = result.assets[0];
      const url = await uploadToStorage(asset.uri, asset.fileName || `img-${Date.now()}.jpg`, 'image/jpeg');
      richText.current?.insertImage(url);
    } catch (e) {
      Alert.alert('Gagal', 'Tidak bisa mengunggah gambar.');
    } finally {
      setUploading(false);
    }
  }

  async function handlePickAttachment() {
    // Simpan dulu note jika belum ada
    if (!noteId) {
      Alert.alert('Info', 'Simpan judul catatan terlebih dahulu.');
      return;
    }
    const result = await DocumentPicker.getDocumentAsync({ type: '*/*' });
    if (result.canceled) return;
    
    try {
      setUploading(true);
      const asset = result.assets[0];
      const url = await uploadToStorage(asset.uri, asset.name, asset.mimeType || 'application/octet-stream');
      const { data: { user } } = await supabase.auth.getUser();
      
      await supabase.from('note_attachments').insert({
        note_id: noteId,
        user_id: user.id,
        file_name: asset.name,
        file_url: url,
        file_type: asset.mimeType || '',
      });
      fetchAttachments();
    } catch (e) {
      Alert.alert('Gagal', 'Gagal unggah file.');
    } finally {
      setUploading(false);
    }
  }

  async function handleToggleRecording() {
    if (isRecording) {
      try {
        setUploading(true);
        await audioRecorder.stop();
        const uri = audioRecorder.uri;
        setIsRecording(false);
        if (uri) {
          const url = await uploadToStorage(uri, `voice-${Date.now()}.m4a`, 'audio/m4a');
          richText.current?.insertHTML(
            `<div style="margin:8px 0;"><audio controls src="${url}" style="width:100%;"></audio></div>`
          );
        }
      } catch (e) {
        Alert.alert('Gagal', 'Gagal menyimpan suara.');
      } finally {
        setUploading(false);
      }
      return;
    }
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (!perm.granted) return;
    await audioRecorder.prepareToRecordAsync();
    audioRecorder.record();
    setIsRecording(true);
  }

  async function handleSave() {
    const html = await richText.current?.getContentHtml();
    if (!title.trim() && (!html || html === '<br>' || html.trim() === '')) {
      onClose();
      return;
    }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    const payload = {
      title, content: html, color: bgColor, tag: tag || null, checklist,
      updated_at: new Date().toISOString(),
    };

    if (noteId) {
      await supabase.from('notes').update(payload).eq('id', noteId);
    } else {
      await supabase.from('notes').insert({ ...payload, user_id: user.id });
    }
    setSaving(false);
    onSaved();
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.screen, { paddingTop: insets.top, backgroundColor: bgColor }]}>
        
        {/* HEADER ATAS */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} activeOpacity={0.7} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            {/* PERBAIKAN: Menggunakan sendAction untuk undo/redo */}
            <TouchableOpacity onPress={() => richText.current?.sendAction(actions.undo, 'result')}>
              <Ionicons name="arrow-undo" size={24} color={COLORS.textMuted} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => richText.current?.sendAction(actions.redo, 'result')}>
              <Ionicons name="arrow-redo" size={24} color={COLORS.textMuted} />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleSave} disabled={saving}>
              <Ionicons name="checkmark" size={28} color={saving ? COLORS.textMuted : COLORS.primary} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <TextInput
            style={styles.titleInput}
            placeholder="Judul"
            placeholderTextColor={COLORS.textMuted}
            value={title}
            onChangeText={setTitle}
          />
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>
              {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })} 
              {' | '}{title.length} karakter
            </Text>
          </View>

          {/* LIST CHECKLIST */}
          {checklist.length > 0 && (
            <View style={{ marginBottom: 16 }}>
              {checklist.map((item, index) => (
                <TouchableOpacity key={index} style={styles.checklistRow} onPress={() => toggleChecklistItem(index)}>
                  <Ionicons name={item.done ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={item.done ? COLORS.primary : COLORS.textMuted} />
                  <Text style={[styles.checklistText, item.done && { textDecorationLine: 'line-through', color: COLORS.textMuted }]}>{item.title}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* EDITOR */}
          <View style={styles.editorWrapper}>
            <RichEditor
              ref={richText}
              initialContentHTML={note?.content || ''}
              placeholder="Mulai menulis..."
              editorStyle={{
                backgroundColor: 'transparent',
                placeholderColor: COLORS.textMuted,
                color: COLORS.textPrimary,
                contentCSSText: 'font-size: 16px; line-height: 1.6; padding: 0;',
              }}
              style={styles.editor}
            />
            {/* TOOLBAR TERSEMBUNYI: Penting agar fungsi sendAction bekerja optimal */}
            <RichToolbar
              editor={richText}
              actions={[
                actions.setBold, actions.setItalic, actions.setUnderline,
                actions.insertBulletsList, actions.insertOrderedList, actions.heading1
              ]}
              style={{ display: 'none' }}
            />
          </View>

          {/* LAMPIRAN FILE */}
          {attachments.length > 0 && (
            <View style={{ marginTop: 20 }}>
              <Text style={{ fontWeight: 'bold', color: COLORS.textPrimary, marginBottom: 8 }}>Lampiran</Text>
              {attachments.map(a => (
                <View key={a.id} style={styles.attachmentChip}>
                  <Ionicons name="document-outline" size={16} color={COLORS.primary} />
                  <Text style={{ flex: 1, fontSize: 13 }} numberOfLines={1}>{a.file_name}</Text>
                </View>
              ))}
            </View>
          )}
        </ScrollView>

        {/* TOOLBAR BAWAH */}
        <View style={[styles.bottomToolbar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <TouchableOpacity onPress={() => setTextMenuVisible(true)} style={styles.toolBtn}>
            <Text style={{ fontSize: 22, fontWeight: 'bold', color: COLORS.textPrimary }}>T</Text>
          </TouchableOpacity>
          
          <TouchableOpacity onPress={() => setChecklistVisible(true)} style={styles.toolBtn}>
            <Ionicons name="checkmark-circle-outline" size={26} color={COLORS.textPrimary} />
          </TouchableOpacity>
          
          <TouchableOpacity onPress={() => setBgPickerVisible(true)} style={styles.toolBtn}>
            <Ionicons name="color-palette-outline" size={26} color={COLORS.textPrimary} />
          </TouchableOpacity>
          
          <TouchableOpacity onPress={() => setMoreMenuVisible(true)} style={styles.toolBtn}>
            <Ionicons name="image-outline" size={26} color={COLORS.textPrimary} />
          </TouchableOpacity>
          
          <TouchableOpacity onPress={handleToggleRecording} style={styles.toolBtn}>
            <Ionicons name={isRecording ? 'stop-circle' : 'mic-outline'} size={26} color={isRecording ? COLORS.danger : COLORS.textPrimary} />
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setTextToolbarVisible(true)} style={styles.toolBtn}>
            <Ionicons name="ellipsis-vertical" size={26} color={COLORS.textPrimary} />
          </TouchableOpacity>
        </View>

        {/* MODAL PENGATURAN TEKS (SUDAH DIPERBAIKI) */}
        <Modal visible={textMenuVisible} transparent animationType="fade">
          <TouchableOpacity style={styles.modalOverlay} onPress={() => setTextMenuVisible(false)}>
            <View style={styles.textMenuCard}>
              <View style={styles.textMenuRow}>
                <TouchableOpacity onPress={() => { richText.current?.sendAction(actions.setBold, 'result'); setTextMenuVisible(false); }}>
                  <Text style={styles.menuIcon}>B</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { richText.current?.sendAction(actions.setItalic, 'result'); setTextMenuVisible(false); }}>
                  <Text style={[styles.menuIcon, { fontStyle: 'italic' }]}>I</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { richText.current?.sendAction(actions.setUnderline, 'result'); setTextMenuVisible(false); }}>
                  <Text style={[styles.menuIcon, { textDecorationLine: 'underline' }]}>U</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setTextMenuVisible(false)}>
                  <Ionicons name="close" size={24} color={COLORS.textPrimary} />
                </TouchableOpacity>
              </View>
              <View style={styles.textMenuDivider} />
              <View style={styles.textMenuRow}>
                <TouchableOpacity onPress={() => { richText.current?.sendAction(actions.insertBulletsList, 'result'); setTextMenuVisible(false); }}>
                  <Ionicons name="list" size={24} color={COLORS.textPrimary} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { richText.current?.sendAction(actions.insertOrderedList, 'result'); setTextMenuVisible(false); }}>
                  <Ionicons name="reorder-four" size={24} color={COLORS.textPrimary} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { richText.current?.sendAction(actions.heading1, 'result'); setTextMenuVisible(false); }}>
                  <Text style={styles.menuIcon}>H1</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        </Modal>

        {/* MODAL PILIH GAMBAR */}
        <Modal visible={moreMenuVisible} transparent animationType="slide">
          <TouchableOpacity style={styles.modalOverlayBottom} onPress={() => setMoreMenuVisible(false)}>
            <View style={styles.bottomSheet}>
              <TouchableOpacity style={styles.sheetItem} onPress={() => { setMoreMenuVisible(false); handlePickImage('camera'); }}>
                <Ionicons name="camera" size={24} color={COLORS.textMuted} />
                <Text style={styles.sheetText}>Kamera</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.sheetItem} onPress={() => { setMoreMenuVisible(false); handlePickImage('library'); }}>
                <Ionicons name="images" size={24} color={COLORS.textMuted} />
                <Text style={styles.sheetText}>Album</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.sheetItem} onPress={() => { setMoreMenuVisible(false); handlePickAttachment(); }}>
                <Ionicons name="document-attach" size={24} color={COLORS.textMuted} />
                <Text style={styles.sheetText}>Lampiran File</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Modal>

        {/* MODAL TITIK TIGA */}
        <Modal visible={textToolbarVisible} transparent animationType="fade">
          <TouchableOpacity style={styles.modalOverlay} onPress={() => setTextToolbarVisible(false)}>
            <View style={[styles.textMenuCard, { position: 'absolute', bottom: 80, right: 20 }]}>
              <TouchableOpacity style={styles.menuListItem} onPress={() => { setTextToolbarVisible(false); setBgPickerVisible(true); }}>
                <Text style={styles.menuListText}>Lembar (Warna)</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.menuListItem} onPress={() => { setTextToolbarVisible(false); Alert.alert('Info', 'Fitur ini akan segera hadir.'); }}>
                <Text style={styles.menuListText}>Tampilan Depan</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Modal>

        {/* MODAL GANTI BACKGROUND */}
        <Modal visible={bgPickerVisible} transparent animationType="slide">
          <TouchableOpacity style={styles.modalOverlayBottom} onPress={() => setBgPickerVisible(false)}>
            <View style={[styles.bottomSheet, { paddingHorizontal: 20 }]}>
              <Text style={{ fontSize: 16, fontWeight: 'bold', marginBottom: 16, color: COLORS.textPrimary }}>Pilih Tema Lembar</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {BACKGROUND_OPTIONS.map(bg => (
                  <TouchableOpacity 
                    key={bg.id} 
                    style={[styles.bgOption, { backgroundColor: bg.value }, bgColor === bg.value && { borderColor: COLORS.primary, borderWidth: 3 }]}
                    onPress={() => { setBgColor(bg.value); setBgPickerVisible(false); }}
                  />
                ))}
              </ScrollView>
            </View>
          </TouchableOpacity>
        </Modal>

        {/* MODAL CHECKLIST */}
        <Modal visible={checklistVisible} transparent animationType="slide">
          <TouchableOpacity style={styles.modalOverlayBottom} onPress={() => setChecklistVisible(false)}>
            <View style={[styles.bottomSheet, { paddingHorizontal: 20 }]}>
              <Text style={{ fontSize: 16, fontWeight: 'bold', marginBottom: 16 }}>Tambah Checklist</Text>
              <View style={styles.addChecklistRow}>
                <TextInput
                  style={styles.addChecklistInput}
                  placeholder="Item baru..."
                  value={newChecklistText}
                  onChangeText={setNewChecklistText}
                  onSubmitEditing={addChecklistItem}
                />
                <TouchableOpacity onPress={addChecklistItem} style={{ padding: 10 }}>
                  <Ionicons name="add-circle" size={28} color={COLORS.primary} />
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        </Modal>

      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  iconButton: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.05)',
    alignItems: 'center', justifyContent: 'center',
  },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 100 },
  titleInput: { fontSize: 28, fontWeight: '800', color: COLORS.textPrimary, padding: 0, marginBottom: 8 },
  metaRow: { flexDirection: 'row', marginBottom: 24 },
  metaText: { fontSize: 13, color: COLORS.textMuted, fontWeight: '500' },
  editorWrapper: { flex: 1, minHeight: 400 },
  editor: { flex: 1 },

  bottomToolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 12,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSoft,
  },
  toolBtn: { padding: 8 },

  // MODAL STYLES
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center' },
  modalOverlayBottom: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  
  textMenuCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    width: 280,
    ...SHADOW.card,
  },
  textMenuRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 8 },
  textMenuDivider: { height: 1, backgroundColor: COLORS.borderSoft, marginVertical: 12 },
  menuIcon: { fontSize: 20, fontWeight: '700', color: COLORS.textPrimary },
  
  bottomSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: 24,
    paddingBottom: 40,
  },
  sheetItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, gap: 16 },
  sheetText: { fontSize: 16, color: COLORS.textPrimary, fontWeight: '500' },

  menuListItem: { paddingVertical: 14 },
  menuListText: { fontSize: 15, color: COLORS.textPrimary, fontWeight: '500' },

  bgOption: { width: 60, height: 80, borderRadius: RADIUS.md, marginRight: 12, borderWidth: 1, borderColor: COLORS.border },

  checklistRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  checklistText: { fontSize: 16, color: COLORS.textPrimary, flex: 1 },
  addChecklistRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.bgSubtle, borderRadius: RADIUS.md, paddingHorizontal: 16 },
  addChecklistInput: { flex: 1, paddingVertical: 12, fontSize: 16 },
  attachmentChip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.bgSubtle, padding: 12, borderRadius: RADIUS.md, marginBottom: 8 },
});