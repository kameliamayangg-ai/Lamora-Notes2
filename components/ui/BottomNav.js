import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, useThemedStyles } from '../../lib/settings';
import { useT } from '../../lib/i18n';

const ITEMS = [
  { name: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { name: 'Notes', icon: 'document-text-outline', activeIcon: 'document-text' },
  { name: 'Tasks', icon: 'checkbox-outline', activeIcon: 'checkbox' },
  { name: 'Calendar', icon: 'calendar-outline', activeIcon: 'calendar' },
  { name: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
];

export default function BottomNav({ activeTab, onNavigate }) {
  const T = useTheme();
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={styles.pill}>
        {ITEMS.map((item) => {
          const isActive = activeTab === item.name;
          return (
            <TouchableOpacity
              key={item.name}
              style={[styles.item, isActive && styles.itemActive]}
              onPress={() => onNavigate(item.name)}
              activeOpacity={0.7}
            >
              <Ionicons
                name={isActive ? item.activeIcon : item.icon}
                size={24}
                color={isActive ? T.primary : T.textSecondary}
              />
              <Text style={[styles.label, isActive && styles.labelActive]}>{t('nav.' + item.name.toLowerCase())}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const makeStyles = (T) => ({
  // wrapper transparan: pil melayang di atas latar layar
  wrap: { paddingHorizontal: 14, paddingTop: 6, backgroundColor: 'transparent' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.surface,
    borderRadius: 34,
    padding: 6,
    shadowColor: T.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 8,
  },
  item: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 28 },
  itemActive: { backgroundColor: T.primarySoft },
  label: { fontSize: T.fs(11), color: T.textSecondary, marginTop: 4, fontWeight: '500' },
  labelActive: { color: T.primaryDark, fontWeight: '700' },
});