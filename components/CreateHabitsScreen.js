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
        <TouchableOpacity onPress={() => onNavigate && onNavigate('Habits')} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={22} color="#3A2E5C" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Kebiasaan Baru</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.label}>Nama Kebiasaan</Text>
        <TextInput
          style={styles.input}
          placeholder="Misal: Membaca 20 menit"
          placeholderTextColor="#B3A6D9"
          value={title}
          onChangeText={setTitle}
          autoFocus
        />

        <Text style={[styles.label, { marginTop: 20 }]}>Pilih Ikon</Text>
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
                <Ionicons name={icon} size={20} color={isSelected ? '#fff' : '#8B6FD1'} />
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Pratinjau kartu sederhana */}
        <Text style={[styles.label, { marginTop: 20 }]}>Pratinjau</Text>
        <View style={styles.previewCard}>
          <View style={styles.previewIconWrapper}>
            <Ionicons name={selectedIcon} size={18} color="#8B6FD1" />
          </View>
          <Text style={styles.previewTitle}>
            {title.trim() || 'Nama kebiasaan kamu'}
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <TouchableOpacity
          style={[styles.saveButton, saving && styles.saveButtonDisabled]}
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
  screen: { flex: 1, backgroundColor: '#F3EBFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#3A2E5C' },

  container: { paddingHorizontal: 20, paddingBottom: 20 },
  label: { fontSize: 13, fontWeight: '700', color: '#3A2E5C', marginBottom: 8 },
  input: {
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 14,
    color: '#3A2E5C',
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },

  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  iconOption: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#EDE4FA',
  },
  iconOptionSelected: { backgroundColor: '#8B6FD1', borderColor: '#8B6FD1' },

  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    gap: 10,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  previewIconWrapper: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EDE4FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewTitle: { fontSize: 14, fontWeight: '700', color: '#3A2E5C' },

  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: '#F3EBFF',
  },
  saveButton: {
    backgroundColor: '#8B6FD1',
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});