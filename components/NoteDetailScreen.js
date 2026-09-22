import { useState, useEffect } from 'react';
import { useWindowDimensions, Linking } from 'react-native';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RenderHtml from 'react-native-render-html';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { supabase } from '../lib/supabase';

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

function iconForFileType(fileType, fileName) {
  const type = (fileType || '').toLowerCase();
  const name = (fileName || '').toLowerCase();
  if (type.includes('image') || /\.(png|jpg|jpeg|gif|webp)$/.test(name)) return 'image-outline';
  if (type.includes('pdf') || name.endsWith('.pdf')) return 'document-text-outline';
  if (type.includes('audio') || /\.(m4a|mp3|wav)$/.test(name)) return 'musical-notes-outline';
  return 'document-outline';
}

// RenderHtml tidak bisa menampilkan tag <audio>, jadi kita pisahkan
// dulu sebelum dikirim ke RenderHtml, dan tampilkan sebagai pemutar
// suara native terpisah.
function extractAudio(html) {
  if (!html) return { cleanedHtml: '', audioUrls: [] };
  const audioUrls = [];
  const audioTagRegex = /<div[^>]*>\s*<audio[^>]*src=["']([^"']+)["'][^>]*><\/audio>\s*<\/div>|<audio[^>]*src=["']([^"']+)["'][^>]*><\/audio>/g;
  const cleanedHtml = html.replace(audioTagRegex, (match, src1, src2) => {
    const src = src1 || src2;
    if (src) audioUrls.push(src);
    return '';
  });
  return { cleanedHtml, audioUrls };
}

function VoiceNotePlayer({ url, index }) {
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);

  function togglePlay() {
    if (status.playing) {
      player.pause();
    } else {
      player.play();
    }
  }

  return (
    <TouchableOpacity style={styles.voiceCard} onPress={togglePlay} activeOpacity={0.7}>
      <View style={styles.voicePlayButton}>
        <Ionicons name={status.playing ? 'pause' : 'play'} size={16} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.voiceLabel}>Catatan Suara {index + 1}</Text>
        <Text style={styles.voiceSubLabel}>
          {status.playing ? 'Sedang diputar...' : 'Ketuk untuk memutar'}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

export default function NoteDetailScreen({ note, onBack, onEdit, onDeleted }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [attachments, setAttachments] = useState([]);
  const [category, setCategory] = useState(null);
  const [isPinned, setIsPinned] = useState(note.is_pinned || false);
  const [checklist, setChecklist] = useState(
    Array.isArray(note.checklist) ? note.checklist : []
  );

  useEffect(() => {
    fetchAttachments();
    fetchCategory();
  }, []);

  async function fetchAttachments() {
    const { data } = await supabase
      .from('note_attachments')
      .select('*')
      .eq('note_id', note.id)
      .order('created_at', { ascending: true });
    setAttachments(data || []);
  }

  async function fetchCategory() {
    if (!note.category_id) return;
    const { data } = await supabase
      .from('categories')
      .select('*')
      .eq('id', note.category_id)
      .single();
    setCategory(data || null);
  }

  async function togglePin() {
    const next = !isPinned;
    setIsPinned(next);
    await supabase.from('notes').update({ is_pinned: next }).eq('id', note.id);
  }

  async function toggleChecklistItem(index) {
    const updated = [...checklist];
    updated[index] = { ...updated[index], done: !updated[index].done };
    setChecklist(updated);
    await supabase.from('notes').update({ checklist: updated }).eq('id', note.id);
  }

  function openAttachment(url) {
    Linking.openURL(url).catch(() => {
      Alert.alert('Gagal', 'Tidak bisa membuka file ini.');
    });
  }

  const tags = (note.tag || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const accentColor = note.color && note.color !== '#FFFFFF' ? note.color : '#8B6FD1';
  const { cleanedHtml, audioUrls } = extractAudio(note.content);

  function handleDelete() {
    Alert.alert('Hapus Catatan', 'Yakin ingin menghapus catatan ini?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('notes').delete().eq('id', note.id);
          onDeleted();
        },
      },
    ]);
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} activeOpacity={0.7}>
          <Ionicons name="chevron-back" size={24} color="#3A2E5C" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.historyPill}
          onPress={() => Alert.alert('Riwayat', 'Fitur ini akan segera hadir.')}
          activeOpacity={0.7}
        >
          <Ionicons name="time-outline" size={14} color="#8B6FD1" />
          <Text style={styles.historyPillText}>History</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={togglePin} activeOpacity={0.7}>
          <Ionicons name={isPinned ? 'bookmark' : 'bookmark-outline'} size={20} color="#8B6FD1" />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => onEdit(note)} activeOpacity={0.7}>
          <Ionicons name="pencil-outline" size={20} color="#8B6FD1" />
        </TouchableOpacity>
        <TouchableOpacity onPress={handleDelete} activeOpacity={0.7} style={{ marginLeft: 14 }}>
          <Ionicons name="ellipsis-horizontal" size={20} color="#8B6FD1" />
        </TouchableOpacity>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {category && (
          <View style={[styles.categoryBadge, { backgroundColor: (category.color || '#8B6FD1') + '33' }]}>
            <View style={[styles.categoryDot, { backgroundColor: category.color || '#8B6FD1' }]} />
            <Text style={[styles.categoryBadgeText, { color: category.color || '#8B6FD1' }]}>
              {category.name}
            </Text>
          </View>
        )}
        <Text style={styles.title}>{note.title || 'Tanpa judul'}</Text>
        <Text style={styles.date}>
          {new Date(note.updated_at).toLocaleDateString('id-ID', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}
          , {new Date(note.updated_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
        </Text>

        {checklist.length > 0 && (
          <View style={styles.checklistSection}>
            {checklist.map((item, index) => (
              <TouchableOpacity
                key={index}
                style={styles.checklistRow}
                onPress={() => toggleChecklistItem(index)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={item.done ? 'checkmark-circle' : 'ellipse-outline'}
                  size={18}
                  color={item.done ? '#4A9B6E' : '#B3A6D9'}
                />
                <Text style={[styles.checklistText, item.done && styles.checklistTextDone]}>
                  {item.title}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {tags.length > 0 && (
          <View style={styles.tagRow}>
            {tags.map((tag) => {
              const color = getTagColor(tag);
              return (
                <View key={tag} style={[styles.tagBadge, { backgroundColor: color + '22' }]}>
                  <Text style={[styles.tagBadgeText, { color }]}>{tag}</Text>
                </View>
              );
            })}
          </View>
        )}

        <View style={styles.contentWrapper}>
          {cleanedHtml ? (
            <RenderHtml
              contentWidth={width - 40}
              source={{ html: cleanedHtml }}
              baseStyle={styles.contentBase}
              tagsStyles={{
                h1: { fontSize: 18, fontWeight: '700', color: '#3A2E5C', marginBottom: 8 },
                p: { fontSize: 14, color: '#4A3D6B', lineHeight: 22, marginBottom: 8 },
                li: { fontSize: 14, color: '#4A3D6B', lineHeight: 22 },
                strong: { fontWeight: '700' },
              }}
            />
          ) : audioUrls.length === 0 ? (
            <Text style={styles.emptyContent}>Catatan ini masih kosong.</Text>
          ) : null}
        </View>

        {audioUrls.length > 0 && (
          <View style={styles.voiceSection}>
            <Text style={styles.voiceSectionTitle}>CATATAN SUARA ({audioUrls.length})</Text>
            {audioUrls.map((url, index) => (
              <VoiceNotePlayer key={url + index} url={url} index={index} />
            ))}
          </View>
        )}

        {attachments.length > 0 && (
          <View style={styles.attachmentsSection}>
            <Text style={styles.attachmentsTitle}>ATTACHED FILES ({attachments.length})</Text>
            <View style={styles.attachmentsGrid}>
              {attachments.map((a) => (
                <TouchableOpacity
                  key={a.id}
                  style={styles.attachmentCard}
                  onPress={() => openAttachment(a.file_url)}
                  activeOpacity={0.7}
                >
                  <View style={styles.attachmentIconWrapper}>
                    <Ionicons name={iconForFileType(a.file_type, a.file_name)} size={20} color="#8B6FD1" />
                  </View>
                  <Text style={styles.attachmentName} numberOfLines={1}>
                    {a.file_name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      <TouchableOpacity
        style={[styles.fab, { bottom: insets.bottom + 20, backgroundColor: accentColor }]}
        onPress={() => onEdit(note)}
        activeOpacity={0.8}
      >
        <Ionicons name="pencil" size={20} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F3EBFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  historyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  historyPillText: { fontSize: 12, fontWeight: '600', color: '#8B6FD1' },
  container: { paddingHorizontal: 20, paddingBottom: 40 },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    marginBottom: 8,
  },
  categoryDot: { width: 7, height: 7, borderRadius: 4 },
  categoryBadgeText: { fontSize: 11, fontWeight: '700' },
  title: { fontSize: 22, fontWeight: '700', color: '#3A2E5C', marginBottom: 6 },
  date: { fontSize: 12, color: '#A794D1', marginBottom: 14 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 },
  tagBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10 },
  tagBadgeText: { fontSize: 12, fontWeight: '600' },
  checklistSection: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  checklistRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  checklistText: { flex: 1, fontSize: 14, color: '#3A2E5C' },
  checklistTextDone: { textDecorationLine: 'line-through', color: '#B3A6D9' },
  contentWrapper: { marginTop: 4 },
  contentBase: { fontSize: 14, color: '#4A3D6B', lineHeight: 22 },
  emptyContent: { fontSize: 14, color: '#B3A6D9', fontStyle: 'italic' },
  voiceSection: { marginTop: 20 },
  voiceSectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#3A2E5C',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  voiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  voicePlayButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#8B6FD1',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  voiceLabel: { fontSize: 13, fontWeight: '600', color: '#3A2E5C' },
  voiceSubLabel: { fontSize: 11, color: '#A794D1', marginTop: 2 },
  attachmentsSection: { marginTop: 24 },
  attachmentsTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#3A2E5C',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  attachmentsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  attachmentCard: {
    width: '47%',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  attachmentIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F3EBFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  attachmentName: { fontSize: 12, fontWeight: '600', color: '#3A2E5C', textAlign: 'center' },
  fab: {
    position: 'absolute',
    right: 20,
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 5,
  },
});