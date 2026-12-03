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
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT, useLocale } from '../lib/i18n';
import { usePremium, isOverLimit, showLimitAlert } from '../lib/premium';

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
  const T = useTheme();
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [selectedIcon, setSelectedIcon] = useState(ICON_OPTIONS[0]);
  const [saving, setSaving] = useState(false);
  const locale = useLocale();
  const { isPremium } = usePremium();

  async function handleSave() {
    const trimmed = title.trim();
    if (!trimmed) {
      Alert.alert(t('createHabit.emptyTitle'), t('createHabit.emptyMsg'));
      return;
    }

    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error(t('createHabit.noSession'));

      if (!isPremium) {
        const { count } = await supabase
          .from('habits')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id);
        if (isOverLimit(isPremium, 'habits', count || 0)) {
          showLimitAlert({
            key: 'habits',
            locale,
            onUpgrade: () => onNavigate && onNavigate('SettingsSubscription'),
          });
          return;
        }
      }

      await createHabit(user.id, trimmed, selectedIcon);
      onNavigate && onNavigate('Habits');
    } catch (error) {
      Alert.alert(t('createHabit.saveFailed'), error.message || t('createHabit.generic'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate && onNavigate('Habits')} activeOpacity={0.7} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('createHabit.title')}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.label}>{t('createHabit.name')}</Text>
        <TextInput
          style={styles.input}
          placeholder={t('createHabit.placeholder')}
          placeholderTextColor={T.textMuted}
          value={title}
          onChangeText={setTitle}
          autoFocus
        />

        <Text style={[styles.label, { marginTop: 24 }]}>{t('createHabit.icon')}</Text>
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
                <Ionicons name={icon} size={22} color={isSelected ? '#fff' : T.primary} />
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Pratinjau kartu */}
        <Text style={[styles.label, { marginTop: 24 }]}>{t('createHabit.preview')}</Text>
        <View style={styles.previewCard}>
          <View style={styles.previewIconWrapper}>
            <Ionicons name={selectedIcon} size={20} color={T.primary} />
          </View>
          <Text style={styles.previewTitle}>
            {title.trim() || t('createHabit.previewName')}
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
            <Text style={styles.saveButtonText}>{t('createHabit.save')}</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: T.bgSubtle },
  headerTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },

  container: { paddingHorizontal: 20, paddingBottom: 20 },
  label: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary, marginBottom: 12 },
  input: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.md,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: T.fs(16),
    color: T.textPrimary,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },

  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  iconOption: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: T.borderSoft,
  },
  iconOptionSelected: { backgroundColor: T.primary, borderColor: T.primary, ...SHADOW.card },

  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  previewIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: T.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewTitle: { fontSize: T.fs(16), fontWeight: '700', color: T.textPrimary },

  footer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    backgroundColor: T.bg,
  },
  saveButton: {
    backgroundColor: T.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.card,
  },
  saveButtonText: { color: '#fff', fontSize: T.fs(16), fontWeight: '700' },
});