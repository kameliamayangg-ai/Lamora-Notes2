import { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Alert, AppState, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { useSettings } from '../../lib/settings';
import { useT, useLocale } from '../../lib/i18n';
import { usePremium } from '../../lib/premium';
import { createMidtransOrder, fetchOrderStatus } from '../../lib/Payments';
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
  const [startingTrial, setStartingTrial] = useState(false);
  // Pembayaran yang sedang menunggu: { orderId, planName, url }
  const [pendingOrder, setPendingOrder] = useState(null);
  const [checking, setChecking] = useState(false);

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

      setSelectedPlanId((prev) => {
        if (prev) return prev;
        if (sub?.plan_id && list.some((p) => p.id === sub.plan_id)) return sub.plan_id;
        const recommended = list.find((p) => p.discount_label) || list[1] || list[0];
        return recommended?.id || null;
      });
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
  const isLifetime = isPremium && !subscription?.expires_at && !isTrialSub;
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
  const pay = {
    waitTitle: en ? 'Waiting for payment' : 'Menunggu pembayaran',
    waitDesc: en
      ? 'Finish the payment in your browser, then come back. Premium turns on automatically.'
      : 'Selesaikan pembayaran di browser, lalu kembali ke sini. Premium aktif otomatis.',
    check: en ? 'Check payment status' : 'Cek status pembayaran',
    checking: en ? 'Checking...' : 'Memeriksa...',
    resume: en ? 'Open payment page' : 'Buka halaman pembayaran',
    dismiss: en ? 'Close' : 'Tutup',
    notYet: en ? 'Payment not received yet' : 'Pembayaran belum diterima',
    notYetMsg: en
      ? 'If you already paid, wait a moment and check again.'
      : 'Kalau sudah membayar, tunggu sebentar lalu cek lagi.',
    failedTitle: en ? 'Payment failed or expired' : 'Pembayaran gagal atau kedaluwarsa',
    failedMsg: en ? 'You can choose a plan and try again.' : 'Silakan pilih paket dan coba lagi.',
    extendHint: en
      ? 'Buying again extends your Premium period.'
      : 'Membeli lagi akan memperpanjang masa Premium kamu.',
    noAutoRenew: en ? 'Payments are one-time, no automatic renewal.' : 'Pembayaran sekali bayar, tanpa perpanjangan otomatis.',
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

    if (isLifetime) {
      Alert.alert(t('sub.alreadyTitle'), t('sub.alreadyMsg'));
      return;
    }

    setSubscribing(true);
    try {
      // Order dibuat di server (harga diambil dari database), lalu halaman Snap dibuka.
      const order = await createMidtransOrder(plan.id);
      setPendingOrder({ orderId: order.order_id, planName: plan.name, url: order.redirect_url });
      await Linking.openURL(order.redirect_url);
    } catch (e) {
      Alert.alert(t('sub.failTitle'), e.message || String(e));
    } finally {
      setSubscribing(false);
    }
  }

  // Cek status order (beberapa kali, karena webhook bisa terlambat beberapa detik)
  const checkPending = useCallback(
    async (attempts = 1) => {
      if (!pendingOrder) return;
      setChecking(true);
      for (let i = 0; i < attempts; i++) {
        const status = await fetchOrderStatus(pendingOrder.orderId);
        if (status === 'paid') {
          const planName = pendingOrder.planName;
          setPendingOrder(null);
          setChecking(false);
          await load();
          refreshPremium();
          Alert.alert(t('sub.successTitle'), t('sub.successMsg', { plan: planName }));
          return;
        }
        if (status === 'failed' || status === 'expired' || status === 'canceled') {
          setPendingOrder(null);
          setChecking(false);
          Alert.alert(pay.failedTitle, pay.failedMsg);
          return;
        }
        if (i < attempts - 1) await new Promise((r) => setTimeout(r, 2500));
      }
      setChecking(false);
      if (attempts === 1) Alert.alert(pay.notYet, pay.notYetMsg);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pendingOrder, load, refreshPremium, t, locale]
  );

  // Saat pengguna kembali dari browser, cek otomatis
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && pendingOrder) checkPending(4);
    });
    return () => sub.remove();
  }, [pendingOrder, checkPending]);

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

          {/* PEMBAYARAN MENUNGGU */}
          {!!pendingOrder && (
            <View style={s.pendingCard}>
              <Text style={s.pendingTitle}>
                {pay.waitTitle} · {pendingOrder.planName}
              </Text>
              <Text style={s.pendingDesc}>{pay.waitDesc}</Text>
              <View style={s.pendingRow}>
                <TouchableOpacity
                  style={[s.pendingBtn, checking && { opacity: 0.6 }]}
                  onPress={() => checkPending(1)}
                  disabled={checking}
                  activeOpacity={0.85}
                >
                  {checking ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={s.pendingBtnText}>{pay.check}</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.pendingBtnOutline}
                  onPress={() => Linking.openURL(pendingOrder.url).catch(() => {})}
                  activeOpacity={0.85}
                >
                  <Text style={s.pendingBtnOutlineText}>{pay.resume}</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity onPress={() => setPendingOrder(null)} activeOpacity={0.7}>
                <Text style={s.pendingDismiss}>{pay.dismiss}</Text>
              </TouchableOpacity>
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

          <Text style={s.hintText}>
            {pay.noAutoRenew}
            {isPremium && !isLifetime ? ` ${pay.extendHint}` : ''}
          </Text>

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

  pendingCard: {
    backgroundColor: T.surface,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: T.accent,
    padding: 18,
    marginBottom: 24,
  },
  pendingTitle: { fontSize: T.fs(15), fontWeight: '800', color: T.text },
  pendingDesc: { fontSize: T.fs(12.5), color: T.textSecondary, marginTop: 4, lineHeight: T.fs(18) },
  pendingRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  pendingBtn: {
    backgroundColor: T.accent,
    borderRadius: 999,
    paddingVertical: 11,
    paddingHorizontal: 16,
    minWidth: 150,
    alignItems: 'center',
  },
  pendingBtnText: { fontSize: T.fs(13), fontWeight: '700', color: '#fff' },
  pendingBtnOutline: {
    borderWidth: 1.5,
    borderColor: T.accent,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  pendingBtnOutlineText: { fontSize: T.fs(13), fontWeight: '700', color: T.accent },
  pendingDismiss: { textAlign: 'center', fontSize: T.fs(12.5), color: T.textMuted, marginTop: 14 },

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
  hintText: { textAlign: 'center', fontSize: T.fs(12), color: T.textSecondary, marginTop: 12, lineHeight: T.fs(18) },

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