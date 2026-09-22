import { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import NoteEditorScreen from './NoteEditorScreen';
import NoteDetailScreen from './NoteDetailScreen';

const TAG_COLORS = {
  proyek: '#8B6FD1',
  personal: '#4A9B6E',
  desain: '#D18B4F',
  kerja: '#4F86D1',
  ide: '#C14F8E',
  ideas: '#C14F8E',
};

function getTagColor(tag) {
  const key = (tag || '').toLowerCase();
  return TAG_COLORS[key] || '#8B6FD1';
}

function parseTags(tagString) {
  if (!tagString) return [];
  return tagString
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

function stripHtml(html) {
  if (!html) return '';
  return html.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
}

function formatShortDate(dateString) {
  return new Date(dateString)
    .toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function toDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// view = { mode: 'list' } | { mode: 'detail', note } | { mode: 'edit', note (null = new) }
export default function NotesScreen({ onNavigate, activeTab }) {
  const insets = useSafeAreaInsets();
  const [notes, setNotes] = useState([]);
  const [categories, setCategories] = useState([]);
  const [doneTodayCount, setDoneTodayCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState(null); // null = Semua
  const [view, setView] = useState({ mode: 'list' });

  const categoryMap = useMemo(() => {
    const map = {};
    categories.forEach((c) => { map[c.id] = c; });
    return map;
  }, [categories]);

  useEffect(() => {
    fetchNotes();
    fetchCategories();
    fetchTaskSummary();
  }, []);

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

  // Dipakai untuk kartu ringkasan "X tugas terselesaikan hari ini" —
  // ini SATU-SATUNYA tempat NotesScreen menyentuh tabel tasks, cuma untuk hitung angka.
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

    list.sort((a, b) => {
      if (!!b.is_pinned - !!a.is_pinned !== 0) return !!b.is_pinned - !!a.is_pinned;
      return new Date(b.updated_at) - new Date(a.updated_at);
    });

    return list;
  }, [notes, searchQuery, activeCategoryId]);

  if (view.mode === 'edit') {
    return (
      <NoteEditorScreen
        note={view.note}
        onClose={() => setView({ mode: 'list' })}
        onSaved={() => {
          setView({ mode: 'list' });
          fetchNotes();
        }}
        onDeleted={() => {
          setView({ mode: 'list' });
          fetchNotes();
        }}
      />
    );
  }

  if (view.mode === 'detail') {
    return (
      <NoteDetailScreen
        note={view.note}
        onBack={() => {
          setView({ mode: 'list' });
          fetchNotes();
        }}
        onEdit={(note) => setView({ mode: 'edit', note })}
        onDeleted={() => {
          setView({ mode: 'list' });
          fetchNotes();
        }}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>Lamora</Text>
          <Text style={styles.brandSubtitle}>Catatan Saya</Text>
        </View>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => setView({ mode: 'edit', note: null })}
          activeOpacity={0.7}
        >
          <Ionicons name="add" size={22} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color="#B3A6D9" />
          <TextInput
            style={styles.searchInput}
            placeholder="Cari catatan, tag, atau ide..."
            placeholderTextColor="#C6B8E8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          <Ionicons name="mic-outline" size={18} color="#B3A6D9" />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryRow}
        >
          <TouchableOpacity
            style={[styles.categoryChip, !activeCategoryId && styles.categoryChipActive]}
            onPress={() => setActiveCategoryId(null)}
            activeOpacity={0.7}
          >
            <Ionicons
              name="sparkles"
              size={12}
              color={!activeCategoryId ? '#fff' : '#8B6FD1'}
            />
            <Text style={[styles.categoryChipText, !activeCategoryId && styles.categoryChipTextActive]}>
              Semua ({notes.length})
            </Text>
          </TouchableOpacity>

          {categories.map((c) => {
            const isActive = activeCategoryId === c.id;
            return (
              <TouchableOpacity
                key={c.id}
                style={[styles.categoryChip, isActive && { backgroundColor: c.color || '#8B6FD1' }]}
                onPress={() => setActiveCategoryId((prev) => (prev === c.id ? null : c.id))}
                activeOpacity={0.7}
              >
                <View style={[styles.categoryDot, { backgroundColor: isActive ? '#fff' : (c.color || '#8B6FD1') }]} />
                <Text style={[styles.categoryChipText, isActive && styles.categoryChipTextActive]}>
                  {c.name} ({categoryCounts[c.id] || 0})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.summaryCard}>
          <View style={styles.summaryHeaderRow}>
            <View style={styles.summaryDot} />
            <Text style={styles.summaryLabel}>SEMANGAT PRODUKTIF HARI INI!</Text>
          </View>
          <Text style={styles.summarySubtitle}>
            {doneTodayCount} tugas terselesaikan dari {notes.length} catatan aktif
          </Text>
        </View>

        {!loading && processedNotes.length === 0 && (
          <View style={styles.emptyState}>
            <Ionicons name="document-text-outline" size={48} color="#C6B8E8" />
            <Text style={styles.emptyTitle}>
              {searchQuery ? 'Catatan tidak ditemukan' : 'Belum ada catatan'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {searchQuery ? 'Coba kata kunci lain' : 'Ketuk tombol + untuk membuat catatan pertamamu'}
            </Text>
          </View>
        )}

        {processedNotes.map((note) => {
          const category = note.category_id ? categoryMap[note.category_id] : null;
          const hasCustomColor = note.color && note.color !== '#FFFFFF';
          const cardBg = hasCustomColor
            ? note.color
            : category
            ? (category.color || '#8B6FD1') + '1A'
            : '#FFFFFF';
          const accentColor = hasCustomColor ? '#8B6FD1' : (category?.color || '#8B6FD1');
          const tags = parseTags(note.tag);
          const checklist = Array.isArray(note.checklist) ? note.checklist : [];
          const checklistPreview = checklist.slice(0, 3);
          const doneChecklist = checklist.filter((c) => c.done).length;

          return (
            <TouchableOpacity
              key={note.id}
              style={[styles.noteCard, { backgroundColor: cardBg }]}
              onPress={() => setView({ mode: 'detail', note })}
              onLongPress={() => deleteNote(note.id)}
              activeOpacity={0.8}
            >
              <View style={styles.noteTopRow}>
                {category ? (
                  <View style={[styles.categoryBadge, { backgroundColor: (category.color || '#8B6FD1') + '33' }]}>
                    <Text style={[styles.categoryBadgeText, { color: category.color || '#8B6FD1' }]}>
                      {category.name}
                    </Text>
                  </View>
                ) : (
                  <View />
                )}
                <TouchableOpacity onPress={() => togglePin(note)} activeOpacity={0.7} hitSlop={8}>
                  <Ionicons
                    name={note.is_pinned ? 'bookmark' : 'bookmark-outline'}
                    size={16}
                    color={accentColor}
                  />
                </TouchableOpacity>
              </View>

              <Text style={styles.noteTitle} numberOfLines={1}>
                {note.title || 'Tanpa judul'}
              </Text>
              <Text style={styles.noteContent} numberOfLines={2}>
                {stripHtml(note.content) || 'Tidak ada isi'}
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
                        size={16}
                        color={item.done ? '#4A9B6E' : '#B3A6D9'}
                      />
                      <Text
                        style={[styles.checklistText, item.done && styles.checklistTextDone]}
                        numberOfLines={1}
                      >
                        {item.title}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {checklist.length > 3 && (
                    <Text style={styles.checklistMore}>+{checklist.length - 3} lagi</Text>
                  )}
                  {checklist.length > 0 && (
                    <Text style={styles.checklistCount}>
                      {doneChecklist}/{checklist.length} selesai
                    </Text>
                  )}
                </View>
              )}

              <View style={styles.noteFooterRow}>
                {tags.length > 0 ? (
                  <View style={styles.tagRow}>
                    {tags.map((tag) => (
                      <Text key={tag} style={[styles.tagText, { color: getTagColor(tag) }]}>
                        #{tag}
                      </Text>
                    ))}
                  </View>
                ) : (
                  <View />
                )}
                <Text style={styles.noteDate}>{formatShortDate(note.updated_at)}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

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
    paddingBottom: 16,
  },
  brand: { fontSize: 18, fontWeight: '700', color: '#8B6FD1' },
  brandSubtitle: { fontSize: 11, color: '#A794D1' },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#8B6FD1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: { paddingHorizontal: 20, paddingBottom: 20 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 14,
    gap: 10,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#3A2E5C' },
  categoryRow: { gap: 8, paddingBottom: 4, marginBottom: 14 },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E6DAF7',
  },
  categoryChipActive: { backgroundColor: '#8B6FD1', borderColor: '#8B6FD1' },
  categoryDot: { width: 7, height: 7, borderRadius: 4 },
  categoryChipText: { fontSize: 12, color: '#8C7FAE', fontWeight: '600' },
  categoryChipTextActive: { color: '#fff' },
  summaryCard: {
    backgroundColor: '#E6DAF7',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  summaryHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  summaryDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#8B6FD1' },
  summaryLabel: { fontSize: 10, fontWeight: '700', color: '#8B6FD1', letterSpacing: 0.4 },
  summarySubtitle: { fontSize: 13, color: '#3A2E5C', fontWeight: '600' },
  emptyState: { alignItems: 'center', marginTop: 60, paddingHorizontal: 40 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#3A2E5C', marginTop: 12 },
  emptySubtitle: { fontSize: 13, color: '#A794D1', marginTop: 4, textAlign: 'center' },
  noteCard: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  noteTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  categoryBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  categoryBadgeText: { fontSize: 11, fontWeight: '700' },
  noteTitle: { fontSize: 16, fontWeight: '700', color: '#3A2E5C', marginBottom: 4 },
  noteContent: { fontSize: 13, color: '#6B5A94', lineHeight: 19, marginBottom: 10 },
  checklistBox: {
    backgroundColor: 'rgba(255,255,255,0.6)',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  checklistRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  checklistText: { flex: 1, fontSize: 13, color: '#3A2E5C' },
  checklistTextDone: { textDecorationLine: 'line-through', color: '#A794D1' },
  checklistMore: { fontSize: 11, color: '#8C7FAE', marginLeft: 24, marginBottom: 2 },
  checklistCount: { fontSize: 11, color: '#8C7FAE', fontWeight: '600', marginTop: 2 },
  noteFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, flex: 1 },
  tagText: { fontSize: 11, fontWeight: '600' },
  noteDate: { fontSize: 11, color: '#8C7FAE' },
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
});