import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT } from '../lib/i18n';
// Sesuaikan path import ini jika CalendarScreen ada di dalam folder components
import BottomNav from '../components/ui/BottomNav';
import TimeWheelPicker, { TimeField } from './ui/TimeWheelPicker';

/* ------------------------------------------------------------------ */
/* KONSTANTA                                                           */
/* ------------------------------------------------------------------ */

// Warna mengikuti desain: Reminder = biru, To Do = hijau, Event = peach
const TYPES = {
  todo: { key: 'todo', label: 'To Do', icon: 'ellipse-outline', color: '#2E9E6B', bg: '#E9F7EF' },
  event: { key: 'event', label: 'Acara', icon: 'calendar-outline', color: '#E07A45', bg: '#FDF0E8' },
  reminder: { key: 'reminder', label: 'Pengingat', icon: 'notifications-outline', color: '#2A8FD6', bg: '#E0F2FE' },
};
const TYPE_LIST = [TYPES.todo, TYPES.event, TYPES.reminder];
const getType = (key) => TYPES[key] || TYPES.event;

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const HOUR_HEIGHT = 76;

const FILTERS = [{ key: 'all' }, ...TYPE_LIST.map((x) => ({ key: x.key }))];

/* ------------------------------------------------------------------ */
/* HELPER                                                              */
/* ------------------------------------------------------------------ */

function toDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function addDays(date, n) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
}

function startOfWeek(date) {
  // Senin = awal minggu
  return addDays(date, -((date.getDay() + 6) % 7));
}

function buildMonthGrid(year, month) {
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells = [];
  for (let i = firstWeekday - 1; i >= 0; i--) {
    cells.push({ day: daysInPrevMonth - i, currentMonth: false, date: new Date(year, month - 1, daysInPrevMonth - i) });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, currentMonth: true, date: new Date(year, month, d) });
  }
  while (cells.length % 7 !== 0) {
    const nextDay = cells.length - (firstWeekday + daysInMonth) + 1;
    cells.push({ day: nextDay, currentMonth: false, date: new Date(year, month + 1, nextDay) });
  }
  return cells;
}

// "09:00" / "09:00:00" -> menit sejak 00:00. Kosong/invalid -> null
function toMin(t) {
  if (!t) return null;
  const [h, m] = String(t).split(':');
  const hh = parseInt(h, 10);
  const mm = parseInt(m || '0', 10);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
  return hh * 60 + mm;
}

const fmtTime = (t) => (t ? String(t).slice(0, 5) : '');

function fmtRange(e, tr) {
  if (!e.start_time) return tr('cal.allDay');
  return e.end_time ? `${fmtTime(e.start_time)} - ${fmtTime(e.end_time)}` : fmtTime(e.start_time);
}

// Terima "9", "930", "9.30", "09:30" -> "09:30". Kosong -> ''. Invalid -> null
function normalizeTime(raw) {
  const s = (raw || '').trim().replace('.', ':');
  if (!s) return '';
  let h;
  let m;
  if (s.includes(':')) {
    const [a, b = '0'] = s.split(':');
    h = Number(a);
    m = Number(b);
  } else if (/^\d{3,4}$/.test(s)) {
    h = Number(s.slice(0, -2));
    m = Number(s.slice(-2));
  } else if (/^\d{1,2}$/.test(s)) {
    h = Number(s);
    m = 0;
  } else {
    return null;
  }
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function minToTime(min) {
  const m = Math.max(0, Math.min(23 * 60 + 59, min));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function plusMinutes(t, add) {
  const base = toMin(t);
  return minToTime((base == null ? 9 * 60 : base) + add);
}

// Atur agenda yang jamnya bertabrakan supaya tampil berdampingan di timeline
function layoutEvents(list) {
  const items = list
    .filter((e) => toMin(e.start_time) != null)
    .map((e) => {
      const start = toMin(e.start_time);
      let end = toMin(e.end_time);
      if (end == null || end <= start) end = start + (e.type === 'reminder' ? 30 : 60);
      return { event: e, start, end, lane: 0, lanes: 1 };
    })
    .sort((a, b) => a.start - b.start || a.end - b.end);

  let cluster = [];
  let clusterEnd = 0;
  const flush = () => {
    const n = Math.max(...cluster.map((c) => c.lane)) + 1;
    cluster.forEach((c) => {
      c.lanes = n;
    });
    cluster = [];
  };

  items.forEach((it) => {
    if (cluster.length && it.start >= clusterEnd) {
      flush();
      clusterEnd = 0;
    }
    const used = cluster.filter((c) => c.end > it.start).map((c) => c.lane);
    let lane = 0;
    while (used.includes(lane)) lane++;
    it.lane = lane;
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.end);
  });
  if (cluster.length) flush();
  return items;
}

/* ------------------------------------------------------------------ */
/* LAYAR                                                               */
/* ------------------------------------------------------------------ */

export default function CalendarScreen({ onNavigate, activeTab }) {
  const T = useTheme();
  const tr = useT();
  const ms = (i) => tr('cal.mS.' + i);
  const ml = (i) => tr('cal.mL.' + i);
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();

  const [userId, setUserId] = useState(null);
  const [events, setEvents] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const [viewMode, setViewMode] = useState('bulanan'); // 'bulanan' | 'mingguan'
  const [viewMonth, setViewMonth] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [now, setNow] = useState(new Date());

  const [filter, setFilter] = useState('all');
  const [filterOpen, setFilterOpen] = useState(false);

  // modal
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [type, setType] = useState('todo');
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [pickerTarget, setPickerTarget] = useState(null); // 'start' | 'end' | null
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const timelineRef = useRef(null);

  /* ----------------------------- DATA ----------------------------- */

  // rentang tanggal yang di-fetch: bulan yang dilihat ± 7 hari (cukup untuk grid & mingguan)
  const rangeStart = toDateString(new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1 - 7));
  const rangeEnd = toDateString(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0 + 7));

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data?.user?.id ?? null));
  }, []);

  const fetchEvents = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('user_id', userId)
      .gte('event_date', rangeStart)
      .lte('event_date', rangeEnd)
      .order('start_time', { ascending: true });
    if (error) {
      console.warn('Gagal memuat agenda:', error.message);
      return;
    }
    setEvents(data || []);
    setLoaded(true);
  }, [userId, rangeStart, rangeEnd]);

  const fetchRef = useRef(fetchEvents);
  useEffect(() => {
    fetchRef.current = fetchEvents;
    fetchEvents();
  }, [fetchEvents]);

  // Realtime: perubahan dari perangkat lain / dashboard langsung muncul
  // (aktifkan Realtime untuk tabel `events` di Supabase — lihat events_migration.sql)
  useEffect(() => {
    if (!userId) return undefined;
    const channel = supabase
      .channel(`events-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'events', filter: `user_id=eq.${userId}` },
        () => fetchRef.current()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  // garis "sekarang" di timeline
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  /* --------------------------- NAVIGASI --------------------------- */

  function selectDate(date) {
    setSelectedDate(date);
    setViewMonth(new Date(date.getFullYear(), date.getMonth(), 1));
  }

  function changeMonth(offset) {
    const y = viewMonth.getFullYear();
    const m = viewMonth.getMonth() + offset;
    const daysInTarget = new Date(y, m + 1, 0).getDate();
    selectDate(new Date(y, m, Math.min(selectedDate.getDate(), daysInTarget)));
  }

  function changeWeek(offset) {
    selectDate(addDays(selectedDate, offset * 7));
  }

  function goToday() {
    selectDate(new Date());
  }

  /* ------------------------- TURUNAN DATA ------------------------- */

  const eventsByDate = useMemo(() => {
    const map = {};
    events.forEach((e) => {
      if (!map[e.event_date]) map[e.event_date] = [];
      map[e.event_date].push(e);
    });
    return map;
  }, [events]);

  const monthGrid = useMemo(
    () => buildMonthGrid(viewMonth.getFullYear(), viewMonth.getMonth()),
    [viewMonth]
  );

  const weekDays = useMemo(() => {
    const monday = startOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  }, [selectedDate]);

  const today = new Date();
  const selectedDateStr = toDateString(selectedDate);
  const isSelectedToday = isSameDay(selectedDate, today);

  const selectedDayEvents = useMemo(
    () => [...(eventsByDate[selectedDateStr] || [])].sort((a, b) => (a.start_time || '').localeCompare(b.start_time || '')),
    [eventsByDate, selectedDateStr]
  );

  const filteredEvents = useMemo(
    () => (filter === 'all' ? selectedDayEvents : selectedDayEvents.filter((e) => e.type === filter)),
    [selectedDayEvents, filter]
  );

  const laidOut = useMemo(() => layoutEvents(selectedDayEvents), [selectedDayEvents]);
  const untimed = useMemo(() => selectedDayEvents.filter((e) => toMin(e.start_time) == null), [selectedDayEvents]);

  const { startHour, endHour } = useMemo(() => {
    let s = 7;
    let e = 20;
    laidOut.forEach((it) => {
      s = Math.min(s, Math.floor(it.start / 60));
      e = Math.max(e, Math.ceil(it.end / 60));
    });
    return { startHour: Math.max(0, s), endHour: Math.min(24, e + 1) };
  }, [laidOut]);

  const nowMin = now.getHours() * 60 + now.getMinutes();

  // scroll timeline ke agenda pertama (atau jam sekarang) saat dibuka / ganti hari
  useEffect(() => {
    if (viewMode !== 'mingguan') return;
    let targetMin = null;
    if (laidOut.length) targetMin = laidOut[0].start;
    else if (isSelectedToday) targetMin = nowMin;
    const y = targetMin == null ? 0 : Math.max(0, (targetMin / 60 - startHour) * HOUR_HEIGHT - 24);
    const id = setTimeout(() => timelineRef.current?.scrollTo({ y, animated: false }), 60);
    return () => clearTimeout(id);
    // sengaja hanya bergantung pada mode/hari/loaded agar tidak "loncat" saat ada update realtime
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, selectedDateStr, loaded]);

  /* --------------------------- AKSI DATA -------------------------- */

  function openNewEvent() {
    setEditingId(null);
    setType('todo');
    setTitle('');
    setStartTime('');
    setEndTime('');
    setNotes('');
    setPickerTarget(null);
    setModalVisible(true);
  }

  function openEditEvent(event) {
    setEditingId(event.id);
    setType(TYPES[event.type] ? event.type : 'event');
    setTitle(event.title || '');
    setStartTime(fmtTime(event.start_time));
    setEndTime(fmtTime(event.end_time));
    setNotes(event.location || '');
    setPickerTarget(null);
    setModalVisible(true);
  }

  async function saveEvent() {
    if (!title.trim()) {
      Alert.alert(tr('cal.errTitleEmpty'), tr('cal.errTitleEmptyMsg'));
      return;
    }
    const start = normalizeTime(startTime);
    const end = type === 'reminder' ? '' : normalizeTime(endTime);
    if (start === null || end === null) {
      Alert.alert(tr('cal.errFormat'), tr('cal.errFormatMsg'));
      return;
    }
    if (end && !start) {
      Alert.alert(tr('cal.errStartEmpty'), tr('cal.errStartEmptyMsg'));
      return;
    }
    if (start && end && toMin(end) <= toMin(start)) {
      Alert.alert(tr('cal.errInvalid'), tr('cal.errInvalidMsg'));
      return;
    }
    if (!userId) {
      Alert.alert(tr('cal.errNoSession'), tr('cal.errNoSessionMsg'));
      return;
    }

    const payload = {
      type,
      title: title.trim(),
      event_date: selectedDateStr,
      start_time: start || null,
      end_time: end || null,
      location: notes.trim() || null,
    };

    setSaving(true);
    const { error } = editingId
      ? await supabase.from('events').update(payload).eq('id', editingId)
      : await supabase.from('events').insert({ ...payload, user_id: userId, category: 'lainnya', is_priority: false });
    setSaving(false);

    if (error) {
      Alert.alert(tr('cal.errSave'), error.message);
      return;
    }
    setModalVisible(false);
    fetchEvents();
  }

  async function toggleEventDone(event) {
    const next = !event.is_done;
    setEvents((prev) => prev.map((e) => (e.id === event.id ? { ...e, is_done: next } : e))); // optimistic
    const { error } = await supabase.from('events').update({ is_done: next }).eq('id', event.id);
    if (error) {
      setEvents((prev) => prev.map((e) => (e.id === event.id ? { ...e, is_done: !next } : e)));
      Alert.alert(tr('cal.errUpdate'), error.message);
    }
  }

  function confirmDelete(id) {
    Alert.alert(tr('cal.deleteQ'), tr('cal.deleteMsg'), [
      { text: tr('common.cancel'), style: 'cancel' },
      {
        text: tr('common.delete'),
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('events').delete().eq('id', id);
          if (error) {
            Alert.alert(tr('cal.errDelete'), error.message);
            return;
          }
          setModalVisible(false);
          fetchEvents();
        },
      },
    ]);
  }

  /* ----------------------------- RENDER ---------------------------- */

  function handlePickTime(t) {
    if (pickerTarget === 'start') {
      setStartTime(t);
      // jam selesai otomatis disesuaikan kalau jadi lebih awal dari jam mulai
      if (type !== 'reminder' && endTime && toMin(endTime) <= toMin(t)) setEndTime(plusMinutes(t, 60));
    } else if (pickerTarget === 'end') {
      setEndTime(t);
    }
    setPickerTarget(null);
  }

  function handleClearTime() {
    if (pickerTarget === 'start') {
      setStartTime('');
      setEndTime('');
    } else {
      setEndTime('');
    }
    setPickerTarget(null);
  }

  const isMonthly = viewMode === 'bulanan';
  const caption = isMonthly
    ? isSameDay(viewMonth, new Date(today.getFullYear(), today.getMonth(), 1))
      ? tr('cal.thisMonth')
      : `${ml(viewMonth.getMonth())} ${viewMonth.getFullYear()}`
    : weekDays.some((d) => isSameDay(d, today))
    ? tr('cal.thisWeek')
    : `${weekDays[0].getDate()} ${ms(weekDays[0].getMonth())} - ${weekDays[6].getDate()} ${ms(weekDays[6].getMonth())}`;

  const agendaTitle = isSelectedToday ? tr('cal.agendaToday') : tr('cal.agendaDate', { d: selectedDate.getDate(), m: ms(selectedDate.getMonth()) });
  const filterLabel = (k) => (k === 'all' ? tr('cal.all') : tr('cal.type.' + k));
  const activeFilterLabel = filterLabel(filter);

  function renderDots(dayEvents) {
    return (
      <View style={styles.dotsRow}>
        {dayEvents.slice(0, 3).map((e, i) => (
          <View key={i} style={[styles.eventDot, { backgroundColor: getType(e.type).color }]} />
        ))}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.caption}>{caption}</Text>
          <TouchableOpacity onPress={goToday} activeOpacity={0.7}>
            <Text style={styles.headerDate} numberOfLines={1}>
              {selectedDate.getDate()} {ms(selectedDate.getMonth())} {selectedDate.getFullYear()}
              <Text style={styles.headerWeekday}>  {tr('cal.wdFull.' + selectedDate.getDay())}</Text>
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => (isMonthly ? changeMonth(-1) : changeWeek(-1))}
            style={styles.navButton}
            activeOpacity={0.7}
          >
            <Ionicons name="chevron-back" size={18} color={T.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => (isMonthly ? changeMonth(1) : changeWeek(1))}
            style={styles.navButton}
            activeOpacity={0.7}
          >
            <Ionicons name="chevron-forward" size={18} color={T.textPrimary} />
          </TouchableOpacity>
          {!isMonthly && (
            <TouchableOpacity onPress={openNewEvent} style={styles.plusButton} activeOpacity={0.8}>
              <Ionicons name="add" size={22} color="#fff" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* TOGGLE MODE */}
      <View style={styles.modeTabs}>
        {[
          { key: 'bulanan', label: tr('cal.month') },
          { key: 'mingguan', label: tr('cal.week') },
        ].map((m) => (
          <TouchableOpacity
            key={m.key}
            style={[styles.modeTab, viewMode === m.key && styles.modeTabActive]}
            onPress={() => setViewMode(m.key)}
            activeOpacity={0.7}
          >
            <Text style={[styles.modeTabText, viewMode === m.key && styles.modeTabTextActive]}>{m.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {isMonthly ? (
        /* ===================== TAMPILAN BULANAN ===================== */
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
          <View style={styles.weekdayRow}>
            {WEEKDAYS.map((w, i) => (
              <Text key={w} style={styles.weekdayText}>{tr('cal.wd.' + i)}</Text>
            ))}
          </View>

          <View style={styles.gridWrap}>
            {monthGrid.map((cell, index) => {
              const dayEvents = eventsByDate[toDateString(cell.date)] || [];
              const isSelected = isSameDay(cell.date, selectedDate);
              const isToday = isSameDay(cell.date, today);
              return (
                <TouchableOpacity
                  key={index}
                  style={styles.dayCell}
                  onPress={() => selectDate(cell.date)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.dayCircle, isSelected && styles.dayCircleSelected]}>
                    <Text
                      style={[
                        styles.dayNumber,
                        !cell.currentMonth && styles.dayNumberMuted,
                        isToday && !isSelected && { color: T.primary, fontWeight: '800' },
                        isSelected && { color: '#fff', fontWeight: '700' },
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </View>
                  {renderDots(dayEvents)}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* HEADER AGENDA */}
          <View style={styles.agendaHeaderRow}>
            <TouchableOpacity
              style={styles.agendaTitleWrap}
              onPress={() => setFilterOpen(!filterOpen)}
              activeOpacity={0.7}
            >
              <Text style={styles.agendaTitle}>{agendaTitle}</Text>
              <Ionicons name={filterOpen ? 'chevron-up' : 'chevron-down'} size={20} color={T.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity onPress={openNewEvent} style={styles.plusButton} activeOpacity={0.8}>
              <Ionicons name="add" size={22} color="#fff" />
            </TouchableOpacity>
          </View>

          {filterOpen && (
            <View style={styles.filterMenu}>
              {FILTERS.map((f) => (
                <TouchableOpacity
                  key={f.key}
                  style={styles.filterItem}
                  onPress={() => {
                    setFilter(f.key);
                    setFilterOpen(false);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.filterItemText, filter === f.key && { color: T.primary, fontWeight: '700' }]}>
                    {filterLabel(f.key)}
                  </Text>
                  {filter === f.key && <Ionicons name="checkmark" size={16} color={T.primary} />}
                </TouchableOpacity>
              ))}
            </View>
          )}
          {filter !== 'all' && !filterOpen && <Text style={styles.filterHint}>{tr('cal.showing', { f: activeFilterLabel })}</Text>}

          {filteredEvents.length === 0 && (
            <View style={styles.emptyState}>
              <Ionicons name="calendar-outline" size={32} color={T.border} />
              <Text style={styles.emptyText}>
                {selectedDayEvents.length === 0 ? tr('cal.emptyDate') : tr('cal.emptyFilter')}
              </Text>
              <TouchableOpacity onPress={openNewEvent} activeOpacity={0.7}>
                <Text style={styles.emptyAction}>{tr('cal.addEvent')}</Text>
              </TouchableOpacity>
            </View>
          )}

          {filteredEvents.map((event) => {
            const t = getType(event.type);
            return (
              <TouchableOpacity
                key={event.id}
                style={styles.listItem}
                onPress={() => openEditEvent(event)}
                activeOpacity={0.7}
              >
                {event.type === 'todo' ? (
                  <TouchableOpacity onPress={() => toggleEventDone(event)} hitSlop={10} activeOpacity={0.7}>
                    <Ionicons
                      name={event.is_done ? 'checkmark-circle' : 'ellipse-outline'}
                      size={24}
                      color={event.is_done ? t.color : '#5B9BF0'}
                    />
                  </TouchableOpacity>
                ) : (
                  <Ionicons name={t.icon} size={24} color="#5B9BF0" />
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.listType}>{tr('cal.type.' + t.key)}</Text>
                  <Text style={[styles.listTitle, event.is_done && styles.doneText]} numberOfLines={2}>
                    {event.title}
                  </Text>
                  <Text style={styles.listTime}>{fmtRange(event, tr)}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : (
        /* ===================== TAMPILAN MINGGUAN ==================== */
        <>
          <View style={styles.weekStrip}>
            {weekDays.map((d, i) => {
              const isSelected = isSameDay(d, selectedDate);
              const dayEvents = eventsByDate[toDateString(d)] || [];
              return (
                <TouchableOpacity key={i} style={styles.weekCell} onPress={() => selectDate(d)} activeOpacity={0.7}>
                  <Text style={[styles.weekLabel, isSelected && styles.weekLabelActive]}>{tr('cal.wd.' + i)}</Text>
                  <View style={[styles.weekUnderline, isSelected && { backgroundColor: T.selected }]} />
                  <View style={[styles.weekPill, isSelected && styles.weekPillActive]}>
                    <Text style={[styles.weekNumber, isSelected && { color: '#fff', fontWeight: '700' }]}>
                      {d.getDate()}
                    </Text>
                  </View>
                  {renderDots(dayEvents)}
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView
            ref={timelineRef}
            style={styles.timelineScroll}
            contentContainerStyle={{ paddingBottom: 140 }}
            showsVerticalScrollIndicator={false}
          >
            {untimed.length > 0 && (
              <View style={styles.untimedWrap}>
                <Text style={styles.untimedLabel}>{tr('cal.untimed')}</Text>
                {untimed.map((e) => {
                  const t = getType(e.type);
                  return (
                    <TouchableOpacity
                      key={e.id}
                      style={[styles.untimedChip, { backgroundColor: T.tint(t.bg) }]}
                      onPress={() => openEditEvent(e)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name={t.icon} size={14} color={t.color} />
                      <Text style={[styles.untimedText, { color: t.color }]} numberOfLines={1}>{e.title}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <View style={{ height: (endHour - startHour) * HOUR_HEIGHT, flexDirection: 'row' }}>
              {/* kolom jam */}
              <View style={styles.hourCol}>
                {Array.from({ length: endHour - startHour }, (_, i) => (
                  <Text key={i} style={[styles.hourLabel, { top: i * HOUR_HEIGHT + 8 }]}>
                    {String(startHour + i).padStart(2, '0')}:00
                  </Text>
                ))}
              </View>

              {/* badan timeline */}
              <View style={styles.hourBody}>
                {Array.from({ length: endHour - startHour }, (_, i) => (
                  <View key={i} style={[styles.hourLine, { top: i * HOUR_HEIGHT }]} />
                ))}

                {laidOut.map((it) => {
                  const e = it.event;
                  const t = getType(e.type);
                  const top = (it.start / 60 - startHour) * HOUR_HEIGHT;
                  const height = Math.max(((it.end - it.start) / 60) * HOUR_HEIGHT, 56);
                  const tall = height >= 92;
                  return (
                    <View
                      key={e.id}
                      style={{
                        position: 'absolute',
                        top: top + 2,
                        height: height - 4,
                        left: `${(it.lane / it.lanes) * 100}%`,
                        width: `${100 / it.lanes}%`,
                        paddingLeft: it.lane === 0 ? 0 : 4,
                      }}
                    >
                      <TouchableOpacity
                        style={[styles.eventCard, { backgroundColor: T.tint(t.bg) }]}
                        onPress={() => openEditEvent(e)}
                        activeOpacity={0.8}
                      >
                        <View style={styles.eventCardTop}>
                          <Text style={[styles.eventTitle, e.is_done && styles.doneText]} numberOfLines={1}>
                            {e.title}
                          </Text>
                          {e.type === 'todo' ? (
                            <TouchableOpacity onPress={() => toggleEventDone(e)} hitSlop={10} activeOpacity={0.7}>
                              <Ionicons
                                name={e.is_done ? 'checkbox' : 'square-outline'}
                                size={22}
                                color={e.is_done ? t.color : T.textPrimary}
                              />
                            </TouchableOpacity>
                          ) : (
                            <Ionicons name={t.icon} size={20} color={T.textPrimary} />
                          )}
                        </View>
                        <Text style={styles.eventSub} numberOfLines={1}>
                          {tr('cal.type.' + t.key)}
                          {!tall && e.start_time ? `  •  ${fmtRange(e, tr)}` : ''}
                        </Text>
                        {tall && (
                          <View style={styles.eventFooter}>
                            <Ionicons name="time-outline" size={15} color={T.textPrimary} />
                            <Text style={styles.eventTime}>{fmtRange(e, tr)}</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })}

                {/* garis waktu sekarang */}
                {isSelectedToday && nowMin >= startHour * 60 && nowMin <= endHour * 60 && (
                  <View
                    pointerEvents="none"
                    style={[styles.nowLine, { top: (nowMin / 60 - startHour) * HOUR_HEIGHT }]}
                  >
                    <View style={{ height: 1, overflow: 'hidden' }}>
                      <View style={styles.nowDash} />
                    </View>
                  </View>
                )}

                {laidOut.length === 0 && untimed.length === 0 && (
                  <View style={styles.timelineEmpty}>
                    <Text style={styles.emptyText}>{tr('cal.emptyToday')}</Text>
                    <TouchableOpacity onPress={openNewEvent} activeOpacity={0.7}>
                      <Text style={styles.emptyAction}>{tr('cal.addEvent')}</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>
          </ScrollView>
        </>
      )}

      <BottomNav activeTab={activeTab} onNavigate={onNavigate} />

      {/* MODAL TAMBAH / EDIT */}
      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.modalContent}
            contentContainerStyle={{ paddingBottom: 40 }}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.modalTitle}>{editingId ? tr('cal.editTitle') : tr('cal.newTitle')}</Text>
            <Text style={styles.modalDateInfo}>
              {tr('cal.wdFull.' + selectedDate.getDay())}, {selectedDate.getDate()} {ml(selectedDate.getMonth())}{' '}
              {selectedDate.getFullYear()}
            </Text>

            <Text style={styles.fieldLabel}>{tr('cal.kind')}</Text>
            <View style={styles.typeRow}>
              {TYPE_LIST.map((t) => {
                const active = type === t.key;
                return (
                  <TouchableOpacity
                    key={t.key}
                    style={[styles.typeChip, { borderColor: t.color }, active && { backgroundColor: t.color }]}
                    onPress={() => setType(t.key)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name={t.icon} size={15} color={active ? '#fff' : t.color} />
                    <Text style={[styles.typeChipText, { color: active ? '#fff' : t.color }]}>{tr('cal.type.' + t.key)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TextInput
              style={styles.modalInput}
              placeholder={tr('cal.titlePh')}
              placeholderTextColor={T.textMuted}
              value={title}
              onChangeText={setTitle}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
              <TimeField
                style={{ flex: 1 }}
                value={startTime}
                placeholder={type === 'reminder' ? tr('cal.pickTime') : tr('cal.startTime')}
                onPress={() => setPickerTarget('start')}
              />
              {type !== 'reminder' && (
                <TimeField
                  style={{ flex: 1 }}
                  value={endTime}
                  placeholder={tr('cal.endTime')}
                  onPress={() => {
                    if (!startTime) {
                      Alert.alert(tr('cal.startFirst'), tr('cal.startFirstMsg'));
                      return;
                    }
                    setPickerTarget('end');
                  }}
                />
              )}
            </View>

            <TextInput
              style={styles.modalInput}
              placeholder={tr('cal.notePh')}
              placeholderTextColor={T.textMuted}
              value={notes}
              onChangeText={setNotes}
            />

            <View style={styles.modalButtonRow}>
              <TouchableOpacity style={styles.modalCancelButton} onPress={() => setModalVisible(false)} activeOpacity={0.7}>
                <Text style={styles.modalCancelText}>{tr('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSaveButton, saving && { opacity: 0.6 }]}
                onPress={saveEvent}
                disabled={saving}
                activeOpacity={0.8}
              >
                <Text style={styles.modalSaveText}>{saving ? tr('cal.saving') : tr('tasks.save')}</Text>
              </TouchableOpacity>
            </View>

            {editingId ? (
              <TouchableOpacity style={styles.modalDeleteButton} onPress={() => confirmDelete(editingId)} activeOpacity={0.7}>
                <Text style={styles.modalDeleteText}>{tr('cal.deleteEvent')}</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>

          <TimeWheelPicker
            visible={pickerTarget !== null}
            title={pickerTarget === 'end' ? tr('cal.pickerEnd') : type === 'reminder' ? tr('cal.pickerReminder') : tr('cal.pickerStart')}
            value={pickerTarget === 'end' ? endTime : startTime}
            fallback={pickerTarget === 'end' ? plusMinutes(startTime, 60) : '09:00'}
            allowClear={pickerTarget === 'end' ? !!endTime : !!startTime}
            onCancel={() => setPickerTarget(null)}
            onClear={handleClearTime}
            onConfirm={handlePickTime}
          />
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* STYLES                                                              */
/* ------------------------------------------------------------------ */

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },

  // header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 12,
  },
  caption: { fontSize: T.fs(12), color: T.textSecondary, marginBottom: 2 },
  headerDate: { fontSize: T.fs(18), fontWeight: '700', color: T.textPrimary },
  headerWeekday: { fontSize: T.fs(18), fontWeight: '400', color: T.textSecondary },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  navButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.borderSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusButton: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.card,
  },

  // toggle mode
  modeTabs: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    marginHorizontal: 20,
    marginBottom: 12,
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.pill,
    padding: 3,
  },
  modeTab: { paddingHorizontal: 18, paddingVertical: 7, borderRadius: RADIUS.pill },
  modeTabActive: { backgroundColor: T.surface, ...SHADOW.card },
  modeTabText: { fontSize: T.fs(13), fontWeight: '600', color: T.textSecondary },
  modeTabTextActive: { color: T.primary },

  container: { paddingHorizontal: 20, paddingBottom: 140 },

  // grid bulanan
  weekdayRow: { flexDirection: 'row', marginBottom: 8 },
  weekdayText: { flex: 1, textAlign: 'center', fontSize: T.fs(13), color: T.textSecondary },
  gridWrap: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  dayCell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 6 },
  dayCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dayCircleSelected: { backgroundColor: T.selected },
  dayNumber: { fontSize: T.fs(16), color: T.textPrimary },
  dayNumberMuted: { color: T.border },
  dotsRow: { flexDirection: 'row', gap: 3, marginTop: 3, height: 5 },
  eventDot: { width: 5, height: 5, borderRadius: 3 },

  // agenda bulanan
  agendaHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  agendaTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  agendaTitle: { fontSize: T.fs(22), fontWeight: '800', color: T.textPrimary },
  filterMenu: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: T.borderSoft,
    marginBottom: 8,
    ...SHADOW.card,
  },
  filterItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  filterItemText: { fontSize: T.fs(14), color: T.textPrimary },
  filterHint: { fontSize: T.fs(12), color: T.textMuted, marginBottom: 4 },

  emptyState: { alignItems: 'center', marginTop: 24, gap: 8 },
  emptyText: { fontSize: T.fs(14), color: T.textMuted },
  emptyAction: { fontSize: T.fs(14), fontWeight: '700', color: T.primary },

  listItem: {
    flexDirection: 'row',
    gap: 14,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: T.borderSoft,
  },
  listType: { fontSize: T.fs(13), color: T.textMuted, marginBottom: 2 },
  listTitle: { fontSize: T.fs(16), fontWeight: '600', color: T.textPrimary },
  listTime: { fontSize: T.fs(13), color: T.textSecondary, marginTop: 6 },
  doneText: { textDecorationLine: 'line-through', color: T.textMuted },

  // week strip
  weekStrip: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.borderSoft,
  },
  weekCell: { flex: 1, alignItems: 'center' },
  weekLabel: { fontSize: T.fs(13), color: T.textMuted, marginBottom: 4 },
  weekLabelActive: { color: T.textPrimary, fontWeight: '700' },
  weekUnderline: { height: 2, width: 26, borderRadius: 1, marginBottom: 6, backgroundColor: 'transparent' },
  weekPill: { minWidth: 36, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  weekPillActive: { backgroundColor: T.selected },
  weekNumber: { fontSize: T.fs(16), color: T.textSecondary },

  // timeline
  timelineScroll: { flex: 1 },
  untimedWrap: { paddingHorizontal: 20, paddingVertical: 12, gap: 6 },
  untimedLabel: { fontSize: T.fs(12), color: T.textMuted },
  untimedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  untimedText: { fontSize: T.fs(13), fontWeight: '600', flex: 1 },
  hourCol: { width: 56, alignItems: 'center' },
  hourLabel: { position: 'absolute', fontSize: T.fs(12), color: T.textMuted },
  hourBody: { flex: 1, marginRight: 16 },
  hourLine: { position: 'absolute', left: 0, right: -16, height: 1, backgroundColor: T.borderSoft },
  eventCard: { flex: 1, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10, overflow: 'hidden' },
  eventCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  eventTitle: { flex: 1, fontSize: T.fs(16), fontWeight: '700', color: T.textPrimary },
  eventSub: { fontSize: T.fs(13), color: T.textSecondary, marginTop: 2 },
  eventFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 'auto',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
  },
  eventTime: { fontSize: T.fs(13), color: T.textPrimary },
  nowLine: { position: 'absolute', left: -8, right: -16 },
  nowDash: { height: 2, borderWidth: 1, borderStyle: 'dashed', borderColor: T.primary, borderRadius: 1 },
  timelineEmpty: { position: 'absolute', top: 40, left: 0, right: 0, alignItems: 'center', gap: 8 },

  // modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: T.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: 24,
    maxHeight: '90%',
  },
  modalTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary, marginBottom: 4 },
  modalDateInfo: { fontSize: T.fs(14), color: T.textSecondary, marginBottom: 20 },
  fieldLabel: { fontSize: T.fs(13), fontWeight: '700', color: T.textPrimary, marginBottom: 10 },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
  },
  typeChipText: { fontSize: T.fs(13), fontWeight: '700' },
  modalInput: {
    backgroundColor: T.bgSubtle,
    borderWidth: 1,
    borderColor: T.borderSoft,
    borderRadius: RADIUS.md,
    padding: 14,
    marginBottom: 14,
    fontSize: T.fs(15),
    color: T.textPrimary,
  },
  modalButtonRow: { flexDirection: 'row', gap: 12, marginTop: 6 },
  modalCancelButton: { flex: 1, padding: 16, borderRadius: RADIUS.md, backgroundColor: T.bgSubtle, alignItems: 'center' },
  modalCancelText: { color: T.textSecondary, fontWeight: '700', fontSize: T.fs(15) },
  modalSaveButton: { flex: 1, padding: 16, borderRadius: RADIUS.md, backgroundColor: T.primary, alignItems: 'center' },
  modalSaveText: { color: '#fff', fontWeight: '700', fontSize: T.fs(15) },
  modalDeleteButton: { marginTop: 20, alignItems: 'center', padding: 10 },
  modalDeleteText: { color: T.danger, fontWeight: '700', fontSize: T.fs(14) },
});