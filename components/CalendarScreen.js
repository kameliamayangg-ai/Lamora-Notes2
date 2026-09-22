import { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';

const CATEGORIES = [
  { key: 'pekerjaan', label: 'Pekerjaan', color: '#8B6FD1', bg: '#EDE4FA' },
  { key: 'desain', label: 'Desain', color: '#4A9B6E', bg: '#E4F5EB' },
  { key: 'meeting', label: 'Meeting', color: '#D19B4F', bg: '#FBF0DE' },
  { key: 'fokus', label: 'Fokus Pribadi', color: '#3FA9B0', bg: '#E1F4F5' },
  { key: 'lainnya', label: 'Lainnya', color: '#8C7FAE', bg: '#EFEAF7' },
];

function getCategoryInfo(key) {
  return CATEGORIES.find((c) => c.key === key) || CATEGORIES[4];
}

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function toDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function buildMonthGrid(year, month) {
  const firstDay = new Date(year, month, 1);
  // Senin = 0 ... Minggu = 6
  const firstWeekday = (firstDay.getDay() + 6) % 7;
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

export default function CalendarScreen({ onNavigate, activeTab, userName = 'Kamel' }) {
  const insets = useSafeAreaInsets();
  const [events, setEvents] = useState([]);
  const [viewMonth, setViewMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [viewMode, setViewMode] = useState('bulanan');

  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('pekerjaan');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [location, setLocation] = useState('');
  const [isPriority, setIsPriority] = useState(false);

  useEffect(() => {
    fetchEvents();
  }, []);

  async function fetchEvents() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase
      .from('events')
      .select('*')
      .eq('user_id', user.id)
      .order('start_time', { ascending: true });
    setEvents(data || []);
  }

  function openNewEvent() {
    setEditingId(null);
    setTitle('');
    setCategory('pekerjaan');
    setStartTime('');
    setEndTime('');
    setLocation('');
    setIsPriority(false);
    setModalVisible(true);
  }

  function openEditEvent(event) {
    setEditingId(event.id);
    setTitle(event.title || '');
    setCategory(event.category || 'pekerjaan');
    setStartTime(event.start_time || '');
    setEndTime(event.end_time || '');
    setLocation(event.location || '');
    setIsPriority(event.is_priority || false);
    setModalVisible(true);
  }

  async function saveEvent() {
    if (!title.trim()) {
      setModalVisible(false);
      return;
    }
    const { data: { user } } = await supabase.auth.getUser();
    const payload = {
      title,
      category,
      event_date: toDateString(selectedDate),
      start_time: startTime || null,
      end_time: endTime || null,
      location: location || null,
      is_priority: isPriority,
    };

    if (editingId) {
      await supabase.from('events').update(payload).eq('id', editingId);
    } else {
      await supabase.from('events').insert({ ...payload, user_id: user.id });
    }
    setModalVisible(false);
    fetchEvents();
  }

  async function toggleEventDone(event) {
    await supabase.from('events').update({ is_done: !event.is_done }).eq('id', event.id);
    fetchEvents();
  }

  async function deleteEvent(id) {
    await supabase.from('events').delete().eq('id', id);
    fetchEvents();
  }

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

  const todayStr = toDateString(new Date());
  const selectedDateStr = toDateString(selectedDate);
  const todaysEvents = eventsByDate[todayStr] || [];
  const selectedDayEvents = (eventsByDate[selectedDateStr] || []).sort((a, b) =>
    (a.start_time || '').localeCompare(b.start_time || '')
  );
  const doneToday = todaysEvents.filter((e) => e.is_done).length;
  const readyPercent = todaysEvents.length > 0 ? Math.round((doneToday / todaysEvents.length) * 100) : 100;

  function changeMonth(offset) {
    setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + offset, 1));
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{userName.charAt(0).toUpperCase()}</Text>
          </View>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={styles.brand}>Lamora</Text>
              <View style={styles.brandBadge}>
                <Text style={styles.brandBadgeText}>Kalender</Text>
              </View>
            </View>
            <Text style={styles.brandSubtitle}>Jadwal & Agenda Produktif</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity
            style={styles.todayButton}
            onPress={() => {
              setViewMonth(new Date());
              setSelectedDate(new Date());
            }}
            activeOpacity={0.7}
          >
            <Ionicons name="calendar-outline" size={13} color="#8B6FD1" />
            <Text style={styles.todayButtonText}>Hari Ini</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.bellButton} activeOpacity={0.7}>
            <Ionicons name="notifications-outline" size={16} color="#8B6FD1" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.viewModeTabs}>
          {[
            { key: 'harian', label: 'Harian' },
            { key: 'mingguan', label: 'Mingguan' },
            { key: 'bulanan', label: 'Bulanan' },
          ].map((m) => (
            <TouchableOpacity
              key={m.key}
              style={[styles.viewModeTab, viewMode === m.key && styles.viewModeTabActive]}
              onPress={() => setViewMode(m.key)}
              activeOpacity={0.7}
            >
              <Text style={[styles.viewModeTabText, viewMode === m.key && styles.viewModeTabTextActive]}>
                {m.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.calendarCard}>
          <View style={styles.calendarHeaderRow}>
            <Text style={styles.calendarMonthLabel}>
              {viewMonth.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity onPress={() => changeMonth(-1)} style={styles.monthNavButton} activeOpacity={0.7}>
                <Ionicons name="chevron-back" size={16} color="#8B6FD1" />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => changeMonth(1)} style={styles.monthNavButton} activeOpacity={0.7}>
                <Ionicons name="chevron-forward" size={16} color="#8B6FD1" />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.weekdayRow}>
            {WEEKDAYS.map((w) => (
              <Text key={w} style={styles.weekdayText}>{w}</Text>
            ))}
          </View>

          <View style={styles.gridWrap}>
            {monthGrid.map((cell, index) => {
              const dateStr = toDateString(cell.date);
              const dayEvents = eventsByDate[dateStr] || [];
              const isSelected = isSameDay(cell.date, selectedDate);
              const isToday = isSameDay(cell.date, new Date());
              const isSunday = index % 7 === 6;

              return (
                <TouchableOpacity
                  key={index}
                  style={styles.dayCell}
                  onPress={() => setSelectedDate(cell.date)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.dayCircle, isSelected && styles.dayCircleSelected]}>
                    <Text
                      style={[
                        styles.dayNumber,
                        !cell.currentMonth && styles.dayNumberMuted,
                        isSunday && cell.currentMonth && !isSelected && styles.dayNumberSunday,
                        isSelected && styles.dayNumberSelected,
                        isToday && !isSelected && styles.dayNumberToday,
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </View>
                  <View style={styles.dotsRow}>
                    {dayEvents.slice(0, 3).map((e, i) => (
                      <View
                        key={i}
                        style={[styles.eventDot, { backgroundColor: getCategoryInfo(e.category).color }]}
                      />
                    ))}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryIcon}>🌤️</Text>
            <Text style={styles.summaryText}>
              Hari ini ada <Text style={styles.summaryBold}>{todaysEvents.length} agenda</Text> terjadwal.{'\n'}Semangat!
            </Text>
            <Text style={styles.summaryPercent}>{readyPercent}%{'\n'}Siap</Text>
          </View>
        </View>

        <View style={styles.agendaHeaderRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={styles.agendaTitle}>Agenda Hari Ini</Text>
            <View style={styles.agendaDatePill}>
              <Text style={styles.agendaDatePillText}>
                {selectedDate.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' })}
              </Text>
            </View>
          </View>
          <TouchableOpacity style={styles.addButton} onPress={openNewEvent} activeOpacity={0.7}>
            <Ionicons name="add" size={14} color="#8B6FD1" />
            <Text style={styles.addButtonText}>Tambah</Text>
          </TouchableOpacity>
        </View>

        {selectedDayEvents.length === 0 && (
          <Text style={styles.emptyText}>Belum ada agenda di tanggal ini.</Text>
        )}

        <View style={{ marginTop: 4 }}>
          {selectedDayEvents.map((event, index) => {
            const catInfo = getCategoryInfo(event.category);
            const isLast = index === selectedDayEvents.length - 1;
            return (
              <View key={event.id} style={styles.timelineRow}>
                <View style={styles.timelineLeft}>
                  <TouchableOpacity onPress={() => toggleEventDone(event)} activeOpacity={0.7}>
                    <View
                      style={[
                        styles.timelineDot,
                        { borderColor: catInfo.color },
                        event.is_done && { backgroundColor: catInfo.color },
                      ]}
                    >
                      {event.is_done && <Ionicons name="checkmark" size={10} color="#fff" />}
                    </View>
                  </TouchableOpacity>
                  {!isLast && <View style={styles.timelineLine} />}
                </View>

                <TouchableOpacity
                  style={styles.agendaCard}
                  onPress={() => openEditEvent(event)}
                  onLongPress={() => deleteEvent(event.id)}
                  activeOpacity={0.7}
                >
                  <View style={styles.agendaCardTopRow}>
                    <View style={[styles.categoryBadge, { backgroundColor: catInfo.bg }]}>
                      <Text style={[styles.categoryBadgeText, { color: catInfo.color }]}>{catInfo.label}</Text>
                    </View>
                    <View style={styles.timeRow}>
                      <Ionicons name="time-outline" size={11} color="#A794D1" />
                      <Text style={styles.timeText}>
                        {event.start_time}{event.end_time ? ` - ${event.end_time}` : ''}
                      </Text>
                    </View>
                    {event.is_priority && (
                      <View style={styles.priorityBadge}>
                        <Text style={styles.priorityBadgeText}>Prioritas Tinggi</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.agendaCardTitle, event.is_done && styles.agendaCardTitleDone]}>
                    {event.title}
                  </Text>
                  {event.location ? (
                    <View style={styles.locationRow}>
                      <Ionicons name="location-outline" size={12} color="#A794D1" />
                      <Text style={styles.locationText}>{event.location}</Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      </ScrollView>

      <View style={[styles.bottomNav, { paddingBottom: insets.bottom + 8 }]}>
        {[
          { name: 'Home', icon: 'home-outline', activeIcon: 'home' },
          { name: 'Notes', icon: 'document-text-outline', activeIcon: 'document-text' },
          { name: 'Tasks', icon: 'checkbox-outline', activeIcon: 'checkbox' },
          { name: 'Calendar', icon: 'calendar-outline', activeIcon: 'calendar' },
          { name: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
        ].map((item) => {
          const isActive = activeTab === item.name;
          return (
            <TouchableOpacity
              key={item.name}
              style={styles.navItem}
              activeOpacity={0.7}
              onPress={() => onNavigate(item.name)}
            >
              <Ionicons
                name={isActive ? item.activeIcon : item.icon}
                size={24}
                color={isActive ? '#8B6FD1' : '#B3A6D9'}
              />
              <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>
                {item.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalContent} contentContainerStyle={{ paddingBottom: 20 }}>
            <Text style={styles.modalTitle}>{editingId ? 'Edit Agenda' : 'Agenda Baru'}</Text>
            <Text style={styles.modalDateInfo}>
              {selectedDate.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </Text>

            <TextInput
              style={styles.modalInput}
              placeholder="Judul agenda"
              value={title}
              onChangeText={setTitle}
            />

            <Text style={styles.fieldLabel}>Kategori</Text>
            <View style={styles.categoryChipRow}>
              {CATEGORIES.map((c) => (
                <TouchableOpacity
                  key={c.key}
                  style={[
                    styles.categoryChip,
                    { borderColor: c.color },
                    category === c.key && { backgroundColor: c.color },
                  ]}
                  onPress={() => setCategory(c.key)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.categoryChipText, { color: category === c.key ? '#fff' : c.color }]}>
                    {c.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TextInput
                style={[styles.modalInput, { flex: 1 }]}
                placeholder="Mulai (09:00)"
                value={startTime}
                onChangeText={setStartTime}
              />
              <TextInput
                style={[styles.modalInput, { flex: 1 }]}
                placeholder="Selesai (10:30)"
                value={endTime}
                onChangeText={setEndTime}
              />
            </View>

            <TextInput
              style={styles.modalInput}
              placeholder="Lokasi / catatan (opsional)"
              value={location}
              onChangeText={setLocation}
            />

            <TouchableOpacity
              style={styles.priorityToggleRow}
              onPress={() => setIsPriority(!isPriority)}
              activeOpacity={0.7}
            >
              <View style={[styles.checkboxSmall, isPriority && styles.checkboxSmallActive]}>
                {isPriority && <Ionicons name="checkmark" size={12} color="#fff" />}
              </View>
              <Text style={styles.priorityToggleText}>Tandai sebagai Prioritas Tinggi</Text>
            </TouchableOpacity>

            <View style={styles.modalButtonRow}>
              <TouchableOpacity style={styles.modalCancelButton} onPress={() => setModalVisible(false)} activeOpacity={0.7}>
                <Text style={styles.modalCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveButton} onPress={saveEvent} activeOpacity={0.7}>
                <Text style={styles.modalSaveText}>Simpan</Text>
              </TouchableOpacity>
            </View>

            {editingId ? (
              <TouchableOpacity
                style={styles.modalDeleteButton}
                onPress={() => {
                  deleteEvent(editingId);
                  setModalVisible(false);
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.modalDeleteText}>Hapus Agenda</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F3EBFF' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 12,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#8B6FD1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  brand: { fontSize: 15, fontWeight: '700', color: '#8B6FD1' },
  brandBadge: { backgroundColor: '#EDE4FA', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  brandBadgeText: { fontSize: 10, fontWeight: '700', color: '#8B6FD1' },
  brandSubtitle: { fontSize: 11, color: '#A794D1', marginTop: 1 },
  todayButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 14,
  },
  todayButtonText: { fontSize: 11, fontWeight: '600', color: '#8B6FD1' },
  bellButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: { paddingHorizontal: 20, paddingBottom: 20 },
  viewModeTabs: {
    flexDirection: 'row',
    backgroundColor: '#EDE4FA',
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
  },
  viewModeTab: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  viewModeTabActive: { backgroundColor: '#8B6FD1' },
  viewModeTabText: { fontSize: 12, fontWeight: '600', color: '#8B6FD1' },
  viewModeTabTextActive: { color: '#fff' },
  calendarCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  calendarHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  calendarMonthLabel: { fontSize: 15, fontWeight: '700', color: '#3A2E5C', textTransform: 'capitalize' },
  monthNavButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F3EBFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayRow: { flexDirection: 'row', marginBottom: 6 },
  weekdayText: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', color: '#A794D1' },
  gridWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 4 },
  dayCircle: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  dayCircleSelected: { backgroundColor: '#8B6FD1' },
  dayNumber: { fontSize: 12, color: '#3A2E5C' },
  dayNumberMuted: { color: '#D9CCEE' },
  dayNumberSunday: { color: '#8B6FD1', fontWeight: '700' },
  dayNumberSelected: { color: '#fff', fontWeight: '700' },
  dayNumberToday: { color: '#8B6FD1', fontWeight: '700' },
  dotsRow: { flexDirection: 'row', gap: 2, marginTop: 2, height: 5 },
  eventDot: { width: 4, height: 4, borderRadius: 2 },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F3EBFF',
    gap: 10,
  },
  summaryIcon: { fontSize: 20 },
  summaryText: { flex: 1, fontSize: 12, color: '#6B5A94', lineHeight: 17 },
  summaryBold: { fontWeight: '700', color: '#8B6FD1' },
  summaryPercent: { fontSize: 11, fontWeight: '700', color: '#8B6FD1', textAlign: 'right' },
  agendaHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  agendaTitle: { fontSize: 16, fontWeight: '700', color: '#3A2E5C' },
  agendaDatePill: { backgroundColor: '#EDE4FA', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
  agendaDatePillText: { fontSize: 10, fontWeight: '600', color: '#8B6FD1' },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#F3EBFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  addButtonText: { fontSize: 12, fontWeight: '600', color: '#8B6FD1' },
  emptyText: { fontSize: 13, color: '#A794D1', marginBottom: 10 },
  timelineRow: { flexDirection: 'row' },
  timelineLeft: { alignItems: 'center', width: 24 },
  timelineDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  timelineLine: { width: 2, flex: 1, backgroundColor: '#EDE4FA', marginVertical: 4 },
  agendaCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    marginLeft: 8,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  agendaCardTopRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  categoryBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  categoryBadgeText: { fontSize: 10, fontWeight: '700' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  timeText: { fontSize: 11, color: '#A794D1' },
  priorityBadge: { backgroundColor: '#FCE4E4', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  priorityBadgeText: { fontSize: 9, fontWeight: '700', color: '#E05C5C' },
  agendaCardTitle: { fontSize: 14, fontWeight: '700', color: '#3A2E5C', marginBottom: 4 },
  agendaCardTitleDone: { textDecorationLine: 'line-through', color: '#B3A6D9' },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  locationText: { fontSize: 11, color: '#A794D1' },
  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#EDE4FA',
  },
  navItem: { alignItems: 'center', paddingVertical: 4, paddingHorizontal: 8 },
  navLabel: { fontSize: 11, color: '#B3A6D9', marginTop: 4, fontWeight: '500' },
  navLabelActive: { color: '#8B6FD1', fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '85%' },
  modalTitle: { fontSize: 16, fontWeight: '700', color: '#3A2E5C', marginBottom: 4 },
  modalDateInfo: { fontSize: 12, color: '#A794D1', marginBottom: 16, textTransform: 'capitalize' },
  modalInput: { backgroundColor: '#F3EBFF', borderRadius: 12, padding: 14, marginBottom: 12, fontSize: 14 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#3A2E5C', marginBottom: 8 },
  categoryChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  categoryChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1.5 },
  categoryChipText: { fontSize: 11, fontWeight: '700' },
  priorityToggleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  checkboxSmall: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#C6B8E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSmallActive: { backgroundColor: '#E05C5C', borderColor: '#E05C5C' },
  priorityToggleText: { fontSize: 13, color: '#3A2E5C' },
  modalButtonRow: { flexDirection: 'row', gap: 12, marginTop: 8 },
  modalCancelButton: { flex: 1, padding: 14, borderRadius: 12, backgroundColor: '#EDE4FA', alignItems: 'center' },
  modalCancelText: { color: '#8B6FD1', fontWeight: '600' },
  modalSaveButton: { flex: 1, padding: 14, borderRadius: 12, backgroundColor: '#8B6FD1', alignItems: 'center' },
  modalSaveText: { color: '#fff', fontWeight: '600' },
  modalDeleteButton: { marginTop: 14, alignItems: 'center' },
  modalDeleteText: { color: '#D9534F', fontWeight: '600', fontSize: 13 },
});