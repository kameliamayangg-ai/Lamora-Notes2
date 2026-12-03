import { useState, useEffect, useMemo, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Linking, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { useSettings } from '../../lib/settings';
import { useT } from '../../lib/i18n';
import { ScreenShell, SettingRow, useG, useStyles } from './SettingsShared';

// GANTI dengan email dukungan Lamora yang sebenarnya
const SUPPORT_EMAIL = 'support@lamora.app';

const styles = (T) => ({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: T.border,
    paddingHorizontal: 14,
    marginBottom: 20,
  },
  searchInput: { flex: 1, paddingVertical: 13, marginLeft: 10, fontSize: T.fs(14), color: T.text },
  answer: {
    fontSize: T.fs(13),
    color: T.textSecondary,
    lineHeight: T.fs(20),
    paddingLeft: 60,
    paddingRight: 10,
    paddingBottom: 14,
  },
  center: { alignItems: 'center', paddingVertical: 24 },
  muted: { fontSize: T.fs(13), color: T.textSecondary, textAlign: 'center' },
  retry: { fontSize: T.fs(14), fontWeight: '700', color: T.accent, marginTop: 8 },
  contact: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.accentSoft,
    borderRadius: 20,
    padding: 16,
    marginTop: 22,
  },
  contactIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  contactTitle: { fontSize: T.fs(16), fontWeight: '800', color: T.text },
  contactSub: { fontSize: T.fs(12.5), color: T.textSecondary, marginTop: 2 },
});

export default function HelpCenterScreen({ onBack, onNavigate }) {
  const { theme: T } = useSettings();
  const g = useG();
  const t = useT();
  const s = useStyles(styles);

  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('help_topics')
      .select('id, title, subtitle, icon, answer, link_screen')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });
    if (err) setError(err.message);
    else setTopics(data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return topics;
    return topics.filter((t) =>
      `${t.title} ${t.subtitle || ''} ${t.answer || ''}`.toLowerCase().includes(q)
    );
  }, [topics, query]);

  function contactUs() {
    const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(t('help.subject'))}`;
    Linking.openURL(url).catch(() =>
      Alert.alert(t('help.mailFail'), t('help.mailFailMsg', { email: SUPPORT_EMAIL }))
    );
  }

  return (
    <ScreenShell
      title={t('help.title')}
      subtitle={t('help.subtitle')}
      icon="help-buoy"
      onBack={onBack}
      onNavigate={onNavigate}
    >
      <View style={s.search}>
        <Ionicons name="search" size={18} color={T.textMuted} />
        <TextInput
          style={s.searchInput}
          placeholder={t('help.search')}
          placeholderTextColor={T.textMuted}
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
        />
        {!!query && (
          <TouchableOpacity onPress={() => setQuery('')} hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={T.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      <Text style={g.sectionTitle}>{t('help.topics')}</Text>

      {loading ? (
        <View style={s.center}>
          <ActivityIndicator color={T.accent} />
        </View>
      ) : error ? (
        <View style={s.center}>
          <Text style={s.muted}>{t('help.loadFail')}</Text>
          <TouchableOpacity onPress={load} activeOpacity={0.7}>
            <Text style={s.retry}>{t('help.retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : filtered.length === 0 ? (
        <View style={s.center}>
          <Text style={s.muted}>
            {query ? t('help.noMatch') : t('help.none')}
          </Text>
        </View>
      ) : (
        <View style={g.card}>
          {filtered.map((t, i) => {
            const open = openId === t.id;
            const hasLink = !!t.link_screen;
            return (
              <View key={t.id}>
                <SettingRow
                  icon={t.icon || 'help-circle-outline'}
                  title={t.title}
                  desc={t.subtitle}
                  onPress={() =>
                    hasLink
                      ? onNavigate && onNavigate(t.link_screen)
                      : setOpenId(open ? null : t.id)
                  }
                  right={
                    <Ionicons
                      name={hasLink ? 'chevron-forward' : open ? 'chevron-up' : 'chevron-forward'}
                      size={18}
                      color={T.textMuted}
                    />
                  }
                  last
                />
                {!hasLink && open && <Text style={s.answer}>{t.answer}</Text>}
                {i < filtered.length - 1 && <View style={g.divider} />}
              </View>
            );
          })}
        </View>
      )}

      <TouchableOpacity style={s.contact} activeOpacity={0.8} onPress={contactUs}>
        <View style={s.contactIcon}>
          <Ionicons name="mail" size={22} color={T.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.contactTitle}>{t('help.contact')}</Text>
          <Text style={s.contactSub}>{t('help.contactSub')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={T.accent} />
      </TouchableOpacity>
    </ScreenShell>
  );
}