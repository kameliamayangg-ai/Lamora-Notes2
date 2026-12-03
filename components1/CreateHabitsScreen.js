import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { createHabit } from '../lib/habits';
import { COLORS, RADIUS, FONT, SHADOW } from '../lib/theme';

const ICON_OPTIONS = [
  'book-outline',
  'barbell-outline',
  'water-outline',
  'moon-outline',
  'walk-outline',
  'pencil-outline',
  'leaf-outline',
  'heart-outline',
  'musical-notes-outline',
  'sparkles-outline',
  'nutrition-outline',
  'bicycle-outline',
];

export default function CreateHabitScreen({ onNavigate }) {
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [selectedIcon, setSelectedIcon] = useState(ICON_OPTIONS[0]);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    const trimmed = title.trim();
    if (!trimmed) {
      Alert.alert('Nama kebiasaan kosong', 'Isi dulu nama kebiasaan yang mau dilacak.');
      return;
    }

    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Sesi tidak ditemukan, coba login ulang.');

      await createHabit(user.id, trimmed, selectedIcon);
      onNavigate && onNavigate('Habits');
    } catch (error) {
      Alert.alert('Gagal menyimpan', error.message || 'Terjadi kesalahan, coba lagi.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate && onNavigate('Habits')} activeOpacity={0.7} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Kebiasaan Baru</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.label}>Nama Kebiasaan</Text>
        <TextInput
          style={styles.input}
          placeholder="Misal: Membaca 20 menit"
          placeholderTextColor={COLORS.textMuted}
          value={title}
          onChangeText={setTitle}
          autoFocus
        />

        <Text style={[styles.label, { marginTop: 24 }]}>Pilih Ikon</Text>
        <View style={styles.iconGrid}>
          {ICON_OPTIONS.map((icon) => {
            const isSelected = icon === selectedIcon;
            return (
              <TouchableOpacity
                key={icon}
                style={[styles.iconOption, isSelected && styles.iconOptionSelected]}
                activeOpacity={0.7}
                onPress={() => setSelectedIcon(icon)}
              >
                <Ionicons name={icon} size={22} color={isSelected ? '#fff' : COLORS.primary} />
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Pratinjau kartu */}
        <Text style={[styles.label, { marginTop: 24 }]}>Pratinjau</Text>
        <View style={styles.previewCard}>
          <View style={styles.previewIconWrapper}>
            <Ionicons name={selectedIcon} size={20} color={COLORS.primary} />
          </View>
          <Text style={styles.previewTitle}>
            {title.trim() || 'Nama kebiasaan kamu'}
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <TouchableOpacity
          style={[styles.saveButton, saving && { opacity: 0.7 }]}
          activeOpacity={0.8}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={styles.saveButtonText}>Simpan Kebiasaan</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bgSubtle },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },

  container: { paddingHorizontal: 20, paddingBottom: 20 },
  label: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 12 },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 16,
    color: COLORS.textPrimary,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    ...SHADOW.card,
  },

  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  iconOption: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.borderSoft,
  },
  iconOptionSelected: { backgroundColor: COLORS.primary, borderColor: COLORS.primary, ...SHADOW.card },

  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    ...SHADOW.card,
  },
  previewIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },

  footer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    backgroundColor: COLORS.bg,
  },
  saveButton: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.card,
  },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});