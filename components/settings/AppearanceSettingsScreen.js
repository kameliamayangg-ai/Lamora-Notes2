import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ACCENTS, useSettings } from '../../lib/settings';
import { useT } from '../../lib/i18n';
import { ScreenShell, useG, useStyles } from './SettingsShared';

const MODES = [
  { key: 'light', titleKey: 'appearance.light', subKey: 'appearance.lightSub', icon: 'sunny', color: '#F5B83D' },
  { key: 'dark', titleKey: 'appearance.dark', subKey: 'appearance.darkSub', icon: 'moon', color: null },
  { key: 'auto', titleKey: 'appearance.auto', subKey: 'appearance.autoSub', icon: 'sparkles', color: null },
];

const SIZES = [
  { key: 'small', labelKey: 'appearance.small' },
  { key: 'normal', labelKey: 'appearance.normal' },
  { key: 'large', labelKey: 'appearance.large' },
];

const styles = (T) => ({
  modeRow: { flexDirection: 'row', gap: 10 },
  modeCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 6,
    borderRadius: 20,
    backgroundColor: T.surface,
    borderWidth: 1.5,
    borderColor: T.border,
    minHeight: 132,
  },
  modeCardActive: { backgroundColor: T.accentSoft, borderColor: T.accent },
  modeTitle: { fontSize: T.fs(14), fontWeight: '700', color: T.text, marginTop: 10 },
  modeSub: { fontSize: T.fs(11), color: T.textSecondary, marginTop: 2, textAlign: 'center' },
  modeCheck: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: T.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  accentRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 },
  accentOuter: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: 'transparent',
  },
  accentInner: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  sizeRow: { flexDirection: 'row', gap: 10 },
  sizePill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: T.surface,
    borderWidth: 1.5,
    borderColor: T.border,
  },
  sizePillActive: { backgroundColor: T.accentSoft, borderColor: T.accent },
  sizeText: { fontSize: T.fs(14), fontWeight: '600', color: T.textSecondary },
  sizeTextActive: { color: T.text, fontWeight: '700' },
  promo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.accentSoft,
    borderRadius: 20,
    padding: 16,
    marginTop: 24,
  },
  promoIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  promoText: { flex: 1, fontSize: T.fs(14), color: T.text, lineHeight: T.fs(21) },
});

export default function AppearanceSettingsScreen({ onBack, onNavigate }) {
  const { settings, updateSettings, theme: T } = useSettings();
  const g = useG();
  const t = useT();
  const s = useStyles(styles);

  return (
    <ScreenShell
      title={t('appearance.title')}
      subtitle={t('appearance.subtitle')}
      icon="moon"
      onBack={onBack}
      onNavigate={onNavigate}
    >
      <Text style={g.sectionTitle}>{t('appearance.mode')}</Text>
      <View style={s.modeRow}>
        {MODES.map((m) => {
          const active = settings.theme_mode === m.key;
          return (
            <TouchableOpacity
              key={m.key}
              style={[s.modeCard, active && s.modeCardActive]}
              activeOpacity={0.8}
              onPress={() => updateSettings({ theme_mode: m.key })}
            >
              <Ionicons name={m.icon} size={30} color={m.color || T.accent} />
              <Text style={s.modeTitle}>{t(m.titleKey)}</Text>
              <Text style={s.modeSub}>{t(m.subKey)}</Text>
              {active && (
                <View style={s.modeCheck}>
                  <Ionicons name="checkmark" size={13} color="#fff" />
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={[g.sectionTitle, { marginTop: 24 }]}>{t('appearance.accent')}</Text>
      <View style={s.accentRow}>
        {Object.entries(ACCENTS).map(([key, color]) => {
          const active = settings.accent === key;
          return (
            <TouchableOpacity
              key={key}
              activeOpacity={0.8}
              onPress={() => updateSettings({ accent: key })}
              style={[s.accentOuter, active && { borderColor: color }]}
            >
              <View style={[s.accentInner, { backgroundColor: color }]}>
                {active && <Ionicons name="checkmark" size={18} color="#fff" />}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={[g.sectionTitle, { marginTop: 24 }]}>{t('appearance.textSize')}</Text>
      <View style={s.sizeRow}>
        {SIZES.map((z) => {
          const active = settings.text_size === z.key;
          return (
            <TouchableOpacity
              key={z.key}
              style={[s.sizePill, active && s.sizePillActive]}
              activeOpacity={0.8}
              onPress={() => updateSettings({ text_size: z.key })}
            >
              <Text style={[s.sizeText, active && s.sizeTextActive]}>{t(z.labelKey)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={s.promo}>
        <View style={s.promoIcon}>
          <Ionicons name="color-palette" size={28} color={T.accent} />
        </View>
        <Text style={s.promoText}>{t('appearance.promo')}</Text>
      </View>
    </ScreenShell>
  );
}