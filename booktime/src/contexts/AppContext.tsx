import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { UserProfile, UserPreferences, ParentalControls, Bookmark } from '../types';

interface AppContextType {
  // Theme
  darkMode: boolean;
  toggleDarkMode: () => void;

  // Profiles
  profiles: UserProfile[];
  currentProfile: UserProfile | null;
  setCurrentProfile: (profile: UserProfile) => void;
  addProfile: (profile: Omit<UserProfile, 'id' | 'createdAt'>) => void;
  updateProfile: (id: string, updates: Partial<UserProfile>) => void;
  deleteProfile: (id: string) => void;

  // Favorites
  toggleFavorite: (bookId: string) => void;
  isFavorite: (bookId: string) => boolean;

  // Reading History
  updateReadingProgress: (bookId: string, page: number, totalPages: number) => void;
  getReadingProgress: (bookId: string) => { page: number; percentage: number } | null;

  // Bookmarks
  addBookmark: (bookId: string, page: number, note?: string) => void;
  removeBookmark: (bookmarkId: string) => void;
  getBookmarks: (bookId: string) => Bookmark[];

  // Preferences
  updatePreferences: (updates: Partial<UserPreferences>) => void;

  // Parental Controls
  parentalControls: ParentalControls;
  updateParentalControls: (updates: Partial<ParentalControls>) => void;

  // Downloads
  downloadedBooks: string[];
  toggleDownload: (bookId: string) => void;
  isDownloaded: (bookId: string) => boolean;

  // Search history
  searchHistory: string[];
  addToSearchHistory: (query: string) => void;
  clearSearchHistory: () => void;

  // Notifications
  isOffline: boolean;
}

const defaultPreferences: UserPreferences = {
  fontSize: 'md',
  fontFamily: 'classic',
  theme: 'light',
  language: 'fr',
  contentLanguage: 'fr',
  audioSpeed: 1,
  lineSpacing: 'normal',
  notifications: {
    dailyReminder: true,
    newContent: true,
    readingProgress: false,
    reminderTime: '19:00',
  },
};

const defaultParentalControls: ParentalControls = {
  enabled: false,
  pin: '1234',
  allowedAgeRanges: ['2-4', '4-6', '6-8', '8-10', '10-12', 'all'],
  contentRestrictions: [],
  allowedProfiles: [],
};

const defaultProfiles: UserProfile[] = [
  {
    id: 'parent-1',
    name: 'Parent',
    avatar: '👨‍👩‍👧',
    type: 'parent',
    favoriteBooks: ['2', '4', '12'],
    readingHistory: [
      {
        bookId: '1',
        lastReadAt: new Date('2024-01-15'),
        currentPage: 3,
        completionPercentage: 60,
        mode: 'reading',
      },
      {
        bookId: '5',
        lastReadAt: new Date('2024-01-14'),
        currentPage: 2,
        completionPercentage: 66,
        mode: 'listening',
      },
    ],
    bookmarks: [],
    preferences: defaultPreferences,
    createdAt: new Date('2024-01-01'),
  },
  {
    id: 'child-1',
    name: 'Emma',
    avatar: '👧',
    type: 'child',
    age: 7,
    ageRange: '6-8',
    favoriteBooks: ['1', '3'],
    readingHistory: [
      {
        bookId: '3',
        lastReadAt: new Date('2024-01-15'),
        currentPage: 2,
        completionPercentage: 66,
        mode: 'reading',
      },
    ],
    bookmarks: [],
    preferences: {
      ...defaultPreferences,
      fontSize: 'lg',
    },
    createdAt: new Date('2024-01-01'),
  },
];

const AppContext = createContext<AppContextType | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [darkMode, setDarkMode] = useState(false);
  const [profiles, setProfiles] = useState<UserProfile[]>(defaultProfiles);
  const [currentProfile, setCurrentProfileState] = useState<UserProfile | null>(defaultProfiles[0]);
  const [parentalControls, setParentalControls] = useState<ParentalControls>(defaultParentalControls);
  const [downloadedBooks, setDownloadedBooks] = useState<string[]>(['1', '5', '8']);
  const [searchHistory, setSearchHistory] = useState<string[]>(['Cendrillon', 'dinosaures', 'animaux']);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const toggleDarkMode = useCallback(() => setDarkMode(prev => !prev), []);

  const setCurrentProfile = useCallback((profile: UserProfile) => {
    setCurrentProfileState(profile);
  }, []);

  const addProfile = useCallback((profileData: Omit<UserProfile, 'id' | 'createdAt'>) => {
    const newProfile: UserProfile = {
      ...profileData,
      id: `profile-${Date.now()}`,
      createdAt: new Date(),
    };
    setProfiles(prev => [...prev, newProfile]);
  }, []);

  const updateProfile = useCallback((id: string, updates: Partial<UserProfile>) => {
    setProfiles(prev => prev.map(p => p.id === id ? { ...p, ...updates } : p));
    setCurrentProfileState(prev => prev?.id === id ? { ...prev, ...updates } : prev);
  }, []);

  const deleteProfile = useCallback((id: string) => {
    setProfiles(prev => prev.filter(p => p.id !== id));
    setCurrentProfileState(prev => prev?.id === id ? profiles[0] : prev);
  }, [profiles]);

  const toggleFavorite = useCallback((bookId: string) => {
    if (!currentProfile) return;
    const isFav = currentProfile.favoriteBooks.includes(bookId);
    const updatedFavorites = isFav
      ? currentProfile.favoriteBooks.filter(id => id !== bookId)
      : [...currentProfile.favoriteBooks, bookId];
    updateProfile(currentProfile.id, { favoriteBooks: updatedFavorites });
  }, [currentProfile, updateProfile]);

  const isFavorite = useCallback((bookId: string) => {
    return currentProfile?.favoriteBooks.includes(bookId) ?? false;
  }, [currentProfile]);

  const updateReadingProgress = useCallback((bookId: string, page: number, totalPages: number) => {
    if (!currentProfile) return;
    const percentage = Math.round((page / totalPages) * 100);
    const existingEntry = currentProfile.readingHistory.find(h => h.bookId === bookId);
    const updatedHistory = existingEntry
      ? currentProfile.readingHistory.map(h =>
          h.bookId === bookId
            ? { ...h, currentPage: page, completionPercentage: percentage, lastReadAt: new Date() }
            : h
        )
      : [...currentProfile.readingHistory, {
          bookId,
          lastReadAt: new Date(),
          currentPage: page,
          completionPercentage: percentage,
          mode: 'reading' as const,
        }];
    updateProfile(currentProfile.id, { readingHistory: updatedHistory });
  }, [currentProfile, updateProfile]);

  const getReadingProgress = useCallback((bookId: string) => {
    const entry = currentProfile?.readingHistory.find(h => h.bookId === bookId);
    if (!entry) return null;
    return { page: entry.currentPage, percentage: entry.completionPercentage };
  }, [currentProfile]);

  const addBookmark = useCallback((bookId: string, page: number, note?: string) => {
    if (!currentProfile) return;
    const bookmark: Bookmark = {
      id: `bm-${Date.now()}`,
      bookId,
      pageNumber: page,
      createdAt: new Date(),
      note,
    };
    updateProfile(currentProfile.id, {
      bookmarks: [...currentProfile.bookmarks, bookmark],
    });
  }, [currentProfile, updateProfile]);

  const removeBookmark = useCallback((bookmarkId: string) => {
    if (!currentProfile) return;
    updateProfile(currentProfile.id, {
      bookmarks: currentProfile.bookmarks.filter(b => b.id !== bookmarkId),
    });
  }, [currentProfile, updateProfile]);

  const getBookmarks = useCallback((bookId: string): Bookmark[] => {
    return currentProfile?.bookmarks.filter(b => b.bookId === bookId) ?? [];
  }, [currentProfile]);

  const updatePreferences = useCallback((updates: Partial<UserPreferences>) => {
    if (!currentProfile) return;
    updateProfile(currentProfile.id, {
      preferences: { ...currentProfile.preferences, ...updates },
    });
  }, [currentProfile, updateProfile]);

  const updateParentalControls = useCallback((updates: Partial<ParentalControls>) => {
    setParentalControls(prev => ({ ...prev, ...updates }));
  }, []);

  const toggleDownload = useCallback((bookId: string) => {
    setDownloadedBooks(prev =>
      prev.includes(bookId) ? prev.filter(id => id !== bookId) : [...prev, bookId]
    );
  }, []);

  const isDownloaded = useCallback((bookId: string) => downloadedBooks.includes(bookId), [downloadedBooks]);

  const addToSearchHistory = useCallback((query: string) => {
    if (!query.trim()) return;
    setSearchHistory(prev => {
      const filtered = prev.filter(q => q !== query);
      return [query, ...filtered].slice(0, 10);
    });
  }, []);

  const clearSearchHistory = useCallback(() => setSearchHistory([]), []);

  return (
    <AppContext.Provider value={{
      darkMode, toggleDarkMode,
      profiles, currentProfile, setCurrentProfile, addProfile, updateProfile, deleteProfile,
      toggleFavorite, isFavorite,
      updateReadingProgress, getReadingProgress,
      addBookmark, removeBookmark, getBookmarks,
      updatePreferences,
      parentalControls, updateParentalControls,
      downloadedBooks, toggleDownload, isDownloaded,
      searchHistory, addToSearchHistory, clearSearchHistory,
      isOffline,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
