import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Flame, Star, Moon, BookOpen, Headphones } from 'lucide-react';
import BookCard from '../components/BookCard';
import { BOOKS, CATEGORIES } from '../data/books';
import { useApp } from '../contexts/AppContext';
import type { BookCategory } from '../types';

export default function Home() {
  const { currentProfile } = useApp();
  const [selectedCategory, setSelectedCategory] = useState<BookCategory | null>(null);

  const filteredBooks = selectedCategory
    ? BOOKS.filter(b => b.category === selectedCategory)
    : BOOKS;

  const featuredBooks = BOOKS.filter(b => b.rating >= 4.8).slice(0, 5);
  const classicBooks = BOOKS.filter(b => b.isClassic).slice(0, 4);
  const bedtimeBooks = BOOKS.filter(b => b.category === 'bedtime');
  const recentBooks = currentProfile?.readingHistory
    .slice(0, 4)
    .map(h => BOOKS.find(b => b.id === h.bookId))
    .filter(Boolean) as typeof BOOKS;

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Bonjour';
    if (hour < 18) return 'Bon après-midi';
    return 'Bonsoir';
  };

  return (
    <div className="animate-fade-in">
      {/* Hero section */}
      <div className="bg-gradient-to-br from-orange-400 via-red-400 to-pink-500 px-4 pt-6 pb-10 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-4 right-8 text-6xl">📚</div>
          <div className="absolute bottom-4 left-8 text-5xl">✨</div>
          <div className="absolute top-12 left-20 text-4xl">🌟</div>
        </div>
        <div className="relative">
          <p className="text-white/80 text-sm font-medium">
            {getGreeting()}, {currentProfile?.name || 'ami lecteur'} 👋
          </p>
          <h1 className="text-white text-2xl font-bold mt-1">
            Quelle histoire<br />aujourd'hui ?
          </h1>
          <div className="flex gap-3 mt-4">
            <div className="bg-white/20 backdrop-blur-sm rounded-2xl p-3 flex-1 text-center">
              <BookOpen size={20} className="text-white mx-auto mb-1" />
              <p className="text-white text-xs font-medium">Lecture</p>
              <p className="text-white/70 text-[10px]">{BOOKS.length} livres</p>
            </div>
            <div className="bg-white/20 backdrop-blur-sm rounded-2xl p-3 flex-1 text-center">
              <Headphones size={20} className="text-white mx-auto mb-1" />
              <p className="text-white text-xs font-medium">Audio</p>
              <p className="text-white/70 text-[10px]">{BOOKS.filter(b => b.hasAudio).length} narrations</p>
            </div>
            <div className="bg-white/20 backdrop-blur-sm rounded-2xl p-3 flex-1 text-center">
              <Moon size={20} className="text-white mx-auto mb-1" />
              <p className="text-white text-xs font-medium">Sommeil</p>
              <p className="text-white/70 text-[10px]">Histoires du soir</p>
            </div>
          </div>
        </div>
      </div>

      <div className="-mt-5 px-4 space-y-6">
        {/* Continue reading */}
        {recentBooks.length > 0 && (
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
            <h2 className="font-bold text-gray-900 dark:text-white text-base mb-3 flex items-center gap-2">
              <BookOpen size={18} className="text-orange-500" />
              Continuer la lecture
            </h2>
            {recentBooks.slice(0, 1).map(book => {
              const progress = currentProfile?.readingHistory.find(h => h.bookId === book.id);
              return (
                <Link key={book.id} to={`/read/${book.id}`} className="flex gap-3 items-center">
                  <img src={book.coverImage} alt={book.title} className="w-14 h-20 object-cover rounded-xl flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-gray-900 dark:text-white text-sm line-clamp-1">{book.title}</h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{book.author}</p>
                    <div className="mt-2">
                      <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                        <span>Page {progress?.currentPage}</span>
                        <span>{progress?.completionPercentage}%</span>
                      </div>
                      <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
                        <div
                          className="bg-gradient-to-r from-orange-400 to-red-500 h-1.5 rounded-full transition-all"
                          style={{ width: `${progress?.completionPercentage}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="bg-orange-500 rounded-xl px-3 py-2 text-white text-xs font-medium flex-shrink-0">
                    Reprendre
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {/* Categories */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold text-gray-900 dark:text-white text-base">Catégories</h2>
            <button
              onClick={() => setSelectedCategory(null)}
              className="text-orange-500 text-xs font-medium"
            >
              {selectedCategory ? 'Tout voir' : ''}
            </button>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
            <button
              onClick={() => setSelectedCategory(null)}
              className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                !selectedCategory
                  ? 'bg-orange-500 text-white shadow-md'
                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700'
              }`}
            >
              <span>🌟</span>
              <span>Tous</span>
            </button>
            {CATEGORIES.map(cat => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id as BookCategory)}
                className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                  selectedCategory === cat.id
                    ? 'bg-orange-500 text-white shadow-md'
                    : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700'
                }`}
              >
                <span>{cat.emoji}</span>
                <span className="whitespace-nowrap">{cat.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Filtered books or sections */}
        {selectedCategory ? (
          <div>
            <h2 className="font-bold text-gray-900 dark:text-white text-base mb-3">
              {CATEGORIES.find(c => c.id === selectedCategory)?.label}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {filteredBooks.map(book => (
                <BookCard key={book.id} book={book} view="grid" />
              ))}
            </div>
            {filteredBooks.length === 0 && (
              <div className="text-center py-10 text-gray-400">
                <p>Aucun livre dans cette catégorie</p>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Featured */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-gray-900 dark:text-white text-base flex items-center gap-2">
                  <Flame size={18} className="text-orange-500" />
                  Les plus populaires
                </h2>
                <Link to="/search" className="text-orange-500 text-xs font-medium flex items-center gap-1">
                  Voir tout <ChevronRight size={14} />
                </Link>
              </div>
              <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none">
                {featuredBooks.map(book => (
                  <div key={book.id} className="flex-shrink-0 w-36">
                    <BookCard book={book} view="grid" />
                  </div>
                ))}
              </div>
            </div>

            {/* Classics */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-gray-900 dark:text-white text-base flex items-center gap-2">
                  <Star size={18} className="text-amber-500" />
                  Contes Classiques
                </h2>
                <Link to="/search?category=classic" className="text-orange-500 text-xs font-medium flex items-center gap-1">
                  Voir tout <ChevronRight size={14} />
                </Link>
              </div>
              <div className="space-y-3">
                {classicBooks.map(book => (
                  <BookCard key={book.id} book={book} view="list" />
                ))}
              </div>
            </div>

            {/* Bedtime */}
            {bedtimeBooks.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-bold text-gray-900 dark:text-white text-base flex items-center gap-2">
                    <Moon size={18} className="text-indigo-500" />
                    Histoires du Soir
                  </h2>
                </div>
                <div className="space-y-3">
                  {bedtimeBooks.map(book => (
                    <BookCard key={book.id} book={book} view="list" />
                  ))}
                </div>
              </div>
            )}

            {/* All books grid */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-gray-900 dark:text-white text-base">
                  Toute la bibliothèque
                </h2>
                <span className="text-xs text-gray-500 dark:text-gray-400">{BOOKS.length} livres</span>
              </div>
              <div className="grid grid-cols-2 gap-3 pb-4">
                {BOOKS.map(book => (
                  <BookCard key={book.id} book={book} view="grid" />
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
