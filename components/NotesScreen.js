import { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT, useLocale } from '../lib/i18n';
import { usePremium, isOverLimit, showLimitAlert } from '../lib/premium';
import NoteEditorScreen from './NoteEditorScreen';
import NoteDetailScreen from './NoteDetailScreen';
// Sesuaikan path import ini jika NotesScreen ada di dalam folder components
import BottomNav from '../components/ui/BottomNav';

function getTagColor(tag, T) {
  const colors = { proyek: T.primary, personal: T.success, desain: T.warning, kerja: T.info, ide: '#C14F8E' };
  const key = (tag || '').toLowerCase();
  return colors[key] || T.primary;
}

function parseTags(tagString) {
  if (!tagString) return [];
  return tagString.split(',').map((t) => t.trim()).filter(Boolean);
}

function stripHtml(html) {
  if (!html) return '';
  return html.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
}

function formatShortDate(dateString, locale) {
  return new Date(dateString).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

function toDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function NotesScreen({ onNavigate, activeTab }) {
  const T = useTheme();
  const t = useT();
  const locale = useLocale();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [notes, setNotes] = useState([]);
  const [categories, setCategories] = useState([]);
  const [doneTodayCount, setDoneTodayCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState(null);
  const en = locale === 'en-US';
  const [folders, setFolders] = useState([]);
  const [currentFolderId, setCurrentFolderId] = useState(null); // null = semua catatan
  const [folderModal, setFolderModal] = useState(null); // { mode: 'create' | 'rename', folder? }
  const [folderName, setFolderName] = useState('');
  const [savingFolder, setSavingFolder] = useState(false);
  const [view, setView] = useState({ mode: 'list' });
  const { isPremium } = usePremium();

  const categoryMap = useMemo(() => {
    const map = {};
    categories.forEach((c) => { map[c.id] = c; });
    return map;
  }, [categories]);

  useEffect(() => {
    fetchNotes();
    fetchCategories();
    fetchTaskSummary();
    fetchFolders();
  }, []);

  // folder aktif yang ternyata sudah terhapus: kembali ke semua catatan
  useEffect(() => {
    if (currentFolderId && !folders.some((f) => f.id === currentFolderId)) setCurrentFolderId(null);
  }, [folders, currentFolderId]);

  async function fetchNotes() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from('notes')
      .select('*')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false });

    setNotes(data || []);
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

  async function fetchFolders() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data, error } = await supabase
      .from('folders')
      .select('id, name, parent_id')
      .eq('user_id', user.id)
      .order('name', { ascending: true });
    // tabel folders boleh belum ada: dianggap kosong
    if (!error) setFolders(data || []);
  }

  async function fetchTaskSummary() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const todayStr = toDateString(new Date());

    const { count } = await supabase
      .from('tasks')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('is_done', true)
      .gte('completed_at', `${todayStr}T00:00:00`)
      .lte('completed_at', `${todayStr}T23:59:59`);

    setDoneTodayCount(count || 0);
  }

  async function deleteNote(id) {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    await supabase.from('notes').delete().eq('id', id);
  }

  async function togglePin(note) {
    const nextPinned = !note.is_pinned;
    setNotes((prev) =>
      prev.map((n) => (n.id === note.id ? { ...n, is_pinned: nextPinned } : n))
    );
    await supabase.from('notes').update({ is_pinned: nextPinned }).eq('id', note.id);
  }

  async function toggleChecklistItem(note, index) {
    const list = Array.isArray(note.checklist) ? [...note.checklist] : [];
    if (!list[index]) return;
    list[index] = { ...list[index], done: !list[index].done };

    setNotes((prev) => prev.map((n) => (n.id === note.id ? { ...n, checklist: list } : n)));
    await supabase.from('notes').update({ checklist: list }).eq('id', note.id);
  }

  /* ---------------- FOLDER ---------------- */
  const folderMap = useMemo(() => {
    const map = {};
    folders.forEach((f) => { map[f.id] = f; });
    return map;
  }, [folders]);

  const folderPath = useMemo(() => {
    const path = [];
    let id = currentFolderId;
    while (id && folderMap[id] && path.length < 6) {
      path.unshift(folderMap[id]);
      id = folderMap[id].parent_id;
    }
    return path;
  }, [currentFolderId, folderMap]);

  const currentFolder = currentFolderId ? folderMap[currentFolderId] : null;
  const subFolders = useMemo(
    () => folders.filter((f) => (f.parent_id || null) === (currentFolderId || null)),
    [folders, currentFolderId]
  );
  const folderNoteCount = (id) => notes.filter((n) => n.folder_id === id).length;

  function openFolderModal(mode, folder) {
    setFolderName(mode === 'rename' ? folder?.name || '' : '');
    setFolderModal({ mode, folder });
  }

  async function saveFolder() {
    const name = folderName.trim();
    if (!name || savingFolder) return;
    setSavingFolder(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } =
      folderModal.mode === 'rename'
        ? await supabase.from('folders').update({ name }).eq('id', folderModal.folder.id)
        : await supabase.from('folders').insert({ user_id: user.id, parent_id: currentFolderId, name });
    setSavingFolder(false);
    if (error) {
      let msg = error.message;
      if (error.code === '23505') msg = en ? 'A folder with that name already exists here.' : 'Folder dengan nama itu sudah ada di sini.';
      else if (String(error.message).includes('FOLDER_DEPTH')) msg = en ? 'Folders can be nested up to 4 levels.' : 'Folder bisa bersarang maksimal 4 tingkat.';
      else if (String(error.message).includes('FOLDER_LIMIT')) msg = en ? 'You reached the limit of 200 folders.' : 'Kamu mencapai batas 200 folder.';
      Alert.alert(t('common.failed'), msg);
      return;
    }
    setFolderModal(null);
    fetchFolders();
  }

  function confirmDeleteFolder(folder) {
    Alert.alert(
      en ? 'Delete folder' : 'Hapus folder',
      en
        ? `Delete "${folder.name}" and the folders inside it? Your notes are not deleted, they just leave the folder.`
        : `Hapus "${folder.name}" beserta folder di dalamnya? Catatanmu tidak ikut terhapus, hanya keluar dari folder.`,
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase.from('folders').delete().eq('id', folder.id);
            if (error) {
              Alert.alert(t('common.failed'), error.message);
              return;
            }
            setCurrentFolderId(folder.parent_id || null);
            fetchFolders();
            fetchNotes();
          },
        },
      ]
    );
  }

  const categoryCounts = useMemo(() => {
    const counts = {};
    notes.forEach((n) => {
      if (n.category_id) counts[n.category_id] = (counts[n.category_id] || 0) + 1;
    });
    return counts;
  }, [notes]);

  const processedNotes = useMemo(() => {
    let list = [...notes];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (n) =>
          (n.title || '').toLowerCase().includes(q) ||
          (n.content || '').toLowerCase().includes(q) ||
          (n.tag || '').toLowerCase().includes(q)
      );
    }

    if (activeCategoryId) {
      list = list.filter((n) => n.category_id === activeCategoryId);
    }

    if (currentFolderId) {
      list = list.filter((n) => n.folder_id === currentFolderId);
    }

    list.sort((a, b) => {
      if (!!b.is_pinned - !!a.is_pinned !== 0) return !!b.is_pinned - !!a.is_pinned;
      return new Date(b.updated_at) - new Date(a.updated_at);
    });

    return list;
  }, [notes, searchQuery, activeCategoryId, currentFolderId]);

  // --- ROUTING KE DETAIL / EDITOR ---
  if (view.mode === 'edit') {
    return (
      <NoteEditorScreen
        note={view.note}
        onClose={() => setView({ mode: 'list' })}
        onSaved={() => { setView({ mode: 'list' }); fetchNotes(); }}
        onDeleted={() => { setView({ mode: 'list' }); fetchNotes(); }}
        onUpgrade={() => onNavigate && onNavigate('SettingsSubscription')}
        initialFolderId={currentFolderId}
      />
    );
  }

  if (view.mode === 'detail') {
    return (
      <NoteDetailScreen
        note={view.note}
        onBack={() => { setView({ mode: 'list' }); fetchNotes(); }}
        onEdit={(note) => setView({ mode: 'edit', note })}
        onDeleted={() => { setView({ mode: 'list' }); fetchNotes(); }}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <View>
          <Text style={styles.brand}>Lamora</Text>
          <Text style={styles.brandSubtitle}>{t('notes.mine')}</Text>
        </View>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => {
            if (isOverLimit(isPremium, 'notes', notes.length)) {
              showLimitAlert({
                key: 'notes',
                locale,
                onUpgrade: () => onNavigate && onNavigate('SettingsSubscription'),
              });
              return;
            }
            setView({ mode: 'edit', note: null });
          }}
          activeOpacity={0.8}
        >
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        
        {/* SEARCH BAR */}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color={T.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder={t('notes.search')}
            placeholderTextColor={T.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          <Ionicons name="mic-outline" size={20} color={T.textMuted} />
        </View>

        {/* FOLDER */}
        <View style={styles.folderBlock}>
          {currentFolder && (
            <View style={styles.crumbRow}>
              <TouchableOpacity onPress={() => setCurrentFolderId(null)} activeOpacity={0.7}>
                <Text style={styles.crumb}>{en ? 'All' : 'Semua'}</Text>
              </TouchableOpacity>
              {folderPath.map((f) => (
                <View key={f.id} style={styles.crumbItem}>
                  <Ionicons name="chevron-forward" size={14} color={T.textMuted} />
                  <TouchableOpacity onPress={() => setCurrentFolderId(f.id)} activeOpacity={0.7}>
                    <Text style={[styles.crumb, f.id === currentFolderId && styles.crumbOn]} numberOfLines={1}>{f.name}</Text>
                  </TouchableOpacity>
                </View>
              ))}
              <View style={{ flex: 1 }} />
              <TouchableOpacity onPress={() => openFolderModal('rename', currentFolder)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="create-outline" size={18} color={T.textSecondary} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => confirmDeleteFolder(currentFolder)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="trash-outline" size={18} color={T.danger} />
              </TouchableOpacity>
            </View>
          )}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.folderRow}>
            {subFolders.map((f) => (
              <TouchableOpacity key={f.id} style={styles.folderChip} onPress={() => setCurrentFolderId(f.id)} activeOpacity={0.8}>
                <Ionicons name="folder-outline" size={15} color={T.primary} />
                <Text style={styles.folderChipText} numberOfLines={1}>{f.name} ({folderNoteCount(f.id)})</Text>
              </TouchableOpacity>
            ))}
            {folderPath.length < 4 && (
              <TouchableOpacity style={[styles.folderChip, styles.folderAdd]} onPress={() => openFolderModal('create')} activeOpacity={0.8}>
                <Ionicons name="add" size={16} color={T.primary} />
                <Text style={styles.folderChipText}>{en ? 'Folder' : 'Folder'}</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>

        {/* KATEGORI SCROLL */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
          <TouchableOpacity
            style={[styles.categoryChip, !activeCategoryId && styles.categoryChipActive]}
            onPress={() => setActiveCategoryId(null)}
            activeOpacity={0.8}
          >
            <Ionicons name="sparkles" size={14} color={!activeCategoryId ? '#fff' : T.primary} />
            <Text style={[styles.categoryChipText, !activeCategoryId && styles.categoryChipTextActive]}>
              {t('notes.all', { n: notes.length })}
            </Text>
          </TouchableOpacity>

          {categories.map((c) => {
            const isActive = activeCategoryId === c.id;
            return (
              <TouchableOpacity
                key={c.id}
                style={[styles.categoryChip, isActive && { backgroundColor: c.color || T.primary, borderColor: c.color || T.primary }]}
                onPress={() => setActiveCategoryId((prev) => (prev === c.id ? null : c.id))}
                activeOpacity={0.8}
              >
                <View style={[styles.categoryDot, { backgroundColor: isActive ? '#fff' : (c.color || T.primary) }]} />
                <Text style={[styles.categoryChipText, isActive && { color: '#fff' }]}>
                  {c.name} ({categoryCounts[c.id] || 0})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* SUMMARY CARD */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryHeaderRow}>
            <View style={styles.summaryDot} />
            <Text style={styles.summaryLabel}>{t('notes.summaryLabel')}</Text>
          </View>
          <Text style={styles.summarySubtitle}>
            {t('notes.summarySub', { done: doneTodayCount, total: notes.length })}
          </Text>
        </View>

        {!loading && processedNotes.length === 0 && (
          <View style={styles.emptyState}>
            <Ionicons name="document-text-outline" size={48} color={T.border} />
            <Text style={styles.emptyTitle}>
              {searchQuery ? t('notes.notFound') : t('notes.none')}
            </Text>
            <Text style={styles.emptySubtitle}>
              {searchQuery ? t('notes.tryOther') : t('notes.first')}
            </Text>
          </View>
        )}

        {/* GRID 2 KOLOM UNTUK CATATAN */}
        <View style={styles.notesGrid}>
          {processedNotes.map((note) => {
            const category = note.category_id ? categoryMap[note.category_id] : null;
            
            // Warna background pastel (sesuai referensi)
            const cardBg = note.color && note.color !== '#FFFFFF' 
              ? note.color 
              : (category ? (category.color || T.primary) + '20' : T.bgSubtle);
            
            const accentColor = category?.color || T.primary;
            const customBg = !!note.color && note.color !== '#FFFFFF';
            const inkP = customBg ? '#2B2650' : T.textPrimary;
            const inkS = customBg ? '#6B6690' : T.textSecondary;
            const inkM = customBg ? '#8A84A8' : T.textMuted;
            const tags = parseTags(note.tag);
            const checklist = Array.isArray(note.checklist) ? note.checklist : [];
            const checklistPreview = checklist.slice(0, 2);
            const doneChecklist = checklist.filter((c) => c.done).length;

            return (
              <TouchableOpacity
                key={note.id}
                style={[styles.noteCard, { backgroundColor: cardBg }]}
                onPress={() => setView({ mode: 'detail', note })}
                onLongPress={() => deleteNote(note.id)}
                activeOpacity={0.85}
              >
                <View style={styles.noteTopRow}>
                  {category ? (
                    <View style={[styles.noteCategoryBadge, { backgroundColor: '#fff' }]}>
                      <Text style={[styles.noteCategoryText, { color: accentColor }]}>
                        {category.name}
                      </Text>
                    </View>
                  ) : <View />}
                  
                  <TouchableOpacity onPress={() => togglePin(note)} activeOpacity={0.7} hitSlop={10}>
                    <Ionicons
                      name={note.is_pinned ? 'bookmark' : 'bookmark-outline'}
                      size={18}
                      color={accentColor}
                    />
                  </TouchableOpacity>
                </View>

                <Text style={[styles.noteTitle, { color: inkP }]} numberOfLines={2}>
                  {note.title || t('note.untitled')}
                </Text>
                <Text style={[styles.noteContent, { color: inkS }]} numberOfLines={3}>
                  {stripHtml(note.content) || t('notes.noContent')}
                </Text>

                {checklistPreview.length > 0 && (
                  <View style={styles.checklistBox}>
                    {checklistPreview.map((item, index) => (
                      <TouchableOpacity
                        key={index}
                        style={styles.checklistRow}
                        onPress={() => toggleChecklistItem(note, index)}
                        activeOpacity={0.7}
                      >
                        <Ionicons
                          name={item.done ? 'checkmark-circle' : 'ellipse-outline'}
                          size={14}
                          color={item.done ? accentColor : inkM}
                        />
                        <Text
                          style={[styles.checklistText, { color: inkP }, item.done && [styles.checklistTextDone, { color: inkM }]]}
                          numberOfLines={1}
                        >
                          {item.title}
                        </Text>
                      </TouchableOpacity>
                    ))}
                    {checklist.length > 2 && (
                      <Text style={styles.checklistMore}>{t('notes.more', { n: checklist.length - 2 })}</Text>
                    )}
                  </View>
                )}

                <View style={styles.noteFooterRow}>
                  {tags.length > 0 ? (
                    <View style={styles.tagRow}>
                      {tags.slice(0, 1).map((tag) => (
                        <Text key={tag} style={[styles.tagText, { color: getTagColor(tag, T) }]}>
                          #{tag}
                        </Text>
                      ))}
                    </View>
                  ) : <View />}
                  <Text style={[styles.noteDate, { color: inkM }]}>{formatShortDate(note.updated_at, locale)}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <Modal visible={!!folderModal} transparent animationType="fade" onRequestClose={() => setFolderModal(null)}>
        <View style={styles.fModalWrap}>
          <View style={styles.fModalCard}>
            <Text style={styles.fModalTitle}>
              {folderModal?.mode === 'rename'
                ? en ? 'Rename folder' : 'Ganti nama folder'
                : en ? 'New folder' : 'Folder baru'}
            </Text>
            <TextInput
              style={styles.fModalInput}
              value={folderName}
              onChangeText={(v) => setFolderName(v.slice(0, 60))}
              placeholder={en ? 'Folder name' : 'Nama folder'}
              placeholderTextColor={T.textMuted}
              autoFocus
              onSubmitEditing={saveFolder}
              returnKeyType="done"
            />
            <View style={styles.fModalBtns}>
              <TouchableOpacity style={styles.fCancel} onPress={() => setFolderModal(null)} activeOpacity={0.7}>
                <Text style={styles.fCancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.fSave, (!folderName.trim() || savingFolder) && { opacity: 0.5 }]}
                onPress={saveFolder}
                disabled={!folderName.trim() || savingFolder}
                activeOpacity={0.85}
              >
                <Text style={styles.fSaveText}>{en ? 'Save' : 'Simpan'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <BottomNav activeTab={activeTab} onNavigate={onNavigate} />
    </View>
  );
}

const makeStyles = (T) => ({
  folderBlock: { marginBottom: 12 },
  crumbRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  crumbItem: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 120 },
  crumb: { fontSize: T.fs(13), fontWeight: '600', color: T.textSecondary },
  crumbOn: { color: T.primary, fontWeight: '800' },
  folderRow: { gap: 10 },
  folderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: T.primarySoft,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: 200,
  },
  folderChipText: { fontSize: T.fs(13), fontWeight: '700', color: T.primary },
  folderAdd: { backgroundColor: T.bgSubtle },
  fModalWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 },
  fModalCard: { backgroundColor: T.surface, borderRadius: 20, padding: 20 },
  fModalTitle: { fontSize: T.fs(17), fontWeight: '800', color: T.textPrimary, marginBottom: 14 },
  fModalInput: {
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: T.borderSoft,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: T.fs(15),
    color: T.textPrimary,
  },
  fModalBtns: { flexDirection: 'row', gap: 10, marginTop: 16 },
  fCancel: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: RADIUS.md, backgroundColor: T.bgSubtle },
  fCancelText: { color: T.textSecondary, fontWeight: '700', fontSize: T.fs(14) },
  fSave: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: RADIUS.md, backgroundColor: T.primary },
  fSaveText: { color: '#fff', fontWeight: '700', fontSize: T.fs(14) },
  screen: { flex: 1, backgroundColor: T.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  brand: { fontSize: T.fs(20), fontWeight: '800', color: T.primary },
  brandSubtitle: { fontSize: T.fs(12), color: T.textSecondary },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.card,
  },
  
  container: { paddingHorizontal: 20, paddingBottom: 40 },
  
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  searchInput: { flex: 1, fontSize: T.fs(15), color: T.textPrimary },
  
  categoryRow: { gap: 8, paddingBottom: 16 },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.border,
  },
  categoryChipActive: { backgroundColor: T.primary, borderColor: T.primary },
  categoryDot: { width: 8, height: 8, borderRadius: 4 },
  categoryChipText: { fontSize: T.fs(13), color: T.textSecondary, fontWeight: '600' },
  categoryChipTextActive: { color: '#fff' },
  
  summaryCard: {
    backgroundColor: T.primarySoft,
    borderRadius: RADIUS.lg,
    padding: 16,
    marginBottom: 20,
  },
  summaryHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  summaryDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: T.primary },
  summaryLabel: { fontSize: T.fs(11), fontWeight: '700', color: T.primary, letterSpacing: 0.5 },
  summarySubtitle: { fontSize: T.fs(14), color: T.textPrimary, fontWeight: '600' },
  
  emptyState: { alignItems: 'center', marginTop: 40, paddingHorizontal: 40 },
  emptyTitle: { fontSize: T.fs(16), fontWeight: '700', color: T.textPrimary, marginTop: 16 },
  emptySubtitle: { fontSize: T.fs(14), color: T.textSecondary, marginTop: 6, textAlign: 'center' },

  // GRID LAYOUT
  notesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  noteCard: {
    width: '48%', // Setengah layar dikurangi gap
    borderRadius: RADIUS.lg,
    padding: 16,
    marginBottom: 16,
    minHeight: 160, // Biar rapi walau isinya sedikit
  },
  noteTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  noteCategoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  noteCategoryText: { fontSize: T.fs(10), fontWeight: '700' },
  noteTitle: { fontSize: T.fs(15), fontWeight: '800', color: T.textPrimary, marginBottom: 6 },
  noteContent: { fontSize: T.fs(12), color: T.textSecondary, lineHeight: T.fs(18), marginBottom: 12 },
  
  checklistBox: {
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 10,
  },
  checklistRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  checklistText: { flex: 1, fontSize: T.fs(11), color: T.textPrimary, fontWeight: '500' },
  checklistTextDone: { textDecorationLine: 'line-through', color: T.textMuted },
  checklistMore: { fontSize: T.fs(10), color: T.textMuted, marginLeft: 20 },
  
  noteFooterRow: {
    marginTop: 'auto', // Mendorong footer ke paling bawah kartu
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagText: { fontSize: T.fs(10), fontWeight: '700' },
  noteDate: { fontSize: T.fs(10), color: T.textMuted, fontWeight: '600' },
});