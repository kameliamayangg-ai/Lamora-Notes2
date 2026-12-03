export const COLORS = {
  bg: '#FFFFFF',
  bgSubtle: '#F7F8FA',
  surface: '#FFFFFF',

  primary: '#5B6CFF', // Warna utama (nanti bisa diganti sesuai referensi)
  primarySoft: '#EEF0FF',
  primaryDark: '#3D4BC7',

  textPrimary: '#1A1D26',
  textSecondary: '#6B7280',
  textMuted: '#9CA3AF',

  success: '#22C55E',
  successSoft: '#DCFCE7',
  warning: '#F59E0B',
  warningSoft: '#FEF3C7',
  danger: '#EF4444',
  dangerSoft: '#FEE2E2',
  info: '#3B82F6',
  infoSoft: '#DBEAFE',

  border: '#E5E7EB',
  borderSoft: '#F3F4F6',
  shadow: '#000000',
};

// Palet lavender untuk tampilan Home baru + BottomNav.
// Ditambahkan terpisah supaya layar lain yang memakai COLORS tidak berubah.
export const LAVENDER = {
  primary: '#7F73FC',
  primaryDeep: '#5A3FE2',
  primarySoft: '#EEEBFD',
  primaryTint: '#F0EAFE',
  bg: '#F4F0FD',
  surface: '#FFFFFF',

  textPrimary: '#2B2650',
  textSecondary: '#8A84A8',
  textMuted: '#A9A4C2',

  // warna kartu fitur
  cardAI: '#EEEBFD',
  cardHabit: '#E2F6EA',
  cardProject: '#FCEDED',
  cardReview: '#E5EEFE',
  cardGraph: '#F0E8FD',
  cardMind: '#EBEBFE',

  star: '#F5A623',
  starSoft: '#FDEBDD',
  danger: '#FF5C6C',
  shadow: '#6B58E8',
};

export const RADIUS = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 };
export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 };
export const FONT = {
  h1: { fontSize: 24, fontWeight: '700' },
  h2: { fontSize: 20, fontWeight: '700' },
  h3: { fontSize: 16, fontWeight: '600' },
  body: { fontSize: 14, fontWeight: '400' },
  caption: { fontSize: 12, fontWeight: '400' },
};
export const SHADOW = {
  card: {
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
};