import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Alert, StyleSheet, useColorScheme } from 'react-native';
import { supabase } from './supabase';

/* ------------------------------------------------------------------ */
/* DEFAULT & OPSI                                                      */
/* ------------------------------------------------------------------ */

export const DEFAULT_SETTINGS = {
  notif_activity: true,
  notif_tasks: true,
  notif_recommend: true,
  notif_promo: false,
  theme_mode: 'light', // 'light' | 'dark' | 'auto'
  accent: 'violet', // kunci di ACCENTS
  text_size: 'normal', // 'small' | 'normal' | 'large'
  language: 'id', // 'id' | 'en'
};

export const ACCENTS = {
  violet: '#7F73FC', // sama dengan warna utama Home
  pink: '#F28BA8',
  blue: '#4DA6F5',
  green: '#4CC38A',
  orange: '#F6A06B',
  lilac: '#B79CF2',
};

const TEXT_SCALE = { small: 0.92, normal: 1, large: 1.12 };
const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);

/* ------------------------------------------------------------------ */
/* TEMA                                                                */
/* ------------------------------------------------------------------ */

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

// campur dua warna: t = 0 -> a, t = 1 -> b
export function mix(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const c = A.map((v, i) => Math.round(v * (1 - t) + B[i] * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Tema lengkap. Berisi semua key lama `COLORS` (bg, surface, primary, textPrimary, dst.)
 * supaya layar lama cukup mengganti `COLORS.x` menjadi `T.x`, ditambah key baru:
 * accent*, fs() untuk ukuran font, FONT, dan tint() untuk warna pastel di mode gelap.
 */
export function buildTheme(mode, accentKey, textSize, systemScheme) {
  const dark = mode === 'dark' || (mode === 'auto' && systemScheme === 'dark');
  const accent = ACCENTS[accentKey] || ACCENTS.violet;
  const scale = TEXT_SCALE[textSize] || 1;
  const fs = (n) => Math.round(n * scale * 10) / 10;

  const surface = dark ? '#1F1C2E' : '#FFFFFF';
  const soft = (c) => mix(c, surface, dark ? 0.8 : 0.86);

  const base = dark
    ? {
        bg: '#15131F',
        bgSubtle: '#272339',
        surface,
        surface2: '#272339',
        textPrimary: '#F1EFFF',
        textSecondary: '#A8A3C6',
        textMuted: '#7D789B',
        border: '#3A3555',
        borderSoft: '#2E2A45',
      }
    : {
        bg: mix(accent, '#FFFFFF', 0.92),
        bgSubtle: mix(accent, '#FFFFFF', 0.9),
        surface,
        surface2: mix(accent, '#FFFFFF', 0.95),
        textPrimary: '#2B2650',
        textSecondary: '#7B7599',
        textMuted: '#A9A4C2',
        border: mix(accent, '#FFFFFF', 0.8),
        borderSoft: mix(accent, '#FFFFFF', 0.88),
      };

  const success = '#2FBF84';
  const warning = '#F5A623';
  const danger = '#F0566B';
  const info = '#4D8DF0';

  const accentSoft = mix(accent, surface, dark ? 0.78 : 0.88);

  return {
    dark,
    isDark: dark,
    ...base,
    text: base.textPrimary,

    accent,
    accentSoft,
    accentDeep: mix(accent, '#000000', 0.25),
    primary: accent,
    primarySoft: accentSoft,
    primaryDark: mix(accent, '#000000', 0.25),
    onAccent: '#FFFFFF',
    selected: dark ? accent : '#16151D', // lingkaran tanggal terpilih, dll.

    success,
    successSoft: soft(success),
    warning,
    warningSoft: soft(warning),
    danger,
    dangerSoft: soft(danger),
    info,
    infoSoft: soft(info),
    star: warning,
    shadow: '#000000',

    fs,
    FONT: {
      h1: { fontSize: fs(24), fontWeight: '700' },
      h2: { fontSize: fs(20), fontWeight: '700' },
      h3: { fontSize: fs(16), fontWeight: '600' },
      body: { fontSize: fs(14), fontWeight: '400' },
      caption: { fontSize: fs(12), fontWeight: '400' },
    },
    // warna pastel terang -> versi gelap di mode gelap (tidak berubah di mode terang)
    tint: (hex) => (dark ? mix(hex, surface, 0.78) : hex),
  };
}

/** Warna latar & tinta untuk catatan yang punya warna kustom (pastel terang). */
export function noteInk(T, color) {
  const custom = !!color && color.toUpperCase() !== '#FFFFFF';
  if (!custom) {
    return { custom: false, bg: T.surface, primary: T.textPrimary, secondary: T.textSecondary, muted: T.textMuted };
  }
  // latar pastel selalu terang -> tulisan tetap gelap, baik di mode terang maupun gelap
  return { custom: true, bg: color, primary: '#2B2650', secondary: '#6B6690', muted: '#8A84A8' };
}

/* ------------------------------------------------------------------ */
/* CONTEXT                                                             */
/* ------------------------------------------------------------------ */

const FALLBACK = {
  settings: DEFAULT_SETTINGS,
  theme: buildTheme('light', 'violet', 'normal', 'light'),
  loading: false,
  updateSettings: async () => {},
};

const SettingsContext = createContext(null);

export function SettingsProvider({ userId, children }) {
  const systemScheme = useColorScheme();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const ref = useRef(DEFAULT_SETTINGS);

  const apply = useCallback((next) => {
    ref.current = next;
    setSettings(next);
  }, []);

  // muat preferensi tiap kali user berganti
  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      apply(DEFAULT_SETTINGS);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) console.warn('Gagal memuat pengaturan:', error.message);
        if (data) {
          const picked = {};
          SETTING_KEYS.forEach((k) => {
            if (data[k] !== undefined && data[k] !== null) picked[k] = data[k];
          });
          apply({ ...DEFAULT_SETTINGS, ...picked });
        } else {
          apply(DEFAULT_SETTINGS);
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, apply]);

  // ubah satu/beberapa pengaturan: tampil langsung (optimistic), simpan ke Supabase,
  // dan dikembalikan kalau gagal
  const updateSettings = useCallback(
    async (patch) => {
      if (!userId) return;
      const prev = ref.current;
      apply({ ...prev, ...patch });
      const { error } = await supabase
        .from('user_settings')
        .upsert({ user_id: userId, ...patch }, { onConflict: 'user_id' });
      if (error) {
        apply(prev);
        Alert.alert('Gagal menyimpan pengaturan', error.message);
      }
    },
    [userId, apply]
  );

  const theme = useMemo(
    () => buildTheme(settings.theme_mode, settings.accent, settings.text_size, systemScheme),
    [settings.theme_mode, settings.accent, settings.text_size, systemScheme]
  );

  const value = useMemo(
    () => ({ settings, theme, loading, updateSettings }),
    [settings, theme, loading, updateSettings]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  return useContext(SettingsContext) || FALLBACK;
}

/** Tema aktif (mode, aksen, ukuran teks) — dipakai semua layar. */
export function useTheme() {
  return useSettings().theme;
}

/**
 * Buat StyleSheet dari fungsi `(T) => ({...})`. Dihitung ulang hanya saat tema berubah.
 * `factory` harus didefinisikan di level modul agar identitasnya stabil.
 */
export function useThemedStyles(factory) {
  const theme = useTheme();
  return useMemo(() => StyleSheet.create(factory(theme)), [theme, factory]);
}
