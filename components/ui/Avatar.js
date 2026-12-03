import { View, Text, Image, StyleSheet } from 'react-native';
import { useThemedStyles } from '../../lib/settings';

export default function Avatar({ uri, name = '?', size = 40 }) {
  const styles = useThemedStyles(makeStyles);
  const initial = name.charAt(0).toUpperCase();
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
  ) : (
    <View style={[styles.fallback, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.text, { fontSize: size * 0.4 }]}>{initial}</Text>
    </View>
  );
}

const makeStyles = (T) => ({
  fallback: {
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { color: '#fff', fontWeight: '700' },
});