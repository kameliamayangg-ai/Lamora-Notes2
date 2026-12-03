import { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { useTheme, useThemedStyles } from '../../lib/settings';
import { useLocale } from '../../lib/i18n';

/**
 * Menampilkan satu dokumen dari tabel legal_documents (kolom: slug, title, body, updated_at).
 *   <LegalDocModal slug="terms" visible={...} onClose={...} />
 * slug yang ada: 'terms' (Syarat & Ketentuan) dan 'privacy' (Kebijakan Privasi).
 */
export default function LegalDocModal({ slug, visible, onClose }) {
  const T = useTheme();
  const locale = useLocale();
  const en = locale === 'en-US';
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(false);
  const [doc, setDoc] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!visible || !slug) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setFailed(false);
      setDoc(null);
      const { data, error } = await supabase
        .from('legal_documents')
        .select('title, body, updated_at')
        .eq('slug', slug)
        .maybeSingle();
      if (cancelled) return;
      if (error || !data) setFailed(true);
      else setDoc(data);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, slug]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: Math.max(insets.top, 16) }]}>
        <View style={styles.topBar}>
          <Text style={styles.topTitle} numberOfLines={1}>
            {doc?.title || (en ? 'Document' : 'Dokumen')}
          </Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
            <Ionicons name="close" size={26} color={T.textPrimary} />
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={T.primary} />
          </View>
        ) : failed ? (
          <View style={styles.center}>
            <Text style={styles.muted}>
              {en ? 'Could not load this document.' : 'Dokumen tidak dapat dimuat.'}
            </Text>
          </View>
        ) : (
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
            {doc?.updated_at ? (
              <Text style={styles.muted}>
                {en ? 'Last updated: ' : 'Terakhir diperbarui: '}
                {new Date(doc.updated_at).toLocaleDateString(locale, {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </Text>
            ) : null}
            <Text style={styles.body}>{doc?.body}</Text>
          </ScrollView>
        )}

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <TouchableOpacity style={styles.okBtn} onPress={onClose} activeOpacity={0.85}>
            <Text style={styles.okText}>{en ? 'Close' : 'Tutup'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
  },
  topTitle: { flex: 1, fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },
  closeBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  muted: { fontSize: T.fs(12), color: T.textMuted, marginBottom: 12 },
  body: { fontSize: T.fs(14), color: T.textPrimary, lineHeight: T.fs(22) },
  footer: { paddingHorizontal: 20, paddingTop: 10, borderTopWidth: 1, borderTopColor: T.border },
  okBtn: {
    backgroundColor: T.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  okText: { color: '#fff', fontSize: T.fs(15), fontWeight: '700' },
});