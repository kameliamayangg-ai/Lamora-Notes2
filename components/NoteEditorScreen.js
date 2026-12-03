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
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { noteInk } from '../lib/settings';
import { useT, useLocale } from '../lib/i18n';
import { usePremium, ensureQuota, isOverLimit, showLimitAlert } from '../lib/premium';

// Background kustom (bisa pakai gambar lokal atau warna)
const BACKGROUND_OPTIONS = [
  { id: 'default', type: 'color', value: '#FFFFFF' },
  { id: 'floral', type: 'color', value: '#FFF3E0' }, // Pengganti gambar floral
  { id: 'mint', type: 'color', value: '#E8F6EE' },
  { id: 'peach', type: 'color', value: '#FFE4EC' },
];

// Ratakan pohon folder jadi daftar berurutan dengan kedalaman (untuk pilihan folder)
function flattenFolders(folders, parentId = null, depth = 0) {
  return folders
    .filter((f) => (f.parent_id || null) === parentId)
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((f) => [{ ...f, depth }, ...flattenFolders(folders, f.id, depth + 1)]);
}

export default function NoteEditorScreen({ note, onClose, onSaved, onDeleted, onUpgrade, initialFolderId }) {
  const T = useTheme();
  const t = useT();
  const locale = useLocale();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { isPremium } = usePremium();
  const richText = useRef();
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [title, setTitle] = useState(note?.title || '');
  const [tag, setTag] = useState(note?.tag || '');
  const [bgColor, setBgColor] = useState(note?.color || BACKGROUND_OPTIONS[0].value);
  const ink = noteInk(T, bgColor); // warna latar & tinta lembar catatan
  const [noteId, setNoteId] = useState(note?.id || null);

  // Folder tempat catatan disimpan
  const en = locale === 'en-US';
  const [folders, setFolders] = useState([]);
  const [folderId, setFolderId] = useState(note?.folder_id ?? initialFolderId ?? null);
  const [folderPickerVisible, setFolderPickerVisible] = useState(false);
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data, error } = await supabase
        .from('folders')
        .select('id, name, parent_id')
        .eq('user_id', user.id)
        .order('name', { ascending: true });
      if (!error) setFolders(data || []);
    })();
  }, []);
  const folderName = folders.find((f) => f.id === folderId)?.name;
  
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
    // Paket gratis: batas unggahan file per hari
    const okQuota = await ensureQuota({
      isPremium,
      feature: 'file_upload',
      limitKey: 'filesPerDay',
      locale,
    });
    if (!okQuota) {
      const err = new Error('quota');
      err.quota = true;
      throw err;
    }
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
      if (!e?.quota) Alert.alert(t('common.failed'), t('editor.imgFail'));
    } finally {
      setUploading(false);
    }
  }

  async function handlePickAttachment() {
    // Simpan dulu note jika belum ada
    if (!noteId) {
      Alert.alert(t('editor.info'), t('editor.saveFirst'));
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
      if (!e?.quota) Alert.alert(t('common.failed'), t('editor.fileFail'));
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
        if (!e?.quota) Alert.alert(t('common.failed'), t('editor.voiceFail'));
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
    // folder hanya dikirim kalau berubah (aman walau kolom folder_id belum ada)
    if (folderId !== (note?.folder_id ?? null)) payload.folder_id = folderId;

    if (noteId) {
      const { error } = await supabase.from('notes').update(payload).eq('id', noteId);
      if (error) {
        setSaving(false);
        Alert.alert(t('common.failed'), error.message);
        return;
      }
    } else {
      // Paket gratis: batas jumlah catatan (server juga menolak lewat trigger)
      if (!isPremium) {
        const { count } = await supabase
          .from('notes')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id);
        if (isOverLimit(isPremium, 'notes', count || 0)) {
          setSaving(false);
          showLimitAlert({ key: 'notes', locale, onUpgrade });
          return;
        }
      }
      const { error } = await supabase.from('notes').insert({ ...payload, user_id: user.id });
      if (error) {
        setSaving(false);
        Alert.alert(t('common.failed'), error.message);
        return;
      }
    }
    setSaving(false);
    onSaved();
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.screen, { paddingTop: insets.top, backgroundColor: ink.bg }]}>
        
        {/* HEADER ATAS */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} activeOpacity={0.7} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={24} color={ink.primary} />
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            {/* PERBAIKAN: Menggunakan sendAction untuk undo/redo */}
            <TouchableOpacity onPress={() => richText.current?.sendAction(actions.undo, 'result')}>
              <Ionicons name="arrow-undo" size={24} color={ink.muted} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => richText.current?.sendAction(actions.redo, 'result')}>
              <Ionicons name="arrow-redo" size={24} color={ink.muted} />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleSave} disabled={saving}>
              <Ionicons name="checkmark" size={28} color={saving ? ink.muted : T.primary} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <TextInput
            style={[styles.titleInput, { color: ink.primary }]}
            placeholder={t('editor.title')}
            placeholderTextColor={ink.muted}
            value={title}
            onChangeText={setTitle}
          />
          <View style={styles.metaRow}>
            <Text style={[styles.metaText, { color: ink.muted }]}>
              {new Date().toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })} 
              {' | '}{t('editor.chars', { n: title.length })}
            </Text>
          </View>

          {/* LIST CHECKLIST */}
          {checklist.length > 0 && (
            <View style={{ marginBottom: 16 }}>
              {checklist.map((item, index) => (
                <TouchableOpacity key={index} style={styles.checklistRow} onPress={() => toggleChecklistItem(index)}>
                  <Ionicons name={item.done ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={item.done ? T.primary : ink.muted} />
                  <Text style={[styles.checklistText, { color: ink.primary }, item.done && { textDecorationLine: 'line-through', color: ink.muted }]}>{item.title}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* EDITOR */}
          <View style={styles.editorWrapper}>
            <RichEditor
              ref={richText}
              initialContentHTML={note?.content || ''}
              placeholder={t('editor.start')}
              editorStyle={{
                backgroundColor: 'transparent',
                placeholderColor: ink.muted,
                color: ink.primary,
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
              <Text style={{ fontWeight: 'bold', color: ink.primary, marginBottom: 8 }}>{t('editor.attachments')}</Text>
              {attachments.map(a => (
                <View key={a.id} style={styles.attachmentChip}>
                  <Ionicons name="document-outline" size={16} color={T.primary} />
                  <Text style={{ flex: 1, fontSize: 13, color: T.textPrimary }} numberOfLines={1}>{a.file_name}</Text>
                </View>
              ))}
            </View>
          )}
        </ScrollView>

        {/* TOOLBAR BAWAH */}
        <View style={[styles.bottomToolbar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <TouchableOpacity onPress={() => setTextMenuVisible(true)} style={styles.toolBtn}>
            <Text style={{ fontSize: 22, fontWeight: 'bold', color: T.textPrimary }}>T</Text>
          </TouchableOpacity>
          
          <TouchableOpacity onPress={() => setChecklistVisible(true)} style={styles.toolBtn}>
            <Ionicons name="checkmark-circle-outline" size={26} color={T.textPrimary} />
          </TouchableOpacity>
          
          <TouchableOpacity onPress={() => setBgPickerVisible(true)} style={styles.toolBtn}>
            <Ionicons name="color-palette-outline" size={26} color={T.textPrimary} />
          </TouchableOpacity>
          
          <TouchableOpacity onPress={() => setMoreMenuVisible(true)} style={styles.toolBtn}>
            <Ionicons name="image-outline" size={26} color={T.textPrimary} />
          </TouchableOpacity>
          
          <TouchableOpacity onPress={handleToggleRecording} style={styles.toolBtn}>
            <Ionicons name={isRecording ? 'stop-circle' : 'mic-outline'} size={26} color={isRecording ? T.danger : T.textPrimary} />
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setTextToolbarVisible(true)} style={styles.toolBtn}>
            <Ionicons name="ellipsis-vertical" size={26} color={T.textPrimary} />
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
                  <Ionicons name="close" size={24} color={T.textPrimary} />
                </TouchableOpacity>
              </View>
              <View style={styles.textMenuDivider} />
              <View style={styles.textMenuRow}>
                <TouchableOpacity onPress={() => { richText.current?.sendAction(actions.insertBulletsList, 'result'); setTextMenuVisible(false); }}>
                  <Ionicons name="list" size={24} color={T.textPrimary} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { richText.current?.sendAction(actions.insertOrderedList, 'result'); setTextMenuVisible(false); }}>
                  <Ionicons name="reorder-four" size={24} color={T.textPrimary} />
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
                <Ionicons name="camera" size={24} color={T.textMuted} />
                <Text style={styles.sheetText}>{t('editor.camera')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.sheetItem} onPress={() => { setMoreMenuVisible(false); handlePickImage('library'); }}>
                <Ionicons name="images" size={24} color={T.textMuted} />
                <Text style={styles.sheetText}>{t('editor.album')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.sheetItem} onPress={() => { setMoreMenuVisible(false); handlePickAttachment(); }}>
                <Ionicons name="document-attach" size={24} color={T.textMuted} />
                <Text style={styles.sheetText}>{t('editor.fileAttach')}</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Modal>

        {/* MODAL TITIK TIGA */}
        <Modal visible={textToolbarVisible} transparent animationType="fade">
          <TouchableOpacity style={styles.modalOverlay} onPress={() => setTextToolbarVisible(false)}>
            <View style={[styles.textMenuCard, { position: 'absolute', bottom: 80, right: 20 }]}>
              <TouchableOpacity style={styles.menuListItem} onPress={() => { setTextToolbarVisible(false); setBgPickerVisible(true); }}>
                <Text style={styles.menuListText}>{t('editor.sheetColor')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.menuListItem} onPress={() => { setTextToolbarVisible(false); setFolderPickerVisible(true); }}>
                <Text style={styles.menuListText}>{folderName ? `Folder: ${folderName}` : 'Folder'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.menuListItem} onPress={() => { setTextToolbarVisible(false); Alert.alert(t('editor.info'), t('editor.soon')); }}>
                <Text style={styles.menuListText}>{t('editor.cover')}</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Modal>

        {/* MODAL GANTI BACKGROUND */}
        <Modal visible={bgPickerVisible} transparent animationType="slide">
          <TouchableOpacity style={styles.modalOverlayBottom} onPress={() => setBgPickerVisible(false)}>
            <View style={[styles.bottomSheet, { paddingHorizontal: 20 }]}>
              <Text style={{ fontSize: 16, fontWeight: 'bold', marginBottom: 16, color: T.textPrimary }}>{t('editor.pickTheme')}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {BACKGROUND_OPTIONS.map(bg => (
                  <TouchableOpacity 
                    key={bg.id} 
                    style={[styles.bgOption, { backgroundColor: bg.value }, bgColor === bg.value && { borderColor: T.primary, borderWidth: 3 }]}
                    onPress={() => { setBgColor(bg.value); setBgPickerVisible(false); }}
                  />
                ))}
              </ScrollView>
            </View>
          </TouchableOpacity>
        </Modal>

        {/* MODAL PILIH FOLDER */}
        <Modal visible={folderPickerVisible} transparent animationType="slide" onRequestClose={() => setFolderPickerVisible(false)}>
          <TouchableOpacity style={styles.modalOverlayBottom} onPress={() => setFolderPickerVisible(false)} activeOpacity={1}>
            <View style={[styles.bottomSheet, { paddingHorizontal: 20, maxHeight: '70%' }]}>
              <Text style={{ fontSize: 16, fontWeight: 'bold', marginBottom: 12, color: T.textPrimary }}>
                {en ? 'Move to folder' : 'Pindahkan ke folder'}
              </Text>
              <ScrollView>
                <TouchableOpacity
                  style={styles.folderPickRow}
                  onPress={() => { setFolderId(null); setFolderPickerVisible(false); }}
                >
                  <Ionicons name={folderId === null ? 'radio-button-on' : 'radio-button-off'} size={20} color={folderId === null ? T.primary : T.textMuted} />
                  <Text style={styles.folderPickText}>{en ? 'No folder' : 'Tanpa folder'}</Text>
                </TouchableOpacity>
                {flattenFolders(folders).map((f) => (
                  <TouchableOpacity
                    key={f.id}
                    style={[styles.folderPickRow, { paddingLeft: f.depth * 20 }]}
                    onPress={() => { setFolderId(f.id); setFolderPickerVisible(false); }}
                  >
                    <Ionicons name={folderId === f.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={folderId === f.id ? T.primary : T.textMuted} />
                    <Ionicons name="folder-outline" size={18} color={T.textSecondary} />
                    <Text style={styles.folderPickText} numberOfLines={1}>{f.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </TouchableOpacity>
        </Modal>

        {/* MODAL CHECKLIST */}
        <Modal visible={checklistVisible} transparent animationType="slide">
          <TouchableOpacity style={styles.modalOverlayBottom} onPress={() => setChecklistVisible(false)}>
            <View style={[styles.bottomSheet, { paddingHorizontal: 20 }]}>
              <Text style={{ fontSize: 16, fontWeight: 'bold', marginBottom: 16 }}>{t('editor.addChecklist')}</Text>
              <View style={styles.addChecklistRow}>
                <TextInput
                  style={styles.addChecklistInput}
                  placeholder={t('editor.newItem')}
                  value={newChecklistText}
                  onChangeText={setNewChecklistText}
                  onSubmitEditing={addChecklistItem}
                />
                <TouchableOpacity onPress={addChecklistItem} style={{ padding: 10 }}>
                  <Ionicons name="add-circle" size={28} color={T.primary} />
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        </Modal>

      </View>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (T) => ({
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
  titleInput: { fontSize: T.fs(28), fontWeight: '800', color: T.textPrimary, padding: 0, marginBottom: 8 },
  metaRow: { flexDirection: 'row', marginBottom: 24 },
  metaText: { fontSize: T.fs(13), color: T.textMuted, fontWeight: '500' },
  editorWrapper: { flex: 1, minHeight: 400 },
  editor: { flex: 1 },

  bottomToolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 12,
    backgroundColor: T.surface,
    borderTopWidth: 1,
    borderTopColor: T.borderSoft,
  },
  toolBtn: { padding: 8 },

  // MODAL STYLES
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center' },
  modalOverlayBottom: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  
  textMenuCard: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    width: 280,
    ...SHADOW.card,
  },
  textMenuRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 8 },
  textMenuDivider: { height: 1, backgroundColor: T.borderSoft, marginVertical: 12 },
  menuIcon: { fontSize: T.fs(20), fontWeight: '700', color: T.textPrimary },
  
  bottomSheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: 24,
    paddingBottom: 40,
  },
  sheetItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, gap: 16 },
  sheetText: { fontSize: T.fs(16), color: T.textPrimary, fontWeight: '500' },

  menuListItem: { paddingVertical: 14 },
  menuListText: { fontSize: T.fs(15), color: T.textPrimary, fontWeight: '500' },
  folderPickRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  folderPickText: { flex: 1, fontSize: T.fs(15), color: T.textPrimary, fontWeight: '500' },

  bgOption: { width: 60, height: 80, borderRadius: RADIUS.md, marginRight: 12, borderWidth: 1, borderColor: T.border },

  checklistRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  checklistText: { fontSize: T.fs(16), color: T.textPrimary, flex: 1 },
  addChecklistRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: T.bgSubtle, borderRadius: RADIUS.md, paddingHorizontal: 16 },
  addChecklistInput: { flex: 1, paddingVertical: 12, fontSize: T.fs(16), color: T.textPrimary },
  attachmentChip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: T.bgSubtle, padding: 12, borderRadius: RADIUS.md, marginBottom: 8 },
});