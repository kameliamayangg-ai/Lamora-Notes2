import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSettings } from '../../lib/settings';
import { useT } from '../../lib/i18n';
import { ScreenShell, useG, useStyles } from './SettingsShared';

const LANGUAGES = [
  { key: 'id', flag: '🇮🇩', title: 'Bahasa Indonesia', desc: null },
  { key: 'en', flag: '🇬🇧', title: 'English', desc: 'Use English language' },
];

const styles = (T) => ({
  flagCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: T.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  flag: { fontSize: 24 },
  radio: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { backgroundColor: T.accent, borderColor: T.accent },
});

export default function LanguageSettingsScreen({ onBack, onNavigate }) {
  const { settings, updateSettings, theme: T } = useSettings();
  const t = useT();
  const g = useG();
  const s = useStyles(styles);

  return (
    <ScreenShell
      title={t('lang.title')}
      subtitle={t('lang.subtitle')}
      icon="globe-outline"
      onBack={onBack}
      onNavigate={onNavigate}
    >
      <View style={g.card}>
        {LANGUAGES.map((l, i) => {
          const active = settings.language === l.key;
          return (
            <View key={l.key}>
              <TouchableOpacity
                style={g.row}
                activeOpacity={0.7}
                onPress={() => updateSettings({ language: l.key })}
              >
                <View style={s.flagCircle}>
                  <Text style={s.flag}>{l.flag}</Text>
                </View>
                <View style={g.rowBody}>
                  <Text style={g.rowTitle}>{l.title}</Text>
                  {!!l.desc && <Text style={g.rowDesc}>{l.desc}</Text>}
                </View>
                <View style={[s.radio, active && s.radioActive]}>
                  {active && <Ionicons name="checkmark" size={15} color="#fff" />}
                </View>
              </TouchableOpacity>
              {i < LANGUAGES.length - 1 && <View style={g.divider} />}
            </View>
          );
        })}
      </View>

      <View style={g.infoCard}>
        <Ionicons name="information-circle-outline" size={22} color={T.accent} />
        <Text style={g.infoText}>{t('lang.info')}</Text>
      </View>
    </ScreenShell>
  );
}