export interface Book {
  id: string;
  title: string;
  author: string;
  description: string;
  coverImage: string;
  category: BookCategory;
  ageRange: AgeRange;
  language: Language;
  availableLanguages: Language[];
  readingTime: number; // minutes
  listeningTime: number; // minutes
  pages: number;
  rating: number;
  reviewCount: number;
  hasAudio: boolean;
  isOfflineAvailable: boolean;
  isDownloaded: boolean;
  isFavorite: boolean;
  tags: string[];
  content: BookPage[];
  publishedYear: number;
  isClassic: boolean;
  isPremium: boolean;
  lastReadPage?: number;
  completionPercentage?: number;
}

export interface BookPage {
  pageNumber: number;
  text: string;
  image?: string;
  audioTimestamp?: number; // seconds into audio track
}

export type BookCategory =
  | 'classic'
  | 'fiction'
  | 'educational'
  | 'bedtime'
  | 'adventure'
  | 'science'
  | 'animals'
  | 'fairy-tale';

export type AgeRange = '2-4' | '2-6' | '4-6' | '4-8' | '6-8' | '6-10' | '8-10' | '8-12' | '10-12' | 'all';

export type Language = 'fr' | 'en' | 'es' | 'ar' | 'de';

export interface UserProfile {
  id: string;
  name: string;
  avatar: string;
  type: 'parent' | 'child';
  age?: number;
  ageRange?: AgeRange;
  favoriteBooks: string[];
  readingHistory: ReadingHistoryEntry[];
  bookmarks: Bookmark[];
  preferences: UserPreferences;
  createdAt: Date;
}

export interface ReadingHistoryEntry {
  bookId: string;
  lastReadAt: Date;
  currentPage: number;
  completionPercentage: number;
  mode: 'reading' | 'listening';
}

export interface Bookmark {
  id: string;
  bookId: string;
  pageNumber: number;
  createdAt: Date;
  note?: string;
}

export interface UserPreferences {
  fontSize: FontSize;
  fontFamily: FontFamily;
  theme: 'light' | 'dark' | 'auto';
  language: Language;
  contentLanguage: Language;
  audioSpeed: AudioSpeed;
  lineSpacing: LineSpacing;
  notifications: NotificationSettings;
  sleepTimer?: number; // minutes
}

export type FontSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type FontFamily = 'classic' | 'dyslexic' | 'modern';
export type AudioSpeed = 0.75 | 1 | 1.25 | 1.5;
export type LineSpacing = 'compact' | 'normal' | 'relaxed' | 'loose';

export interface NotificationSettings {
  dailyReminder: boolean;
  newContent: boolean;
  readingProgress: boolean;
  reminderTime?: string; // HH:MM
}

export interface ParentalControls {
  enabled: boolean;
  pin: string;
  allowedAgeRanges: AgeRange[];
  screenTimeLimit?: number; // minutes per day
  contentRestrictions: BookCategory[];
  allowedProfiles: string[];
}

export interface Review {
  id: string;
  bookId: string;
  userId: string;
  userName: string;
  rating: number;
  comment?: string;
  createdAt: Date;
  helpful: number;
}

export interface SearchFilters {
  query: string;
  category?: BookCategory;
  ageRange?: AgeRange;
  language?: Language;
  hasAudio?: boolean;
  isOffline?: boolean;
  sortBy: SortOption;
}

export type SortOption = 'title' | 'rating' | 'newest' | 'popular' | 'reading-time';

export interface AppState {
  currentProfile: UserProfile | null;
  profiles: UserProfile[];
  darkMode: boolean;
  isOffline: boolean;
  parentalControls: ParentalControls;
}
