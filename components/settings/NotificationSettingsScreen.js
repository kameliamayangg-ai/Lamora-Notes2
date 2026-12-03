import { View, Text, Switch, Linking, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSettings } from '../../lib/settings';
import { useT } from '../../lib/i18n';
import { ScreenShell, SettingRow, useG } from './SettingsShared';

export default function NotificationSettingsScreen({ onBack, onNavigate }) {
  const { settings, updateSettings, theme: T } = useSettings();
  const g = useG();
  const t = useT();

  const toggle = (key) => (
    <Switch
      value={!!settings[key]}
      onValueChange={(v) => updateSettings({ [key]: v })}
      trackColor={{ false: T.border, true: T.accent }}
      thumbColor="#FFFFFF"
      ios_backgroundColor={T.border}
    />
  );

  return (
    <ScreenShell
      title={t('notif.title')}
      subtitle={t('notif.subtitle')}
      icon="notifications"
      onBack={onBack}
      onNavigate={onNavigate}
    >
      <Text style={g.sectionTitle}>{t('notif.general')}</Text>
      <View style={g.card}>
        <SettingRow
          icon="paper-plane"
          title={t('notif.activity')}
          desc={t('notif.activityDesc')}
          right={toggle('notif_activity')}
        />
        <SettingRow
          icon="checkmark-circle"
          title={t('notif.tasks')}
          desc={t('notif.tasksDesc')}
          right={toggle('notif_tasks')}
        />
        <SettingRow
          icon="star"
          iconColor={T.star}
          title={t('notif.recommend')}
          desc={t('notif.recommendDesc')}
          right={toggle('notif_recommend')}
          last
        />
      </View>

      <Text style={[g.sectionTitle, { marginTop: 22 }]}>{t('notif.other')}</Text>
      <View style={g.card}>
        <SettingRow
          icon="paper-plane"
          title={t('notif.promo')}
          desc={t('notif.promoDesc')}
          right={toggle('notif_promo')}
          last
        />
      </View>

      <TouchableOpacity style={g.infoCard} activeOpacity={0.8} onPress={() => Linking.openSettings()}>
        <Ionicons name="information-circle-outline" size={22} color={T.accent} />
        <Text style={g.infoText}>{t('notif.info')}</Text>
        <Ionicons name="chevron-forward" size={18} color={T.accent} />
      </TouchableOpacity>
    </ScreenShell>
  );
}