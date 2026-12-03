import { useState, useEffect, useCallback } from 'react';
import { View, Modal } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import CustomSplashScreen from './components/CustomSplashScreen';
import LoginScreen from './components/LoginScreen';
import RegisterScreen from './components/RegisterScreen';
import ForgotPasswordScreen from './components/ForgotPasswordScreen';
import HomeScreen from './components/HomeScreen';
import NotesScreen from './components/NotesScreen';
import TasksScreen from './components/TasksScreen';
import CalendarScreen from './components/CalendarScreen';
import DailyReviewScreen from './components/DailyReviewScreen';
import SettingsScreen from './components/SettingsScreen';
import CreateTaskScreen from './components/CreateTaskScreen';
import { supabase } from './lib/supabase';
import ChatScreen from './components/ChatScreen';
import HabitsScreen from './components/HabitsScreen';
import HabitsDetailScreen from './components/HabitsDetailScreen';
import CreateHabitsScreen from './components/CreateHabitsScreen';
import { SettingsProvider } from './lib/settings';
import { PremiumProvider } from './lib/premium';
import PremiumGate from './components/ui/PremiumGate';
import NotificationSettingsScreen from './components/settings/NotificationSettingsScreen';
import AppearanceSettingsScreen from './components/settings/AppearanceSettingsScreen';
import LanguageSettingsScreen from './components/settings/LanguageSettingsScreen';
import HelpCenterScreen from './components/settings/HelpCenterScreen';
import AboutScreen from './components/settings/AboutScreen';
import SubscriptionScreen from './components/settings/SubscriptionScreen';
import ProjectsScreen from './components/ProjectsScreen';
import ProjectDetailScreen from './components/ProjectDetailScreen';
import MindMapScreen from './components/MindMapScreen';
import KnowledgeGraphScreen from './components/KnowledgeGraphScreen';
import ExportDataScreen from './components/ExportDataScreen';
import TranscriptsScreen from './components/TranscriptsScreen';
import WeeklyInsightsScreen from './components/WeeklyInsightsScreen';
import TimelineScreen from './components/TimelineScreen';
import BookmarksScreen from './components/BookmarksScreen';
import NotificationsScreen from './components/NotificationsScreen';
import AISearchScreen from './components/AISearchScreen';
import AIInsightsScreen from './components/AIInsightsScreen';

SplashScreen.preventAutoHideAsync();

export default function App() {
  const [appReady, setAppReady] = useState(false);
  const [showCustomSplash, setShowCustomSplash] = useState(true);
  const [currentScreen, setCurrentScreen] = useState('login');
  const [session, setSession] = useState(null);
  // true setelah kode OTP lupa-password benar: paksa tampil layar "kata sandi baru"
  const [recovering, setRecovering] = useState(false);
  const [activeTab, setActiveTab] = useState('Home');

  // Habit yang sedang dibuka di HabitsDetailScreen
  const [selectedHabitId, setSelectedHabitId] = useState(null);

  // Project yang sedang dibuka di ProjectDetailScreen
  const [selectedProjectId, setSelectedProjectId] = useState(null);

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
      if (_event === 'PASSWORD_RECOVERY') setRecovering(true);
      setSession(session);
      if (session) {
        setCurrentScreen('login');
      } else {
        setActiveTab('Home');
        setRecovering(false);
      }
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
    if (params?.projectId) setSelectedProjectId(params.projectId);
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

    if (activeTab === 'DailyReview') {
      return (
        <PremiumGate
          fullScreen
          feature="Daily Review"
          onBack={() => handleNavigate('Home')}
          onNavigate={handleNavigate}
        >
          <DailyReviewScreen
            key={`review-${refreshSignal}`}
            onBack={() => handleNavigate('Home')}
            onNavigate={handleNavigate}
          />
        </PremiumGate>
      );
    }

    if (activeTab === 'Settings') {
      return <SettingsScreen onNavigate={handleNavigate} activeTab={activeTab} />;
    }

    // Sub-halaman Pengaturan (dibuka dari SettingsScreen lewat onNavigate)
    if (activeTab === 'SettingsNotifications') {
      return <NotificationSettingsScreen onBack={() => handleNavigate('Settings')} onNavigate={handleNavigate} />;
    }

    if (activeTab === 'SettingsAppearance') {
      return <AppearanceSettingsScreen onBack={() => handleNavigate('Settings')} onNavigate={handleNavigate} />;
    }

    if (activeTab === 'SettingsLanguage') {
      return <LanguageSettingsScreen onBack={() => handleNavigate('Settings')} onNavigate={handleNavigate} />;
    }

    if (activeTab === 'SettingsSubscription') {
      return <SubscriptionScreen onBack={() => handleNavigate('Settings')} onNavigate={handleNavigate} />;
    }

    if (activeTab === 'SettingsHelp') {
      return <HelpCenterScreen onBack={() => handleNavigate('Settings')} onNavigate={handleNavigate} />;
    }

    if (activeTab === 'SettingsAbout') {
      return <AboutScreen onBack={() => handleNavigate('Settings')} onNavigate={handleNavigate} />;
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

    if (activeTab === 'Projects') {
      return <ProjectsScreen onNavigate={handleNavigate} />;
    }

    if (activeTab === 'ProjectDetail') {
      return <ProjectDetailScreen projectId={selectedProjectId} onNavigate={handleNavigate} />;
    }

    if (activeTab === 'MindMap') {
      return (
        <PremiumGate
          fullScreen
          feature="Mind Map"
          onBack={() => handleNavigate('Home')}
          onNavigate={handleNavigate}
        >
          <MindMapScreen
            onBack={() => handleNavigate('Home')}
            onNavigate={handleNavigate}
          />
        </PremiumGate>
      );
    }

    if (activeTab === 'KnowledgeGraph') {
      return (
        <PremiumGate
          fullScreen
          feature="Knowledge Graph"
          onBack={() => handleNavigate('Home')}
          onNavigate={handleNavigate}
        >
          <KnowledgeGraphScreen
            onBack={() => handleNavigate('Home')}
            onNavigate={handleNavigate}
          />
        </PremiumGate>
      );
    }

    if (activeTab === 'WeeklyInsights') {
      return (
        <PremiumGate
          fullScreen
          feature="Weekly Insights"
          onBack={() => handleNavigate('Home')}
          onNavigate={handleNavigate}
        >
          <WeeklyInsightsScreen
            onBack={() => handleNavigate('Home')}
            onNavigate={handleNavigate}
          />
        </PremiumGate>
      );
    }

    if (activeTab === 'Timeline') {
      return (
        <PremiumGate
          fullScreen
          feature="Timeline"
          onBack={() => handleNavigate('Home')}
          onNavigate={handleNavigate}
        >
          <TimelineScreen
            onBack={() => handleNavigate('Home')}
            onNavigate={handleNavigate}
          />
        </PremiumGate>
      );
    }

    // AI Search: untuk semua pengguna (kuota harian dicek di Worker)
    if (activeTab === 'AISearch') {
      return <AISearchScreen onBack={() => handleNavigate('Home')} onNavigate={handleNavigate} />;
    }

    if (activeTab === 'AIInsights') {
      return (
        <PremiumGate
          fullScreen
          feature="AI Insights"
          onBack={() => handleNavigate('Home')}
          onNavigate={handleNavigate}
        >
          <AIInsightsScreen
            onBack={() => handleNavigate('Home')}
            onNavigate={handleNavigate}
          />
        </PremiumGate>
      );
    }

    // Daftar notifikasi: untuk semua pengguna
    if (activeTab === 'Notifications') {
      return <NotificationsScreen onBack={() => handleNavigate('Home')} onNavigate={handleNavigate} />;
    }

    // Bookmark: fitur untuk semua pengguna (tanpa PremiumGate)
    if (activeTab === 'Bookmarks') {
      return <BookmarksScreen onBack={() => handleNavigate('Home')} onNavigate={handleNavigate} />;
    }

    // Transkrip: TranscriptsScreen sudah membungkus dirinya dengan PremiumGate
    if (activeTab === 'Transcripts') {
      return <TranscriptsScreen onNavigate={handleNavigate} />;
    }

    if (activeTab === 'SettingsExport') {
      return (
        <PremiumGate
          fullScreen
          feature="Export Data"
          onBack={() => handleNavigate('Settings')}
          onNavigate={handleNavigate}
        >
          <ExportDataScreen
            onBack={() => handleNavigate('Settings')}
            onNavigate={handleNavigate}
          />
        </PremiumGate>
      );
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
      <SettingsProvider userId={session?.user?.id}>
      <PremiumProvider userId={session?.user?.id}>
      {showCustomSplash ? (
        <View style={{ flex: 1 }} onLayout={onLayoutRootView}>
          <CustomSplashScreen />
        </View>
      ) : session && recovering ? (
        <ForgotPasswordScreen mode="newPassword" onDone={() => setRecovering(false)} />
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
      ) : currentScreen === 'forgot' ? (
        <ForgotPasswordScreen onBack={() => setCurrentScreen('login')} />
      ) : (
        <LoginScreen
          onNavigateToRegister={() => setCurrentScreen('register')}
          onNavigateToForgot={() => setCurrentScreen('forgot')}
        />
      )}
      </PremiumProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}