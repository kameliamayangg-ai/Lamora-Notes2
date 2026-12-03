import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { Alert } from 'react-native';
import { supabase } from './supabase';

// Batas paket gratis. Ubah angkanya di sini saja, semua layar ikut berubah.
export const FREE_LIMITS = {
  notes: 100,          // total catatan
  habits: 3,           // total kebiasaan
  aiChatPerDay: 5,     // pesan AI Chat per hari      (ASUMSI: sesuaikan dengan PRD)
  aiSummaryPerDay: 10, // AI Summary / fitur AI lain per hari (ASUMSI)
  filesPerDay: 5,      // unggahan file per hari
  projects: 3,

};

const LIMIT_LABELS = {
  notes: { id: 'catatan', en: 'notes' },
  habits: { id: 'kebiasaan', en: 'habits' },
  aiChatPerDay: { id: 'pesan AI per hari', en: 'AI messages per day' },
  aiSummaryPerDay: { id: 'permintaan AI per hari', en: 'AI requests per day' },
  filesPerDay: { id: 'file per hari', en: 'files per day' },
  projects: { id: 'project', en: 'projects' },
};

/** true kalau paket gratis sudah mencapai batas `key` (mis. isOverLimit(isPremium, 'notes', jumlahCatatan)) */
export function isOverLimit(isPremium, key, count) {
  if (isPremium) return false;
  const max = FREE_LIMITS[key];
  return typeof max === 'number' && count >= max;
}

/** Dialog standar saat batas paket gratis tercapai. onUpgrade = buka halaman Langganan. */
export function showLimitAlert({ key, locale = 'id-ID', onUpgrade }) {
  const en = locale === 'en-US';
  const max = FREE_LIMITS[key];
  const label = LIMIT_LABELS[key]?.[en ? 'en' : 'id'] ?? key;
  const perDay = String(key).endsWith('PerDay');
  const buttons = [{ text: onUpgrade ? (en ? 'Cancel' : 'Batal') : 'OK', style: 'cancel' }];
  if (onUpgrade) buttons.push({ text: 'Upgrade', onPress: onUpgrade });
  const resetNote = perDay ? (en ? ' The limit resets tomorrow.' : ' Batas direset besok.') : '';
  Alert.alert(
    en ? 'Free plan limit reached' : 'Batas paket gratis tercapai',
    (en
      ? `The free plan allows up to ${max} ${label}. Upgrade to Premium to lift this limit.`
      : `Paket gratis maksimal ${max} ${label}. Upgrade ke Premium untuk membuka batas ini.`) + resetNote,
    buttons
  );
}

/**
 * Pakai 1 kuota harian di server (fungsi SQL consume_quota, lihat supabase/step3_quota.sql).
 * feature: 'ai_chat' | 'ai_summary' | 'file_upload'
 * Kalau fungsinya belum dipasang / error jaringan, pengguna TIDAK diblokir (fail-open).
 */
export async function consumeQuota(feature) {
  const { data, error } = await supabase.rpc('consume_quota', { p_feature: feature });
  if (error) {
    console.warn('consume_quota gagal:', error.message);
    return { allowed: true, error };
  }
  return { allowed: !!data?.allowed, used: data?.used, limit: data?.limit };
}

/**
 * Satu langkah: Premium -> true. Gratis -> pakai kuota; kalau habis tampilkan dialog dan return false.
 *   if (!(await ensureQuota({ isPremium, feature: 'ai_chat', limitKey: 'aiChatPerDay', locale, onUpgrade }))) return;
 */
export async function ensureQuota({ isPremium, feature, limitKey, locale, onUpgrade }) {
  if (isPremium) return true;
  const { allowed } = await consumeQuota(feature);
  if (!allowed) showLimitAlert({ key: limitKey, locale, onUpgrade });
  return allowed;
}

const EMPTY = { isPremium: false, planId: null, expiresAt: null, trialUsed: true };

const PremiumContext = createContext({
  ...EMPTY,
  isTrial: false,
  trialAvailable: false,
  loading: true,
  refresh: async () => {},
  startTrial: async () => ({ error: null }),
});

/** Taruh di App.js, di dalam SettingsProvider. Status dibaca dari view v_user_premium. */
export function PremiumProvider({ userId, children }) {
  const [state, setState] = useState({ ...EMPTY, loading: true });

  const refresh = useCallback(async () => {
    if (!userId) {
      setState({ ...EMPTY, loading: false });
      return;
    }
    const { data, error } = await supabase
      .from('v_user_premium')
      .select('is_premium, plan_id, expires_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) console.warn('Gagal memuat status premium:', error.message);

    // Uji coba: dianggap "sudah dipakai" kalau tabelnya belum ada / gagal dibaca,
    // supaya tombol uji coba tidak muncul sebelum SQL langkah 2 dijalankan.
    const { data: trial, error: trialErr } = await supabase
      .from('premium_trials')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();

    setState({
      isPremium: !!data?.is_premium,
      planId: data?.plan_id ?? null,
      expiresAt: data?.expires_at ?? null,
      trialUsed: trialErr ? true : !!trial,
      loading: false,
    });
  }, [userId]);

  useEffect(() => {
    setState((prev) => ({ ...prev, loading: true }));
    refresh();
  }, [refresh]);

  const startTrial = useCallback(async () => {
    const { error } = await supabase.rpc('start_trial');
    await refresh();
    return { error };
  }, [refresh]);

  const value = useMemo(
    () => ({
      isPremium: state.isPremium,
      planId: state.planId,
      expiresAt: state.expiresAt,
      loading: state.loading,
      isTrial: state.isPremium && state.planId === 'trial',
      trialAvailable: !state.isPremium && !state.trialUsed,
      refresh,
      startTrial,
    }),
    [state, refresh, startTrial]
  );
  return <PremiumContext.Provider value={value}>{children}</PremiumContext.Provider>;
}

/** const { isPremium, isTrial, trialAvailable, startTrial, loading, refresh } = usePremium(); */
export function usePremium() {
  return useContext(PremiumContext);
}