import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Linking,
  Alert,
  ActivityIndicator,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useLocale } from '../lib/i18n';

/* ------------------------------------------------------------------ */
/* HELPER                                                              */
/* ------------------------------------------------------------------ */

// Tambahkan https:// kalau belum ada skema; kembalikan null kalau bukan tautan valid
function normalizeUrl(raw) {
  let u = (raw || '').trim();
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(u) && !/^[^/\s]+\.[^/\s]+:\d+/.test(u)) return null; // skema lain (javascript:, dll.)
    u = `https://${u}`;
  }
  if (/\s/.test(u) || u.length > 2048) return null;
  try {
    const host = new URL(u).hostname;
    if (!host.includes('.')) return null;
  } catch (e) {
    return null;
  }
  return u;
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (e) {
    return url;
  }
}

function parseTags(text) {
  const seen = new Set();
  return (text || '')
    .split(/[,\n]/)
    .map((t) => t.replace(/#/g, '').trim().toLowerCase().slice(0, 24))
    .filter((t) => {
      if (!t || seen.has(t)) return false;
      seen.add(t);
      return true;
    })
    .slice(0, 8);
}

/* ------------------------------------------------------------------ */
/* LAYAR                                                               */
/* ------------------------------------------------------------------ */
export default function BookmarksScreen({ onBack, onNavigate }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const en = locale === 'en-US';

  const tx = en
    ? {
        title: 'Bookmarks',
        search: 'Search title, link, or tag...',
        all: 'All',
        favorites: 'Favorites',
        empty: 'No bookmarks yet.',
        emptyHint: 'Tap + to save your first link.',
        noMatch: 'Nothing matches your search.',
        newTitle: 'New bookmark',
        editTitle: 'Edit bookmark',
        url: 'Link',
        urlPh: 'https://example.com/article',
        name: 'Title (optional)',
        namePh: 'Defaults to the website name',
        note: 'Note (optional)',
        tags: 'Tags (comma separated)',
        tagsPh: 'reading, design',
        save: 'Save',
        cancel: 'Cancel',
        del: 'Delete bookmark',
        delQ: 'Delete this bookmark?',
        confirm: 'Delete',
        failed: 'Failed',
        badUrl: 'That does not look like a valid web link.',
        dupe: 'This link is already saved.',
        openFail: 'Could not open this link.',
        loadFail: 'Could not load bookmarks.',
      }
    : {
        title: 'Bookmark',
        search: 'Cari judul, tautan, atau tag...',
        all: 'Semua',
        favorites: 'Favorit',
        empty: 'Belum ada bookmark.',
        emptyHint: 'Ketuk + untuk menyimpan tautan pertamamu.',
        noMatch: 'Tidak ada yang cocok dengan pencarianmu.',
        newTitle: 'Bookmark baru',
        editTitle: 'Edit bookmark',
        url: 'Tautan',
        urlPh: 'https://contoh.com/artikel',
        name: 'Judul (opsional)',
        namePh: 'Kosongkan untuk memakai nama situs',
        note: 'Catatan (opsional)',
        tags: 'Tag (pisahkan dengan koma)',
        tagsPh: 'bacaan, desain',
        save: 'Simpan',
        cancel: 'Batal',
        del: 'Hapus bookmark',
        delQ: 'Hapus bookmark ini?',
        confirm: 'Hapus',
        failed: 'Gagal',
        badUrl: 'Itu bukan tautan web yang valid.',
        dupe: 'Tautan ini sudah tersimpan.',
        openFail: 'Tidak bisa membuka tautan ini.',
        loadFail: 'Bookmark gagal dimuat.',
      };

  const [me, setMe] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [onlyFav, setOnlyFav] = useState(false);

  // formulir
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null); // objek bookmark atau null
  const [fUrl, setFUrl] = useState('');
  const [fTitle, setFTitle] = useState('');
  const [fNote, setFNote] = useState('');
  const [fTags, setFTags] = useState('');
  const [saving, setSaving] = useState(false);

  const goBack = onBack || (() => onNavigate?.('Home'));

  const load = useCallback(async () => {
    setError(false);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    setMe(user.id);
    const { data, error: err } = await supabase
      .from('bookmarks')
      .select('id, url, title, note, tags, is_favorite, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(500);
    if (err) setError(true);
    setItems(data || []);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((b) => {
      if (onlyFav && !b.is_favorite) return false;
      if (!q) return true;
      return (
        (b.title || '').toLowerCase().includes(q) ||
        b.url.toLowerCase().includes(q) ||
        (b.note || '').toLowerCase().includes(q) ||
        (b.tags || []).some((t) => t.includes(q.replace('#', '')))
      );
    });
  }, [items, query, onlyFav]);

  function openForm(b) {
    setEditing(b || null);
    setFUrl(b?.url || '');
    setFTitle(b?.title || '');
    setFNote(b?.note || '');
    setFTags((b?.tags || []).join(', '));
    setShowForm(true);
  }

  async function handleSave() {
    const url = normalizeUrl(fUrl);
    if (!url) {
      Alert.alert(tx.failed, tx.badUrl);
      return;
    }
    const payload = {
      url,
      title: fTitle.trim() || null,
      note: fNote.trim() || null,
      tags: parseTags(fTags),
    };
    setSaving(true);
    const { error: err } = editing
      ? await supabase.from('bookmarks').update(payload).eq('id', editing.id)
      : await supabase.from('bookmarks').insert({ ...payload, user_id: me });
    setSaving(false);
    if (err) {
      if (err.code === '23505') Alert.alert(tx.failed, tx.dupe);
      else if (err.code === '23514') Alert.alert(tx.failed, tx.badUrl);
      else Alert.alert(tx.failed, err.message);
      return;
    }
    setShowForm(false);
    load();
  }

  function confirmDelete() {
    if (!editing) return;
    Alert.alert(tx.del, tx.delQ, [
      { text: tx.cancel, style: 'cancel' },
      {
        text: tx.confirm,
        style: 'destructive',
        onPress: async () => {
          const { error: err } = await supabase.from('bookmarks').delete().eq('id', editing.id);
          if (err) {
            Alert.alert(tx.failed, err.message);
            return;
          }
          setShowForm(false);
          load();
        },
      },
    ]);
  }

  async function toggleFav(b) {
    const next = !b.is_favorite;
    setItems((prev) => prev.map((x) => (x.id === b.id ? { ...x, is_favorite: next } : x)));
    const { error: err } = await supabase.from('bookmarks').update({ is_favorite: next }).eq('id', b.id);
    if (err) {
      setItems((prev) => prev.map((x) => (x.id === b.id ? { ...x, is_favorite: !next } : x)));
      Alert.alert(tx.failed, err.message);
    }
  }

  function openLink(b) {
    Linking.openURL(b.url).catch(() => Alert.alert(tx.failed, tx.openFail));
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} activeOpacity={0.7} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{tx.title}</Text>
        <TouchableOpacity style={styles.addButton} activeOpacity={0.8} onPress={() => openForm(null)}>
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={18} color={T.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder={tx.search}
          placeholderTextColor={T.textMuted}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {!!query && (
          <TouchableOpacity onPress={() => setQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={18} color={T.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.chipRow}>
        {[
          { id: false, label: `${tx.all} (${items.length})` },
          { id: true, label: `${tx.favorites} (${items.filter((b) => b.is_favorite).length})` },
        ].map((c) => (
          <TouchableOpacity
            key={String(c.id)}
            style={[styles.chip, onlyFav === c.id && styles.chipOn]}
            onPress={() => setOnlyFav(c.id)}
            activeOpacity={0.8}
          >
            <Text style={[styles.chipText, onlyFav === c.id && { color: '#fff' }]}>{c.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={T.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + 32 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={T.primary}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
            />
          }
        >
          {error && <Text style={styles.warn}>{tx.loadFail}</Text>}

          {shown.length === 0 && !error && (
            <View style={styles.emptyBox}>
              <Ionicons name="bookmark-outline" size={44} color={T.border} />
              <Text style={styles.emptyTitle}>{items.length === 0 ? tx.empty : tx.noMatch}</Text>
              {items.length === 0 && <Text style={styles.emptyHint}>{tx.emptyHint}</Text>}
            </View>
          )}

          {shown.map((b) => (
            <TouchableOpacity key={b.id} style={styles.card} onPress={() => openLink(b)} activeOpacity={0.85}>
              <View style={styles.iconBox}>
                <Ionicons name="link-outline" size={20} color={T.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle} numberOfLines={2}>{b.title || hostOf(b.url)}</Text>
                <Text style={styles.cardUrl} numberOfLines={1}>{hostOf(b.url)}</Text>
                {!!b.note && <Text style={styles.cardNote} numberOfLines={2}>{b.note}</Text>}
                {(b.tags || []).length > 0 && (
                  <View style={styles.tagRow}>
                    {b.tags.map((t) => (
                      <View key={t} style={styles.tag}>
                        <Text style={styles.tagText}>#{t}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
              <View style={styles.actions}>
                <TouchableOpacity onPress={() => toggleFav(b)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Ionicons
                    name={b.is_favorite ? 'star' : 'star-outline'}
                    size={20}
                    color={b.is_favorite ? T.star || T.warning : T.textMuted}
                  />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => openForm(b)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Ionicons name="create-outline" size={20} color={T.textMuted} />
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <Modal visible={showForm} transparent animationType="slide" onRequestClose={() => setShowForm(false)}>
        <KeyboardAvoidingView style={styles.modalWrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <Text style={styles.sheetTitle}>{editing ? tx.editTitle : tx.newTitle}</Text>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 380 }}>
              <Text style={styles.label}>{tx.url}</Text>
              <TextInput
                style={styles.input}
                value={fUrl}
                onChangeText={setFUrl}
                placeholder={tx.urlPh}
                placeholderTextColor={T.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                autoFocus={!editing}
              />
              <Text style={styles.label}>{tx.name}</Text>
              <TextInput
                style={styles.input}
                value={fTitle}
                onChangeText={(v) => setFTitle(v.slice(0, 200))}
                placeholder={tx.namePh}
                placeholderTextColor={T.textMuted}
              />
              <Text style={styles.label}>{tx.note}</Text>
              <TextInput
                style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
                value={fNote}
                onChangeText={(v) => setFNote(v.slice(0, 1000))}
                multiline
              />
              <Text style={styles.label}>{tx.tags}</Text>
              <TextInput
                style={styles.input}
                value={fTags}
                onChangeText={setFTags}
                placeholder={tx.tagsPh}
                placeholderTextColor={T.textMuted}
                autoCapitalize="none"
              />
            </ScrollView>

            <View style={styles.sheetButtons}>
              {editing && (
                <TouchableOpacity style={styles.delBtn} onPress={confirmDelete} activeOpacity={0.8}>
                  <Ionicons name="trash-outline" size={20} color={T.danger} />
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowForm(false)} activeOpacity={0.7}>
                <Text style={styles.cancelText}>{tx.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, saving && { opacity: 0.7 }]}
                onPress={handleSave}
                disabled={saving}
                activeOpacity={0.85}
              >
                {saving ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.saveText}>{tx.save}</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: T.bgSubtle },
  headerTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.card,
  },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 20,
    marginBottom: 12,
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: T.borderSoft,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchInput: { flex: 1, fontSize: T.fs(14), color: T.textPrimary, padding: 0 },
  chipRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, marginBottom: 8 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: RADIUS.pill, backgroundColor: T.bgSubtle },
  chipOn: { backgroundColor: T.primary },
  chipText: { fontSize: T.fs(13), fontWeight: '700', color: T.textSecondary },

  container: { paddingHorizontal: 20, paddingTop: 8 },
  warn: { fontSize: T.fs(12), color: T.danger, marginBottom: 10 },
  emptyBox: { alignItems: 'center', paddingVertical: 60, gap: 10 },
  emptyTitle: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  emptyHint: { fontSize: T.fs(13), color: T.textSecondary },

  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  iconBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: T.primarySoft, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  cardUrl: { fontSize: T.fs(12), color: T.primary, marginTop: 2 },
  cardNote: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 6, lineHeight: T.fs(17) },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  tag: { backgroundColor: T.bgSubtle, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 3 },
  tagText: { fontSize: T.fs(11), fontWeight: '700', color: T.textSecondary },
  actions: { gap: 14, alignItems: 'center' },

  modalWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: T.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  sheetTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary, marginBottom: 8 },
  label: { fontSize: T.fs(12), fontWeight: '700', color: T.textSecondary, marginTop: 12, marginBottom: 6 },
  input: {
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: T.borderSoft,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: T.fs(15),
    color: T.textPrimary,
  },
  sheetButtons: { flexDirection: 'row', gap: 10, marginTop: 18 },
  delBtn: { width: 48, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.md, backgroundColor: T.dangerSoft },
  cancelBtn: { flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: RADIUS.md, backgroundColor: T.bgSubtle },
  cancelText: { color: T.textSecondary, fontWeight: '700', fontSize: T.fs(15) },
  saveBtn: { flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: RADIUS.md, backgroundColor: T.primary },
  saveText: { color: '#fff', fontWeight: '700', fontSize: T.fs(15) },
});