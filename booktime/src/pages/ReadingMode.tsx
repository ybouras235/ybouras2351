import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, Settings2,
  Sun, Moon, ZoomIn, ZoomOut, List, X
} from 'lucide-react';
import { BOOKS } from '../data/books';
import { useApp } from '../contexts/AppContext';

const FONT_SIZES = {
  xs: 'text-sm',
  sm: 'text-base',
  md: 'text-lg',
  lg: 'text-xl',
  xl: 'text-2xl',
};

const LINE_SPACINGS = {
  compact: 'leading-tight',
  normal: 'leading-relaxed',
  relaxed: 'leading-loose',
  loose: 'leading-[2.5]',
};

export default function ReadingMode() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { updateReadingProgress, getReadingProgress, addBookmark, getBookmarks, removeBookmark, currentProfile } = useApp();

  const book = BOOKS.find(b => b.id === id);
  const savedProgress = getReadingProgress(id || '');
  const [currentPage, setCurrentPage] = useState(savedProgress?.page || 1);
  const [showSettings, setShowSettings] = useState(false);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [fontSize, setFontSize] = useState<'xs' | 'sm' | 'md' | 'lg' | 'xl'>(
    currentProfile?.preferences.fontSize || 'md'
  );
  const [lineSpacing, setLineSpacing] = useState<'compact' | 'normal' | 'relaxed' | 'loose'>(
    currentProfile?.preferences.lineSpacing || 'normal'
  );
  const [fontFamily, setFontFamily] = useState<'classic' | 'modern' | 'dyslexic'>(
    currentProfile?.preferences.fontFamily || 'classic'
  );
  const [isDark, setIsDark] = useState(false);
  const [showControls, setShowControls] = useState(true);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    if (showControls) {
      timer = setTimeout(() => setShowControls(false), 4000);
    }
    return () => clearTimeout(timer);
  }, [showControls, currentPage]);

  useEffect(() => {
    if (book) {
      updateReadingProgress(book.id, currentPage, book.content.length);
    }
  }, [currentPage, book]);

  if (!book) return (
    <div className="flex items-center justify-center h-screen">
      <p className="text-gray-500">Livre introuvable</p>
    </div>
  );

  const page = book.content[currentPage - 1] || book.content[0];
  const totalPages = book.content.length;
  const progress = Math.round((currentPage / totalPages) * 100);
  const bookmarks = getBookmarks(book.id);
  const isBookmarked = bookmarks.some(b => b.pageNumber === currentPage);

  const nextPage = () => {
    if (currentPage < totalPages) setCurrentPage(p => p + 1);
  };

  const prevPage = () => {
    if (currentPage > 1) setCurrentPage(p => p - 1);
  };

  const toggleBookmark = () => {
    if (isBookmarked) {
      const bm = bookmarks.find(b => b.pageNumber === currentPage);
      if (bm) removeBookmark(bm.id);
    } else {
      addBookmark(book.id, currentPage);
    }
  };

  const fontClass = fontFamily === 'dyslexic'
    ? 'font-mono'
    : fontFamily === 'modern'
      ? 'font-sans'
      : 'font-serif';

  const bgClass = isDark ? 'bg-gray-900' : 'bg-amber-50';
  const textClass = isDark ? 'text-gray-100' : 'text-gray-800';

  return (
    <div
      className={`min-h-screen ${bgClass} transition-colors duration-300 relative`}
      onClick={() => setShowControls(prev => !prev)}
    >
      {/* Top bar */}
      <div className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${showControls ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-full'}`}>
        <div className={`${isDark ? 'bg-gray-800/95' : 'bg-white/95'} backdrop-blur-sm px-4 py-3 flex items-center justify-between shadow`}>
          <button onClick={() => navigate(`/book/${book.id}`)} className={`p-1 ${isDark ? 'text-gray-200' : 'text-gray-700'}`}>
            <ArrowLeft size={22} />
          </button>
          <div className="text-center">
            <p className={`text-xs font-medium truncate max-w-40 ${isDark ? 'text-gray-200' : 'text-gray-700'}`}>{book.title}</p>
            <p className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-400'}`}>Page {currentPage} / {totalPages}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={(e) => { e.stopPropagation(); toggleBookmark(); }}>
              {isBookmarked
                ? <BookmarkCheck size={22} className="text-orange-500 fill-orange-500" />
                : <Bookmark size={22} className={isDark ? 'text-gray-300' : 'text-gray-600'} />
              }
            </button>
            <button onClick={(e) => { e.stopPropagation(); setShowBookmarks(p => !p); }}>
              <List size={22} className={isDark ? 'text-gray-300' : 'text-gray-600'} />
            </button>
            <button onClick={(e) => { e.stopPropagation(); setShowSettings(p => !p); }}>
              <Settings2 size={22} className={isDark ? 'text-gray-300' : 'text-gray-600'} />
            </button>
          </div>
        </div>

        {/* Progress bar */}
        <div className={`h-1 ${isDark ? 'bg-gray-700' : 'bg-gray-200'}`}>
          <div
            className="h-1 bg-gradient-to-r from-orange-400 to-red-500 transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Main content */}
      <div className="pt-16 pb-20 px-6 max-w-lg mx-auto">
        {/* Page illustration */}
        {page?.image && (
          <div className="my-6 rounded-2xl overflow-hidden shadow-lg">
            <img
              src={page.image}
              alt={`Illustration page ${currentPage}`}
              className="w-full h-52 object-cover"
            />
          </div>
        )}

        {/* Page number */}
        <p className={`text-center text-xs font-medium mb-4 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
          — {currentPage} —
        </p>

        {/* Text */}
        <p className={`${FONT_SIZES[fontSize]} ${LINE_SPACINGS[lineSpacing]} ${fontClass} ${textClass} transition-all duration-300`}>
          {page?.text}
        </p>
      </div>

      {/* Bottom navigation */}
      <div className={`fixed bottom-0 left-0 right-0 z-50 transition-all duration-300 ${showControls ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-full'}`}>
        <div className={`${isDark ? 'bg-gray-800/95' : 'bg-white/95'} backdrop-blur-sm px-6 py-4 flex items-center justify-between shadow-lg`}>
          <button
            onClick={(e) => { e.stopPropagation(); prevPage(); }}
            disabled={currentPage === 1}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-sm transition-all ${
              currentPage === 1
                ? 'opacity-30 cursor-not-allowed'
                : isDark ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-700'
            }`}
          >
            <ArrowLeft size={16} /> Précédent
          </button>

          <div className="flex items-center gap-1">
            {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
              const pageNum = totalPages <= 7 ? i + 1 : Math.max(1, currentPage - 3) + i;
              const isActive = pageNum === currentPage;
              return (
                <button
                  key={i}
                  onClick={(e) => { e.stopPropagation(); if (pageNum <= totalPages) setCurrentPage(pageNum); }}
                  className={`rounded-full transition-all ${
                    isActive ? 'w-6 h-2 bg-orange-500' : `w-2 h-2 ${isDark ? 'bg-gray-600' : 'bg-gray-300'}`
                  }`}
                />
              );
            })}
          </div>

          <button
            onClick={(e) => { e.stopPropagation(); nextPage(); }}
            disabled={currentPage === totalPages}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-sm transition-all ${
              currentPage === totalPages
                ? 'opacity-30 cursor-not-allowed'
                : 'bg-orange-500 text-white'
            }`}
          >
            Suivant <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {/* Settings panel */}
      {showSettings && (
        <div
          className="fixed inset-0 z-50 flex items-end"
          onClick={(e) => { e.stopPropagation(); setShowSettings(false); }}
        >
          <div
            className={`w-full max-w-lg mx-auto ${isDark ? 'bg-gray-800' : 'bg-white'} rounded-t-3xl p-6 shadow-2xl animate-slide-up`}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className={`font-bold text-lg ${isDark ? 'text-white' : 'text-gray-900'}`}>Paramètres de lecture</h2>
              <button onClick={() => setShowSettings(false)}>
                <X size={22} className={isDark ? 'text-gray-300' : 'text-gray-600'} />
              </button>
            </div>

            {/* Font size */}
            <div className="mb-5">
              <p className={`text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>Taille du texte</p>
              <div className="flex items-center gap-3">
                <ZoomOut size={16} className={isDark ? 'text-gray-400' : 'text-gray-500'} />
                <div className="flex gap-2 flex-1">
                  {(['xs', 'sm', 'md', 'lg', 'xl'] as const).map(size => (
                    <button
                      key={size}
                      onClick={() => setFontSize(size)}
                      className={`flex-1 py-2 rounded-xl text-xs font-medium transition-all ${
                        fontSize === size
                          ? 'bg-orange-500 text-white'
                          : isDark ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {size.toUpperCase()}
                    </button>
                  ))}
                </div>
                <ZoomIn size={20} className={isDark ? 'text-gray-400' : 'text-gray-500'} />
              </div>
            </div>

            {/* Line spacing */}
            <div className="mb-5">
              <p className={`text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>Interligne</p>
              <div className="flex gap-2">
                {(['compact', 'normal', 'relaxed', 'loose'] as const).map(spacing => (
                  <button
                    key={spacing}
                    onClick={() => setLineSpacing(spacing)}
                    className={`flex-1 py-2 rounded-xl text-xs font-medium transition-all ${
                      lineSpacing === spacing
                        ? 'bg-orange-500 text-white'
                        : isDark ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {spacing === 'compact' ? 'Compact' : spacing === 'normal' ? 'Normal' : spacing === 'relaxed' ? 'Aéré' : 'Large'}
                  </button>
                ))}
              </div>
            </div>

            {/* Font family */}
            <div className="mb-5">
              <p className={`text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>Police</p>
              <div className="flex gap-2">
                {[
                  { id: 'classic', label: 'Classique' },
                  { id: 'modern', label: 'Moderne' },
                  { id: 'dyslexic', label: 'Dyslexie' },
                ].map(font => (
                  <button
                    key={font.id}
                    onClick={() => setFontFamily(font.id as 'classic' | 'modern' | 'dyslexic')}
                    className={`flex-1 py-2 rounded-xl text-xs font-medium transition-all ${
                      fontFamily === font.id
                        ? 'bg-orange-500 text-white'
                        : isDark ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {font.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Theme */}
            <div>
              <p className={`text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>Thème</p>
              <div className="flex gap-2">
                <button
                  onClick={() => setIsDark(false)}
                  className={`flex-1 py-3 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-all ${
                    !isDark ? 'bg-orange-500 text-white' : isDark ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  <Sun size={16} /> Clair
                </button>
                <button
                  onClick={() => setIsDark(true)}
                  className={`flex-1 py-3 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-all ${
                    isDark ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  <Moon size={16} /> Sombre
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bookmarks panel */}
      {showBookmarks && (
        <div
          className="fixed inset-0 z-50 flex items-end"
          onClick={(e) => { e.stopPropagation(); setShowBookmarks(false); }}
        >
          <div
            className={`w-full max-w-lg mx-auto ${isDark ? 'bg-gray-800' : 'bg-white'} rounded-t-3xl p-6 shadow-2xl animate-slide-up max-h-96 overflow-y-auto`}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className={`font-bold text-lg ${isDark ? 'text-white' : 'text-gray-900'}`}>Signets ({bookmarks.length})</h2>
              <button onClick={() => setShowBookmarks(false)}>
                <X size={22} className={isDark ? 'text-gray-300' : 'text-gray-600'} />
              </button>
            </div>
            {bookmarks.length === 0 ? (
              <div className="text-center py-8">
                <Bookmark size={32} className={`mx-auto mb-2 ${isDark ? 'text-gray-600' : 'text-gray-300'}`} />
                <p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                  Aucun signet. Appuyez sur l'icône signet pour en créer un.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {bookmarks.map(bm => (
                  <div
                    key={bm.id}
                    className={`flex items-center justify-between p-3 rounded-xl ${isDark ? 'bg-gray-700' : 'bg-gray-50'}`}
                  >
                    <button
                      onClick={() => { setCurrentPage(bm.pageNumber); setShowBookmarks(false); }}
                      className={`text-sm font-medium ${isDark ? 'text-gray-200' : 'text-gray-800'}`}
                    >
                      Page {bm.pageNumber}
                      <span className={`text-xs ml-2 ${isDark ? 'text-gray-400' : 'text-gray-400'}`}>
                        {new Date(bm.createdAt).toLocaleDateString('fr-FR')}
                      </span>
                    </button>
                    <button onClick={() => removeBookmark(bm.id)}>
                      <X size={16} className="text-red-400" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
