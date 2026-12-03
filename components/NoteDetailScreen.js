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
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';

function getTagColor(tag, T) {
  const colors = { proyek: T.primary, personal: T.success, desain: T.warning, kerja: T.info, ide: '#C14F8E' };
  const key = (tag || '').toLowerCase();
  return colors[key] || T.primary;
}

function iconForFileType(fileType, fileName) {
  const type = (fileType || '').toLowerCase();
  const name = (fileName || '').toLowerCase();
  if (type.includes('image') || /\.(png|jpg|jpeg|gif|webp)$/.test(name)) return 'image-outline';
  if (type.includes('pdf') || name.endsWith('.pdf')) return 'document-text-outline';
  if (type.includes('audio') || /\.(m4a|mp3|wav)$/.test(name)) return 'musical-notes-outline';
  return 'document-outline';
}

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
  const styles = useThemedStyles(makeStyles);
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
        <Ionicons name={status.playing ? 'pause' : 'play'} size={20} color="#fff" />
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
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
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
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} activeOpacity={0.7} style={styles.headerIconButton}>
          <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity onPress={togglePin} activeOpacity={0.7} style={styles.headerIconButton}>
            <Ionicons name={isPinned ? 'bookmark' : 'bookmark-outline'} size={20} color={isPinned ? T.primary : T.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => onEdit(note)} activeOpacity={0.7} style={styles.headerIconButton}>
            <Ionicons name="pencil" size={20} color={T.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleDelete} activeOpacity={0.7} style={styles.headerIconButton}>
            <Ionicons name="ellipsis-horizontal" size={20} color={T.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        
        {/* KATEGORI & TAG */}
        <View style={styles.metaTopRow}>
          {category && (
            <View style={[styles.categoryBadge, { backgroundColor: (category.color || T.primary) + '20' }]}>
              <View style={[styles.categoryDot, { backgroundColor: category.color || T.primary }]} />
              <Text style={[styles.categoryBadgeText, { color: category.color || T.primary }]}>
                {category.name}
              </Text>
            </View>
          )}
          {tags.length > 0 && (
            <View style={styles.tagRow}>
              {tags.map((tag) => {
                const color = getTagColor(tag, T);
                return (
                  <View key={tag} style={[styles.tagBadge, { backgroundColor: color + '15' }]}>
                    <Text style={[styles.tagBadgeText, { color }]}>#{tag}</Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* JUDUL & TANGGAL */}
        <Text style={styles.title}>{note.title || 'Tanpa judul'}</Text>
        <View style={styles.dateRow}>
          <Ionicons name="time-outline" size={14} color={T.textMuted} />
          <Text style={styles.date}>
            {new Date(note.updated_at).toLocaleDateString('id-ID', {
              weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
            })}
            , {new Date(note.updated_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>

        {/* CHECKLIST */}
        {checklist.length > 0 && (
          <View style={styles.checklistSection}>
            <Text style={styles.sectionLabel}>CHECKLIST</Text>
            {checklist.map((item, index) => (
              <TouchableOpacity
                key={index}
                style={styles.checklistRow}
                onPress={() => toggleChecklistItem(index)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={item.done ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={item.done ? T.success : T.textMuted}
                />
                <Text style={[styles.checklistText, item.done && styles.checklistTextDone]}>
                  {item.title}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* KONTEN RICH TEXT */}
        <View style={styles.contentWrapper}>
          {cleanedHtml ? (
            <RenderHtml
              contentWidth={width - 40}
              source={{ html: cleanedHtml }}
              baseStyle={styles.contentBase}
              tagsStyles={{
                h1: { fontSize: 20, fontWeight: '800', color: T.textPrimary, marginBottom: 12, marginTop: 16 },
                p: { fontSize: 15, color: T.textSecondary, lineHeight: 24, marginBottom: 12 },
                li: { fontSize: 15, color: T.textSecondary, lineHeight: 24 },
                strong: { fontWeight: '700', color: T.textPrimary },
              }}
            />
          ) : audioUrls.length === 0 ? (
            <Text style={styles.emptyContent}>Catatan ini masih kosong.</Text>
          ) : null}
        </View>

        {/* CATATAN SUARA */}
        {audioUrls.length > 0 && (
          <View style={styles.voiceSection}>
            <Text style={styles.sectionLabel}>CATATAN SUARA ({audioUrls.length})</Text>
            {audioUrls.map((url, index) => (
              <VoiceNotePlayer key={url + index} url={url} index={index} />
            ))}
          </View>
        )}

        {/* LAMPIRAN FILE */}
        {attachments.length > 0 && (
          <View style={styles.attachmentsSection}>
            <Text style={styles.sectionLabel}>LAMPIRAN ({attachments.length})</Text>
            <View style={styles.attachmentsGrid}>
              {attachments.map((a) => (
                <TouchableOpacity
                  key={a.id}
                  style={styles.attachmentCard}
                  onPress={() => openAttachment(a.file_url)}
                  activeOpacity={0.7}
                >
                  <View style={styles.attachmentIconWrapper}>
                    <Ionicons name={iconForFileType(a.file_type, a.file_name)} size={22} color={T.primary} />
                  </View>
                  <Text style={styles.attachmentName} numberOfLines={2}>
                    {a.file_name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerIconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: T.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  
  container: { paddingHorizontal: 20, paddingBottom: 60 },
  
  metaTopRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 16 },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  categoryDot: { width: 8, height: 8, borderRadius: 4 },
  categoryBadgeText: { fontSize: T.fs(12), fontWeight: '700' },
  
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.pill },
  tagBadgeText: { fontSize: T.fs(12), fontWeight: '700' },

  title: { fontSize: T.fs(28), fontWeight: '800', color: T.textPrimary, marginBottom: 12, lineHeight: T.fs(36) },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 24 },
  date: { fontSize: T.fs(13), color: T.textMuted, fontWeight: '500' },

  sectionLabel: { fontSize: T.fs(12), fontWeight: '800', color: T.textSecondary, letterSpacing: 0.5, marginBottom: 12, marginTop: 24 },
  
  checklistSection: {
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.lg,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  checklistRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  checklistText: { flex: 1, fontSize: T.fs(15), color: T.textPrimary, fontWeight: '500' },
  checklistTextDone: { textDecorationLine: 'line-through', color: T.textMuted },
  
  contentWrapper: { marginBottom: 24 },
  contentBase: { fontSize: T.fs(15), color: T.textSecondary, lineHeight: T.fs(24) },
  emptyContent: { fontSize: T.fs(15), color: T.textMuted, fontStyle: 'italic' },
  
  voiceSection: { marginBottom: 24 },
  voiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  voicePlayButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  voiceLabel: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  voiceSubLabel: { fontSize: T.fs(13), color: T.textSecondary, marginTop: 2 },
  
  attachmentsSection: { marginBottom: 40 },
  attachmentsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  attachmentCard: {
    width: '48%',
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  attachmentIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: T.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  attachmentName: { fontSize: T.fs(13), fontWeight: '600', color: T.textPrimary, textAlign: 'center' },
});