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
import { COLORS, RADIUS, FONT, SHADOW } from '../lib/theme';
import NoteEditorScreen from './NoteEditorScreen';
import NoteDetailScreen from './NoteDetailScreen';
// Sesuaikan path import ini jika NotesScreen ada di dalam folder components
import BottomNav from '../components/ui/BottomNav';

const TAG_COLORS = {
  proyek: COLORS.primary,
  personal: COLORS.success,
  desain: COLORS.warning,
  kerja: COLORS.info,
  ide: '#C14F8E',
};

function getTagColor(tag) {
  const key = (tag || '').toLowerCase();
  return TAG_COLORS[key] || COLORS.primary;
}

function parseTags(tagString) {
  if (!tagString) return [];
  return tagString.split(',').map((t) => t.trim()).filter(Boolean);
}

function stripHtml(html) {
  if (!html) return '';
  return html.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
}

function formatShortDate(dateString) {
  return new Date(dateString).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function toDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function NotesScreen({ onNavigate, activeTab }) {
  const insets = useSafeAreaInsets();
  const [notes, setNotes] = useState([]);
  const [categories, setCategories] = useState([]);
  const [doneTodayCount, setDoneTodayCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState(null);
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

  // --- ROUTING KE DETAIL / EDITOR ---
  if (view.mode === 'edit') {
    return (
      <NoteEditorScreen
        note={view.note}
        onClose={() => setView({ mode: 'list' })}
        onSaved={() => { setView({ mode: 'list' }); fetchNotes(); }}
        onDeleted={() => { setView({ mode: 'list' }); fetchNotes(); }}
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
          <Text style={styles.brandSubtitle}>Catatan Saya</Text>
        </View>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => setView({ mode: 'edit', note: null })}
          activeOpacity={0.8}
        >
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        
        {/* SEARCH BAR */}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color={COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Cari catatan, tag, atau ide..."
            placeholderTextColor={COLORS.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          <Ionicons name="mic-outline" size={20} color={COLORS.textMuted} />
        </View>

        {/* KATEGORI SCROLL */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
          <TouchableOpacity
            style={[styles.categoryChip, !activeCategoryId && styles.categoryChipActive]}
            onPress={() => setActiveCategoryId(null)}
            activeOpacity={0.8}
          >
            <Ionicons name="sparkles" size={14} color={!activeCategoryId ? '#fff' : COLORS.primary} />
            <Text style={[styles.categoryChipText, !activeCategoryId && styles.categoryChipTextActive]}>
              Semua ({notes.length})
            </Text>
          </TouchableOpacity>

          {categories.map((c) => {
            const isActive = activeCategoryId === c.id;
            return (
              <TouchableOpacity
                key={c.id}
                style={[styles.categoryChip, isActive && { backgroundColor: c.color || COLORS.primary, borderColor: c.color || COLORS.primary }]}
                onPress={() => setActiveCategoryId((prev) => (prev === c.id ? null : c.id))}
                activeOpacity={0.8}
              >
                <View style={[styles.categoryDot, { backgroundColor: isActive ? '#fff' : (c.color || COLORS.primary) }]} />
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
            <Text style={styles.summaryLabel}>SEMANGAT PRODUKTIF HARI INI!</Text>
          </View>
          <Text style={styles.summarySubtitle}>
            {doneTodayCount} tugas terselesaikan dari {notes.length} catatan aktif
          </Text>
        </View>

        {!loading && processedNotes.length === 0 && (
          <View style={styles.emptyState}>
            <Ionicons name="document-text-outline" size={48} color={COLORS.border} />
            <Text style={styles.emptyTitle}>
              {searchQuery ? 'Catatan tidak ditemukan' : 'Belum ada catatan'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {searchQuery ? 'Coba kata kunci lain' : 'Ketuk tombol + untuk membuat catatan pertamamu'}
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
              : (category ? (category.color || COLORS.primary) + '20' : COLORS.bgSubtle);
            
            const accentColor = category?.color || COLORS.primary;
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

                <Text style={styles.noteTitle} numberOfLines={2}>
                  {note.title || 'Tanpa judul'}
                </Text>
                <Text style={styles.noteContent} numberOfLines={3}>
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
                          size={14}
                          color={item.done ? accentColor : COLORS.textMuted}
                        />
                        <Text
                          style={[styles.checklistText, item.done && styles.checklistTextDone]}
                          numberOfLines={1}
                        >
                          {item.title}
                        </Text>
                      </TouchableOpacity>
                    ))}
                    {checklist.length > 2 && (
                      <Text style={styles.checklistMore}>+{checklist.length - 2} lagi</Text>
                    )}
                  </View>
                )}

                <View style={styles.noteFooterRow}>
                  {tags.length > 0 ? (
                    <View style={styles.tagRow}>
                      {tags.slice(0, 1).map((tag) => (
                        <Text key={tag} style={[styles.tagText, { color: getTagColor(tag) }]}>
                          #{tag}
                        </Text>
                      ))}
                    </View>
                  ) : <View />}
                  <Text style={styles.noteDate}>{formatShortDate(note.updated_at)}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <BottomNav activeTab={activeTab} onNavigate={onNavigate} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  brand: { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  brandSubtitle: { fontSize: 12, color: COLORS.textSecondary },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.card,
  },
  
  container: { paddingHorizontal: 20, paddingBottom: 40 },
  
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgSubtle,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
  },
  searchInput: { flex: 1, fontSize: 15, color: COLORS.textPrimary },
  
  categoryRow: { gap: 8, paddingBottom: 16 },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  categoryChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  categoryDot: { width: 8, height: 8, borderRadius: 4 },
  categoryChipText: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  categoryChipTextActive: { color: '#fff' },
  
  summaryCard: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.lg,
    padding: 16,
    marginBottom: 20,
  },
  summaryHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  summaryDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary },
  summaryLabel: { fontSize: 11, fontWeight: '700', color: COLORS.primary, letterSpacing: 0.5 },
  summarySubtitle: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '600' },
  
  emptyState: { alignItems: 'center', marginTop: 40, paddingHorizontal: 40 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary, marginTop: 16 },
  emptySubtitle: { fontSize: 14, color: COLORS.textSecondary, marginTop: 6, textAlign: 'center' },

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
  noteCategoryText: { fontSize: 10, fontWeight: '700' },
  noteTitle: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  noteContent: { fontSize: 12, color: COLORS.textSecondary, lineHeight: 18, marginBottom: 12 },
  
  checklistBox: {
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 10,
  },
  checklistRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  checklistText: { flex: 1, fontSize: 11, color: COLORS.textPrimary, fontWeight: '500' },
  checklistTextDone: { textDecorationLine: 'line-through', color: COLORS.textMuted },
  checklistMore: { fontSize: 10, color: COLORS.textMuted, marginLeft: 20 },
  
  noteFooterRow: {
    marginTop: 'auto', // Mendorong footer ke paling bawah kartu
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagText: { fontSize: 10, fontWeight: '700' },
  noteDate: { fontSize: 10, color: COLORS.textMuted, fontWeight: '600' },
});