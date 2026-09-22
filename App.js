import { useState, useEffect, useCallback } from 'react';
import { View, Modal } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import CustomSplashScreen from './components/CustomSplashScreen';
import LoginScreen from './components/LoginScreen';
import RegisterScreen from './components/RegisterScreen';
import HomeScreen from './components/HomeScreen';
import NotesScreen from './components/NotesScreen';
import TasksScreen from './components/TasksScreen';
import CalendarScreen from './components/CalendarScreen';
import SettingsScreen from './components/SettingsScreen';
import CreateTaskScreen from './components/CreateTaskScreen';
import { supabase } from './lib/supabase';
import ChatScreen from './components/ChatScreen';
import HabitsScreen from './components/HabitsScreen';
import HabitsDetailScreen from './components/HabitsDetailScreen';
import CreateHabitsScreen from './components/CreateHabitsScreen';

SplashScreen.preventAutoHideAsync();

export default function App() {
  const [appReady, setAppReady] = useState(false);
  const [showCustomSplash, setShowCustomSplash] = useState(true);
  const [currentScreen, setCurrentScreen] = useState('login');
  const [session, setSession] = useState(null);
  const [activeTab, setActiveTab] = useState('Home');

  // Habit yang sedang dibuka di HabitsDetailScreen
  const [selectedHabitId, setSelectedHabitId] = useState(null);

  // Kontrol overlay CreateTaskScreen (dipanggil dari tombol '+' di Home/Tasks)
  const [showCreateTask, setShowCreateTask] = useState(false);

  // Dipakai sebagai key untuk memaksa HomeScreen/TasksScreen refetch data
  // setelah tugas baru berhasil dibuat, tanpa perlu ubah struktur fetch di masing-masing screen.
  const [refreshSignal, setRefreshSignal] = useState(0);

  useEffect(() => {
    async function prepare() {
      try {
        await new Promise(resolve => setTimeout(resolve, 500));
      } finally {
        setAppReady(true);
      }
    }
    prepare();

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (!session) setActiveTab('Home');
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const onLayoutRootView = useCallback(async () => {
    if (appReady) {
      await SplashScreen.hideAsync();
      setTimeout(() => setShowCustomSplash(false), 2000);
    }
  }, [appReady]);

  function handleOpenCreateTask() {
    setShowCreateTask(true);
  }

  function handleCloseCreateTask() {
    setShowCreateTask(false);
  }

  function handleTaskCreated() {
    // Memaksa remount HomeScreen/TasksScreen supaya fetchData() jalan lagi
    setRefreshSignal((prev) => prev + 1);
  }

  // Navigasi terpusat: dipakai semua screen lewat prop onNavigate.
  // Bisa dipanggil dengan 1 argumen (onNavigate('Tasks')) seperti biasa,
  // atau 2 argumen saat perlu bawa data, misal:
  // onNavigate('HabitsDetail', { habitId: habit.id })
  function handleNavigate(screen, params) {
    if (params?.habitId) setSelectedHabitId(params.habitId);
    setActiveTab(screen);
  }

  if (!appReady) {
    return null;
  }

  function renderMainApp() {
    const userName = session.user.email.split('@')[0];

    if (activeTab === 'Notes') {
      return <NotesScreen onNavigate={handleNavigate} activeTab={activeTab} />;
    }

    if (activeTab === 'Tasks') {
      return (
        <TasksScreen
          key={`tasks-${refreshSignal}`}
          onNavigate={handleNavigate}
          activeTab={activeTab}
          onAddTask={handleOpenCreateTask}
        />
      );
    }

    if (activeTab === 'Calendar') {
      return <CalendarScreen onNavigate={handleNavigate} activeTab={activeTab} userName={userName} />;
    }

    if (activeTab === 'Settings') {
      return <SettingsScreen onNavigate={handleNavigate} activeTab={activeTab} />;
    }

    if (activeTab === 'AIChat') {
      return <ChatScreen onNavigate={handleNavigate} />;
    }

    if (activeTab === 'Habits') {
      return <HabitsScreen onNavigate={handleNavigate} />;
    }

    if (activeTab === 'HabitsDetail') {
      return <HabitsDetailScreen habitId={selectedHabitId} onNavigate={handleNavigate} />;
    }

    if (activeTab === 'CreateHabit') {
  return <CreateHabitsScreen onNavigate={handleNavigate} />;
}

    return (
      <HomeScreen
        key={`home-${refreshSignal}`}
        userName={userName}
        onNavigate={handleNavigate}
        activeTab={activeTab}
        onAddTask={handleOpenCreateTask}
      />
    );
  }

  return (
    <SafeAreaProvider>
      {showCustomSplash ? (
        <View style={{ flex: 1 }} onLayout={onLayoutRootView}>
          <CustomSplashScreen />
        </View>
      ) : session ? (
        <>
          {renderMainApp()}

          <Modal
            visible={showCreateTask}
            animationType="slide"
            presentationStyle="fullScreen"
            onRequestClose={handleCloseCreateTask}
          >
            {/* Render kondisional: CreateTaskScreen unmount total saat modal
                tertutup, supaya form-nya selalu mulai kosong tiap dibuka lagi
                (tidak menyisakan title/subtask/lampiran dari sesi sebelumnya). */}
            {showCreateTask && (
              <CreateTaskScreen
                onClose={handleCloseCreateTask}
                onCreated={handleTaskCreated}
              />
            )}
          </Modal>
        </>
      ) : currentScreen === 'register' ? (
        <RegisterScreen onNavigateToLogin={() => setCurrentScreen('login')} />
      ) : (
        <LoginScreen onNavigateToRegister={() => setCurrentScreen('register')} />
      )}
    </SafeAreaProvider>
  );
}