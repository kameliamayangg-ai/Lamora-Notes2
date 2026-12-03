import { useState } from 'react';
import { View, Text, Image, Modal, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { useSettings } from '../../lib/settings';
import { ScreenShell, useG, useStyles } from './SettingsShared';

const FLOWER = require('../../assets/home/flower.png');

const DOCS = [
  {
    slug: 'privacy',
    title: 'Kebijakan Privasi',
    desc: 'Kami berkomitmen menjaga data pribadimu dengan aman dan hanya menggunakannya untuk meningkatkan pengalaman di Lamora.',
  },
  {
    slug: 'terms',
    title: 'Syarat & Ketentuan',
    desc: 'Ketahui syarat dan ketentuan penggunaan Lamora.',
  },
];

const styles = (T) => ({
  aboutRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16 },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: T.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  logoImg: { width: 48, height: 48, resizeMode: 'contain' },
  appName: { fontSize: T.fs(20), fontWeight: '800', color: T.accent },
  tagline: { fontSize: T.fs(12.5), color: T.textSecondary, marginTop: 3, lineHeight: T.fs(18) },
  version: { fontSize: T.fs(12), fontWeight: '700', color: T.text, marginTop: 6 },
  docRow: { paddingVertical: 14 },
  docTitle: { fontSize: T.fs(15), fontWeight: '800', color: T.text },
  docDesc: { fontSize: T.fs(12.5), color: T.textSecondary, marginTop: 4, lineHeight: T.fs(18), paddingRight: 28 },
  docChevron: { position: 'absolute', right: 0, top: 0, bottom: 0, justifyContent: 'center' },
  modal: { flex: 1, backgroundColor: T.bg },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  modalTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.text, flex: 1, marginRight: 12 },
  modalBody: { fontSize: T.fs(14), color: T.text, lineHeight: T.fs(23) },
  modalDate: { fontSize: T.fs(12), color: T.textSecondary, marginBottom: 14 },
  center: { alignItems: 'center', paddingVertical: 40 },
  muted: { fontSize: T.fs(13), color: T.textSecondary, textAlign: 'center' },
});

export default function AboutScreen({ onBack, onNavigate }) {
  const { theme: T } = useSettings();
  const g = useG();
  const s = useStyles(styles);
  const insets = useSafeAreaInsets();

  const [doc, setDoc] = useState(null); // dokumen yang sedang dibuka
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState(null);
  const [visible, setVisible] = useState(false);

  const version = Constants.expoConfig?.version || '1.0.0';

  async function openDoc(slug, fallbackTitle) {
    setDoc({ title: fallbackTitle, body: '', updated_at: null });
    setDocError(null);
    setDocLoading(true);
    setVisible(true);
    const { data, error } = await supabase
      .from('legal_documents')
      .select('title, body, updated_at')
      .eq('slug', slug)
      .maybeSingle();
    if (error) setDocError(error.message);
    else if (!data) setDocError('Dokumen belum tersedia.');
    else setDoc(data);
    setDocLoading(false);
  }

  return (
    <ScreenShell
      title={'Tentang &\nKebijakan Privasi'}
      subtitle="Informasi lebih lanjut tentang Lamora."
      icon="information-circle"
      onBack={onBack}
      onNavigate={onNavigate}
    >
      <Text style={g.sectionTitle}>Tentang Lamora</Text>
      <View style={g.card}>
        <View style={s.aboutRow}>
          <View style={s.logo}>
            <Image source={FLOWER} style={s.logoImg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.appName}>Lamora</Text>
            <Text style={s.tagline}>Ingat Semua, Hubungkan Ide, Wujudkan Impian.</Text>
            <Text style={s.version}>Versi {version}</Text>
          </View>
        </View>

        {DOCS.map((d) => (
          <View key={d.slug}>
            <View style={g.divider} />
            <TouchableOpacity style={s.docRow} activeOpacity={0.7} onPress={() => openDoc(d.slug, d.title)}>
              <Text style={s.docTitle}>{d.title}</Text>
              <Text style={s.docDesc}>{d.desc}</Text>
              <View style={s.docChevron}>
                <Ionicons name="chevron-forward" size={18} color={T.accent} />
              </View>
            </TouchableOpacity>
          </View>
        ))}
      </View>

      <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setVisible(false)}>
        <View style={[s.modal, { paddingTop: 20 }]}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>{doc?.title}</Text>
            <TouchableOpacity onPress={() => setVisible(false)} hitSlop={12} activeOpacity={0.7}>
              <Ionicons name="close" size={26} color={T.text} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 30 }}>
            {docLoading ? (
              <View style={s.center}>
                <ActivityIndicator color={T.accent} />
              </View>
            ) : docError ? (
              <View style={s.center}>
                <Text style={s.muted}>{docError}</Text>
              </View>
            ) : (
              <>
                {!!doc?.updated_at && (
                  <Text style={s.modalDate}>
                    Diperbarui {new Date(doc.updated_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </Text>
                )}
                <Text style={s.modalBody}>{doc?.body}</Text>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>
    </ScreenShell>
  );
}