import { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { useSettings } from '../../lib/settings';
import { useT, useLocale } from '../../lib/i18n';
import { usePremium } from '../../lib/premium';
import { ScreenShell, useStyles } from './SettingsShared';

// Ikon per paket. Kunci harus sama dengan kolom `id` di tabel subscription_plans.
const PLAN_VISUALS = {
  monthly: { icon: 'calendar-outline' },
  yearly: { icon: 'star' },
  lifetime: { icon: 'infinite-outline' },
};

const PREMIUM_FEATURES = [
  { key: 'graph', icon: 'git-network-outline', bg: '#FCE4E8', color: '#D94F6B', labelKey: 'sub.featGraph' },
  { key: 'mindmap', icon: 'map-outline', bg: '#E3EEFC', color: '#3C7FE0', labelKey: 'sub.featMindmap' },
  { key: 'transcript', icon: 'document-text-outline', bg: '#E2F6EA', color: '#2FA86A', labelKey: 'sub.featTranscript' },
];

function formatRupiah(n) {
  return `Rp ${Number(n || 0).toLocaleString('id-ID')}`;
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export default function SubscriptionScreen({ onBack, onNavigate }) {
  const { theme: T } = useSettings();
  const t = useT();
  const locale = useLocale();
  const s = useStyles(makeStyles);
  const { refresh: refreshPremium, trialAvailable, startTrial } = usePremium();

  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [subscribing, setSubscribing] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [startingTrial, setStartingTrial] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: planData, error: planErr }, { data: { user } }] = await Promise.all([
      supabase
        .from('subscription_plans')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      supabase.auth.getUser(),
    ]);

    if (planErr) console.warn('Gagal memuat paket langganan:', planErr.message);
    const list = planErr ? [] : planData || [];
    setPlans(list);

    if (user) {
      const { data: sub } = await supabase
        .from('user_subscriptions')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();
      setSubscription(sub || null);

      if (sub?.plan_id) {
        setSelectedPlanId(sub.plan_id);
      } else {
        const recommended = list.find((p) => p.discount_label) || list[1] || list[0];
        setSelectedPlanId(recommended?.id || null);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const isPremium =
    !!subscription &&
    subscription.status === 'active' &&
    (!subscription.expires_at || new Date(subscription.expires_at) > new Date());

  const isTrialSub = isPremium && subscription?.plan_id === 'trial';
  const activePlan = isPremium ? plans.find((p) => p.id === subscription.plan_id) : null;

  const en = locale === 'en-US';
  const tr = {
    title: en ? 'Try Premium free for 7 days' : 'Coba Premium gratis 7 hari',
    desc: en ? 'No payment needed. Unlock every Premium feature.' : 'Tanpa pembayaran. Buka semua fitur Premium.',
    cta: en ? 'Start free trial' : 'Mulai uji coba',
    active: en ? 'Premium trial' : 'Uji coba Premium',
    startedTitle: en ? '7-day trial started' : 'Uji coba 7 hari dimulai',
    startedMsg: en ? 'Enjoy all Premium features.' : 'Selamat menikmati semua fitur Premium.',
  };

  async function handleStartTrial() {
    setStartingTrial(true);
    const { error } = await startTrial();
    setStartingTrial(false);
    if (error) {
      Alert.alert(t('sub.failTitle'), error.message);
      return;
    }
    Alert.alert(tr.startedTitle, tr.startedMsg);
    load();
  }

  async function handleSubscribe() {
    const plan = plans.find((p) => p.id === selectedPlanId);
    if (!plan) return;

    if (isPremium && subscription.plan_id === plan.id) {
      Alert.alert(t('sub.alreadyTitle'), t('sub.alreadyMsg'));
      return;
    }

    setSubscribing(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert(t('cal.errNoSession'), t('cal.errNoSessionMsg'));
        return;
      }

      // CATATAN: belum ada payment gateway (Midtrans/Xendit/dsb). Transaksi langsung
      // ditandai 'success' agar alur UI bisa diuji. Nanti ganti dengan: transaksi
      // 'pending' -> halaman pembayaran -> webhook yang mengubah status.
      const { error: txError } = await supabase.from('subscription_transactions').insert({
        user_id: user.id,
        plan_id: plan.id,
        amount: plan.price,
        status: 'success',
        payment_method: 'demo',
      });
      if (txError) throw txError;

      const startedAt = new Date();
      const expiresAt = plan.duration_days ? addDays(startedAt, plan.duration_days) : null;

      const { error: subError } = await supabase.from('user_subscriptions').upsert(
        {
          user_id: user.id,
          plan_id: plan.id,
          status: 'active',
          started_at: startedAt.toISOString(),
          expires_at: expiresAt ? expiresAt.toISOString() : null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      if (subError) throw subError;

      Alert.alert(t('sub.successTitle'), t('sub.successMsg', { plan: plan.name }));
      await load();
      refreshPremium();
    } catch (e) {
      Alert.alert(t('sub.failTitle'), e.message || String(e));
    } finally {
      setSubscribing(false);
    }
  }

  function handleCancel() {
    Alert.alert(t('sub.cancelTitle'), t('sub.cancelMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('sub.cancelBtn'),
        style: 'destructive',
        onPress: async () => {
          setCanceling(true);
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            await supabase
              .from('user_subscriptions')
              .update({ status: 'canceled', updated_at: new Date().toISOString() })
              .eq('user_id', user.id);
          }
          setCanceling(false);
          load();
          refreshPremium();
        },
      },
    ]);
  }

  const noPlansText =
    locale === 'en-US' ? 'No plans available yet.' : 'Belum ada paket langganan.';

  return (
    <ScreenShell
      title={t('sub.title')}
      subtitle={t('sm.subscriptionSub')}
      onBack={onBack}
      onNavigate={onNavigate}
    >
      {loading ? (
        <View style={s.center}>
          <ActivityIndicator color={T.accent} />
        </View>
      ) : (
        <>
          {/* KARTU STATUS / PROMO */}
          {isPremium && (
            <View style={[s.promoCard, { backgroundColor: T.successSoft }]}>
              <View style={s.promoIconWrap}>
                <Ionicons name="checkmark-circle" size={30} color={T.success} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.promoEyebrow}>{t('sub.activeEyebrow')}</Text>
                <Text style={s.promoTitle}>{isTrialSub ? tr.active : activePlan?.name || t('sub.title')}</Text>
                <Text style={s.promoDesc}>
                  {subscription.expires_at
                    ? t('sub.activeUntil', {
                        date: new Date(subscription.expires_at).toLocaleDateString(locale, {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        }),
                      })
                    : t('sub.activeForever')}
                </Text>
              </View>
            </View>
          )}

          {/* UJI COBA 7 HARI (hanya kalau belum pernah dipakai) */}
          {!isPremium && trialAvailable && (
            <View style={s.trialCard}>
              <View style={{ flex: 1 }}>
                <Text style={s.trialTitle}>{tr.title}</Text>
                <Text style={s.trialDesc}>{tr.desc}</Text>
              </View>
              <TouchableOpacity
                style={[s.trialButton, startingTrial && { opacity: 0.6 }]}
                onPress={handleStartTrial}
                disabled={startingTrial}
                activeOpacity={0.85}
              >
                {startingTrial ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={s.trialButtonText}>{tr.cta}</Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* FITUR PREMIUM */}
          <Text style={s.sectionLabel}>{t('sub.features')}</Text>
          <View style={s.featureRow}>
            {PREMIUM_FEATURES.map((f) => (
              <View key={f.key} style={[s.featureCard, { backgroundColor: T.tint(f.bg) }]}>
                <Ionicons name={f.icon} size={26} color={f.color} />
                <Text style={[s.featureLabel, { color: f.color }]}>{t(f.labelKey)}</Text>
              </View>
            ))}
          </View>

          {/* DAFTAR PAKET */}
          <Text style={s.sectionLabel}>{t('sub.choosePlan')}</Text>
          {plans.length === 0 ? (
            <Text style={s.emptyText}>{noPlansText}</Text>
          ) : (
            <View style={{ gap: 14, marginBottom: 24, marginTop: 4 }}>
              {plans.map((plan) => {
                const visual = PLAN_VISUALS[plan.id] || { icon: 'pricetag-outline' };
                const selected = selectedPlanId === plan.id;
                const current = isPremium && subscription.plan_id === plan.id;
                return (
                  <TouchableOpacity
                    key={plan.id}
                    style={[s.planRow, selected && s.planRowSelected]}
                    activeOpacity={0.8}
                    onPress={() => setSelectedPlanId(plan.id)}
                  >
                    {!!plan.discount_label && (
                      <View style={s.discountBadge}>
                        <Text style={s.discountBadgeText}>✨ {plan.discount_label}</Text>
                      </View>
                    )}
                    <View style={s.planRowBody}>
                      <View style={[s.planIconWrap, selected && { backgroundColor: T.surface }]}>
                        <Ionicons name={visual.icon} size={20} color={selected ? T.accent : T.textSecondary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={s.planName}>{plan.name}</Text>
                          {current && (
                            <View style={s.currentPill}>
                              <Text style={s.currentPillText}>{t('sub.current')}</Text>
                            </View>
                          )}
                        </View>
                        <Text style={s.planDesc}>{plan.description}</Text>
                      </View>
                      <Text style={s.planPrice}>{formatRupiah(plan.price)}</Text>
                      <View style={[s.radio, selected && s.radioActive]}>
                        {selected && <View style={s.radioDot} />}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <TouchableOpacity
            style={[s.ctaButton, (!selectedPlanId || subscribing) && { opacity: 0.6 }]}
            onPress={handleSubscribe}
            disabled={!selectedPlanId || subscribing}
            activeOpacity={0.85}
          >
            {subscribing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Text style={s.ctaButtonText}>{t('sub.subscribeNow')}</Text>
                <Ionicons name="chevron-forward" size={18} color="#fff" />
              </>
            )}
          </TouchableOpacity>

          {isPremium && !isTrialSub && (
            <TouchableOpacity onPress={handleCancel} disabled={canceling} activeOpacity={0.7} style={{ marginTop: 14 }}>
              <Text style={s.cancelLink}>{canceling ? t('common.processing') : t('sub.cancel')}</Text>
            </TouchableOpacity>
          )}

          <View style={s.dividerRow}>
            <View style={s.dividerLine} />
            <Text style={s.dividerText}>{t('common.or')}</Text>
            <View style={s.dividerLine} />
          </View>

          <TouchableOpacity
            style={s.learnMoreButton}
            activeOpacity={0.7}
            onPress={() => onNavigate && onNavigate('SettingsHelp')}
          >
            <Text style={s.learnMoreText}>{t('sub.learnMore')}</Text>
          </TouchableOpacity>

          <View style={s.secureRow}>
            <View style={s.secureIconWrap}>
              <Ionicons name="information-circle" size={16} color={T.accent} />
            </View>
            <Text style={s.secureText}>{t('sub.secure')}</Text>
          </View>
        </>
      )}
    </ScreenShell>
  );
}

// Level modul supaya identitasnya stabil (dipakai useStyles -> useMemo)
const makeStyles = (T) => ({
  center: { alignItems: 'center', paddingVertical: 60 },

  promoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: T.accentSoft,
    borderRadius: 22,
    padding: 20,
    marginBottom: 24,
  },
  promoIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoEyebrow: { fontSize: T.fs(13), fontWeight: '700', color: T.textSecondary },
  promoTitle: { fontSize: T.fs(19), fontWeight: '800', color: T.accent, marginTop: 2 },
  promoDesc: { fontSize: T.fs(12.5), color: T.textSecondary, marginTop: 6, lineHeight: T.fs(18) },

  trialCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: T.surface,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: T.accent,
    padding: 16,
    marginBottom: 24,
  },
  trialTitle: { fontSize: T.fs(15), fontWeight: '800', color: T.text },
  trialDesc: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 3, lineHeight: T.fs(17) },
  trialButton: {
    backgroundColor: T.accent,
    borderRadius: 999,
    paddingVertical: 11,
    paddingHorizontal: 16,
    minWidth: 96,
    alignItems: 'center',
  },
  trialButtonText: { fontSize: T.fs(13), fontWeight: '700', color: '#fff' },

  sectionLabel: { fontSize: T.fs(18), fontWeight: '800', color: T.text, marginBottom: 12 },
  emptyText: { fontSize: T.fs(13), color: T.textSecondary, marginBottom: 24 },

  featureRow: { flexDirection: 'row', gap: 10, marginBottom: 24 },
  featureCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    paddingVertical: 20,
    gap: 8,
  },
  featureLabel: { fontSize: T.fs(12), fontWeight: '700', textAlign: 'center' },

  planRow: {
    backgroundColor: T.surface,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: T.border,
    padding: 16,
    shadowColor: T.accent,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: T.dark ? 0 : 0.08,
    shadowRadius: 14,
    elevation: 2,
  },
  planRowSelected: { borderColor: T.accent, backgroundColor: T.accentSoft },
  discountBadge: {
    position: 'absolute',
    top: -11,
    left: 16,
    backgroundColor: T.accent,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  discountBadgeText: { fontSize: T.fs(10.5), fontWeight: '700', color: '#fff' },
  planRowBody: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  planIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: T.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planName: { fontSize: T.fs(15), fontWeight: '800', color: T.text },
  planDesc: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 2 },
  planPrice: { fontSize: T.fs(14), fontWeight: '800', color: T.text, marginRight: 6 },
  currentPill: { backgroundColor: T.success, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  currentPillText: { fontSize: T.fs(10), fontWeight: '700', color: '#fff' },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: T.accent },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: T.accent },

  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: T.accent,
    borderRadius: 999,
    paddingVertical: 17,
    shadowColor: T.accent,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: T.dark ? 0 : 0.28,
    shadowRadius: 14,
    elevation: 5,
  },
  ctaButtonText: { fontSize: T.fs(15), fontWeight: '700', color: '#fff' },
  cancelLink: { textAlign: 'center', fontSize: T.fs(13), fontWeight: '700', color: T.danger },

  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: T.border },
  dividerText: { fontSize: T.fs(12), color: T.textMuted },

  learnMoreButton: {
    borderWidth: 1.5,
    borderColor: T.border,
    borderRadius: 999,
    paddingVertical: 15,
    alignItems: 'center',
  },
  learnMoreText: { fontSize: T.fs(14), fontWeight: '700', color: T.accent },

  secureRow: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center', marginTop: 20 },
  secureIconWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: T.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secureText: { fontSize: T.fs(12), color: T.textSecondary },
});