import { View, Text, Switch, Linking, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSettings } from '../../lib/settings';
import { ScreenShell, SettingRow, useG } from './SettingsShared';

export default function NotificationSettingsScreen({ onBack, onNavigate }) {
  const { settings, updateSettings, theme: T } = useSettings();
  const g = useG();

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
      title="Notifikasi"
      subtitle="Atur notifikasi yang ingin kamu terima."
      icon="notifications"
      onBack={onBack}
      onNavigate={onNavigate}
    >
      <Text style={g.sectionTitle}>Notifikasi Umum</Text>
      <View style={g.card}>
        <SettingRow
          icon="paper-plane"
          title="Notifikasi Aktivitas"
          desc="Dapatkan pemberitahuan tentang aktivitas seperti komentar, mention, dan balasan."
          right={toggle('notif_activity')}
        />
        <SettingRow
          icon="checkmark-circle"
          title="Notifikasi Tugas & Pengingat"
          desc="Pengingat untuk tugas, habit, dan jadwal."
          right={toggle('notif_tasks')}
        />
        <SettingRow
          icon="star"
          iconColor={T.star}
          title="Notifikasi Rekomendasi"
          desc="Rekomendasi konten, lagu, atau fitur baru."
          right={toggle('notif_recommend')}
          last
        />
      </View>

      <Text style={[g.sectionTitle, { marginTop: 22 }]}>Notifikasi Lainnya</Text>
      <View style={g.card}>
        <SettingRow
          icon="paper-plane"
          title="Notifikasi Promosi"
          desc="Info promo dan event spesial dari Lamora."
          right={toggle('notif_promo')}
          last
        />
      </View>

      <TouchableOpacity style={g.infoCard} activeOpacity={0.8} onPress={() => Linking.openSettings()}>
        <Ionicons name="information-circle-outline" size={22} color={T.accent} />
        <Text style={g.infoText}>Kamu bisa menonaktifkan semua notifikasi di pengaturan perangkat.</Text>
        <Ionicons name="chevron-forward" size={18} color={T.accent} />
      </TouchableOpacity>
    </ScreenShell>
  );
}