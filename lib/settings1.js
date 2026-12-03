import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Alert, useColorScheme } from 'react-native';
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
  violet: '#6E62F0',
  pink: '#F28BA8',
  blue: '#4DA6F5',
  green: '#6FCB7E',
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

export function buildTheme(mode, accentKey, textSize, systemScheme) {
  const dark = mode === 'dark' || (mode === 'auto' && systemScheme === 'dark');
  const accent = ACCENTS[accentKey] || ACCENTS.violet;
  const scale = TEXT_SCALE[textSize] || 1;

  const base = dark
    ? {
        bg: '#15131F',
        surface: '#1F1C2E',
        surface2: '#272339',
        text: '#F1EFFF',
        textSecondary: '#A8A3C6',
        textMuted: '#7D789B',
        border: '#332F4A',
      }
    : {
        bg: '#F1EDFD',
        surface: '#FFFFFF',
        surface2: '#F6F3FE',
        text: '#2B2650',
        textSecondary: '#7F7A9E',
        textMuted: '#A9A4C2',
        border: '#E7E2F8',
      };

  return {
    dark,
    accent,
    accentSoft: mix(accent, dark ? '#1F1C2E' : '#FFFFFF', dark ? 0.78 : 0.88),
    accentDeep: mix(accent, '#000000', 0.25),
    onAccent: '#FFFFFF',
    danger: '#FF5C6C',
    star: '#F5A623',
    ...base,
    fs: (n) => Math.round(n * scale * 10) / 10, // skala ukuran font
  };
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