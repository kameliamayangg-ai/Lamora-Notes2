import { supabase } from './supabase';

// Senin-Minggu, format 1 huruf sesuai desain
export const WEEKDAY_LABELS = ['S', 'S', 'R', 'K', 'J', 'S', 'M'];
export const WEEKDAY_NAMES = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

function toDateString(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function startOfWeek(date) {
  const d = new Date(date);
  const day = d.getDay(); // 0 = Minggu
  const diff = day === 0 ? -6 : 1 - day; // geser ke Senin
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Ambil semua habit milik user + status centang 7 hari minggu ini.
 */
export async function fetchHabitsWithWeekStatus(userId) {
  const { data: habits, error } = await supabase
    .from('habits')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error || !habits || habits.length === 0) return [];

  const monday = startOfWeek(new Date());
  const weekDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return toDateString(d);
  });

  const habitIds = habits.map((h) => h.id);
  const { data: logs } = await supabase
    .from('habit_logs')
    .select('habit_id, log_date')
    .in('habit_id', habitIds)
    .eq('completed', true)
    .gte('log_date', weekDates[0])
    .lte('log_date', weekDates[6]);

  return habits.map((habit) => {
    const habitLogs = (logs || []).filter((l) => l.habit_id === habit.id);
    const weekStatus = weekDates.map((date) => habitLogs.some((l) => l.log_date === date));
    return { ...habit, weekDates, weekStatus };
  });
}

/**
 * Toggle centang habit pada tanggal tertentu. Return true jika sekarang tercentang.
 */
export async function toggleHabitLog(habitId, dateString) {
  const { data: existing } = await supabase
    .from('habit_logs')
    .select('id')
    .eq('habit_id', habitId)
    .eq('log_date', dateString)
    .maybeSingle();

  if (existing) {
    await supabase.from('habit_logs').delete().eq('id', existing.id);
    return false;
  }

  await supabase
    .from('habit_logs')
    .insert({ habit_id: habitId, log_date: dateString, completed: true });
  return true;
}

/**
 * Hitung streak (hari beruntun) terkini untuk satu habit.
 */
export async function computeStreak(habitId) {
  const { data: logs } = await supabase
    .from('habit_logs')
    .select('log_date')
    .eq('habit_id', habitId)
    .eq('completed', true);

  if (!logs || logs.length === 0) return 0;

  const dateSet = new Set(logs.map((l) => l.log_date));
  let streak = 0;
  let cursor = new Date();

  // Kalau hari ini belum dicentang, mulai hitung dari kemarin
  if (!dateSet.has(toDateString(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (dateSet.has(toDateString(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

/**
 * Buat habit baru.
 */
export async function createHabit(userId, title, icon = 'sparkles-outline') {
  const { data, error } = await supabase
    .from('habits')
    .insert({ user_id: userId, title, icon })
    .select()
    .single();
  if (error) throw error;
  return data;
}

/**
 * Ambil detail lengkap satu habit: info dasar, grid 5 minggu, riwayat 4 minggu, % konsistensi.
 */
export async function fetchHabitDetail(habitId) {
  const { data: habit, error: habitError } = await supabase
    .from('habits')
    .select('*')
    .eq('id', habitId)
    .single();

  if (habitError) throw habitError;

  const today = new Date();
  const rangeStart = new Date(today);
  rangeStart.setDate(rangeStart.getDate() - 34); // 5 minggu (35 hari) ke belakang

  const { data: logs } = await supabase
    .from('habit_logs')
    .select('log_date')
    .eq('habit_id', habitId)
    .eq('completed', true)
    .gte('log_date', toDateString(startOfWeek(rangeStart)))
    .lte('log_date', toDateString(today));

  const completedDates = new Set((logs || []).map((l) => l.log_date));

  // Grid 5 minggu x 7 hari (Senin-Minggu), minggu terbaru di baris paling bawah
  const gridStart = startOfWeek(rangeStart);
  const grid = [];
  let cursor = new Date(gridStart);
  for (let week = 0; week < 5; week++) {
    const row = [];
    for (let day = 0; day < 7; day++) {
      const dateStr = toDateString(cursor);
      row.push({
        date: dateStr,
        completed: completedDates.has(dateStr),
        isFuture: cursor > today,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    grid.push(row);
  }

  // Riwayat 4 minggu terakhir: jumlah hari selesai tiap minggu
  const weeklyHistory = grid.slice(-4).map((row) => row.filter((d) => d.completed).length);

  // Konsistensi: persentase hari selesai dalam 30 hari terakhir (tidak hitung hari depan)
  const last30 = grid.flat().filter((d) => !d.isFuture).slice(-30);
  const consistency =
    last30.length > 0
      ? Math.round((last30.filter((d) => d.completed).length / last30.length) * 100)
      : 0;

  // Hari apa yang paling sering konsisten (untuk insight card)
  const perWeekday = Array(7).fill(0);
  grid.flat().forEach((d, idx) => {
    if (d.completed) perWeekday[idx % 7] += 1;
  });
  const bestWeekdayIndex = perWeekday.indexOf(Math.max(...perWeekday));
  const bestWeekdayName = WEEKDAY_NAMES[bestWeekdayIndex];

  return { habit, grid, weeklyHistory, consistency, bestWeekdayName, bestWeekdayIndex };
}