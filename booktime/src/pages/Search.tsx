import { useState, useMemo } from 'react';
import { Search as SearchIcon, X, SlidersHorizontal, Clock, TrendingUp } from 'lucide-react';
import BookCard from '../components/BookCard';
import { BOOKS, CATEGORIES, AGE_RANGES } from '../data/books';
import { useApp } from '../contexts/AppContext';
import type { BookCategory, AgeRange, SortOption } from '../types';

export default function Search() {
  const { searchHistory, addToSearchHistory, clearSearchHistory } = useApp();
  const [query, setQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<BookCategory | null>(null);
  const [selectedAge, setSelectedAge] = useState<AgeRange | null>(null);
  const [hasAudioFilter, setHasAudioFilter] = useState(false);
  const [offlineFilter, setOfflineFilter] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('rating');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const filtered = useMemo(() => {
    let results = [...BOOKS];

    if (query.trim()) {
      const q = query.toLowerCase();
      results = results.filter(b =>
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.tags.some(t => t.toLowerCase().includes(q)) ||
        b.description.toLowerCase().includes(q)
      );
    }

    if (selectedCategory) results = results.filter(b => b.category === selectedCategory);
    if (selectedAge) results = results.filter(b => b.ageRange === selectedAge);
    if (hasAudioFilter) results = results.filter(b => b.hasAudio);
    if (offlineFilter) results = results.filter(b => b.isOfflineAvailable);

    results.sort((a, b) => {
      switch (sortBy) {
        case 'title': return a.title.localeCompare(b.title);
        case 'rating': return b.rating - a.rating;
        case 'newest': return b.publishedYear - a.publishedYear;
        case 'popular': return b.reviewCount - a.reviewCount;
        case 'reading-time': return a.readingTime - b.readingTime;
        default: return 0;
      }
    });

    return results;
  }, [query, selectedCategory, selectedAge, hasAudioFilter, offlineFilter, sortBy]);

  const handleSearch = (q: string) => {
    setQuery(q);
    if (q.trim()) addToSearchHistory(q.trim());
  };

  const hasActiveFilters = selectedCategory || selectedAge || hasAudioFilter || offlineFilter;
  const activeFilterCount = [selectedCategory, selectedAge, hasAudioFilter, offlineFilter].filter(Boolean).length;

  return (
    <div className="px-4 pt-4 pb-6">
      {/* Search bar */}
      <div className="flex gap-2 mb-4">
        <div className="flex-1 relative">
          <SearchIcon size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSearch(query)}
            placeholder="Rechercher un livre, auteur, thème..."
            className="w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl pl-10 pr-10 py-3 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
            >
              <X size={16} />
            </button>
          )}
        </div>
        <button
          onClick={() => setShowFilters(p => !p)}
          className={`relative flex items-center justify-center w-12 h-12 rounded-2xl border transition-all ${
            showFilters || hasActiveFilters
              ? 'bg-orange-500 border-orange-500 text-white'
              : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400'
          }`}
        >
          <SlidersHorizontal size={18} />
          {activeFilterCount > 0 && (
            <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Filters panel */}
      {showFilters && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 mb-4 shadow-sm border border-gray-100 dark:border-gray-700 animate-slide-up">
          {/* Categories */}
          <div className="mb-4">
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">Catégorie</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(prev => prev === cat.id ? null : cat.id as BookCategory)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                    selectedCategory === cat.id
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
                  }`}
                >
                  {cat.emoji} {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Age range */}
          <div className="mb-4">
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">Tranche d'âge</p>
            <div className="flex flex-wrap gap-2">
              {AGE_RANGES.map(age => (
                <button
                  key={age.id}
                  onClick={() => setSelectedAge(prev => prev === age.id ? null : age.id as AgeRange)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                    selectedAge === age.id
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
                  }`}
                >
                  {age.label}
                </button>
              ))}
            </div>
          </div>

          {/* Extra filters */}
          <div className="flex gap-2 mb-4">
            <button
              onClick={() => setHasAudioFilter(p => !p)}
              className={`flex-1 py-2 rounded-xl text-xs font-medium transition-all ${
                hasAudioFilter ? 'bg-blue-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
              }`}
            >
              🎧 Audio disponible
            </button>
            <button
              onClick={() => setOfflineFilter(p => !p)}
              className={`flex-1 py-2 rounded-xl text-xs font-medium transition-all ${
                offlineFilter ? 'bg-green-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
              }`}
            >
              📥 Hors ligne
            </button>
          </div>

          {/* Sort */}
          <div className="mb-3">
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">Trier par</p>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'rating', label: '⭐ Note' },
                { id: 'title', label: '🔤 Titre' },
                { id: 'newest', label: '🆕 Récent' },
                { id: 'popular', label: '🔥 Populaire' },
                { id: 'reading-time', label: '⏱️ Durée' },
              ].map(opt => (
                <button
                  key={opt.id}
                  onClick={() => setSortBy(opt.id as SortOption)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                    sortBy === opt.id
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {hasActiveFilters && (
            <button
              onClick={() => { setSelectedCategory(null); setSelectedAge(null); setHasAudioFilter(false); setOfflineFilter(false); }}
              className="text-red-500 text-xs font-medium"
            >
              Effacer les filtres
            </button>
          )}
        </div>
      )}

      {/* Search history (when no query) */}
      {!query && searchHistory.length > 0 && (
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
              <Clock size={14} /> Recherches récentes
            </h3>
            <button onClick={clearSearchHistory} className="text-xs text-red-400">Effacer</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {searchHistory.map(q => (
              <button
                key={q}
                onClick={() => setQuery(q)}
                className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-full px-3 py-1.5 text-xs text-gray-600 dark:text-gray-400 flex items-center gap-1"
              >
                <Clock size={12} /> {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Popular searches */}
      {!query && (
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5 mb-2">
            <TrendingUp size={14} /> Tendances
          </h3>
          <div className="flex flex-wrap gap-2">
            {['Cendrillon', 'Animaux', 'Espace', 'Aventure', 'Nuit', 'Dinosaures'].map(term => (
              <button
                key={term}
                onClick={() => setQuery(term)}
                className="bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 rounded-full px-3 py-1.5 text-xs font-medium"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      {query && (
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {filtered.length} résultat{filtered.length !== 1 ? 's' : ''} pour "{query}"
          </p>
          <div className="flex gap-1.5">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg transition-all ${viewMode === 'grid' ? 'bg-orange-500 text-white' : 'text-gray-400 dark:text-gray-500'}`}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
                <rect x="0" y="0" width="6" height="6" rx="1" />
                <rect x="8" y="0" width="6" height="6" rx="1" />
                <rect x="0" y="8" width="6" height="6" rx="1" />
                <rect x="8" y="8" width="6" height="6" rx="1" />
              </svg>
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-lg transition-all ${viewMode === 'list' ? 'bg-orange-500 text-white' : 'text-gray-400 dark:text-gray-500'}`}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
                <rect x="0" y="0" width="14" height="3" rx="1" />
                <rect x="0" y="5" width="14" height="3" rx="1" />
                <rect x="0" y="11" width="14" height="3" rx="1" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {query && filtered.length === 0 && (
        <div className="text-center py-16">
          <SearchIcon size={48} className="text-gray-200 dark:text-gray-700 mx-auto mb-3" />
          <p className="text-gray-500 dark:text-gray-400 font-medium">Aucun résultat</p>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-1">Essayez un autre terme ou catégorie</p>
        </div>
      )}

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-2 gap-3">
          {(query ? filtered : BOOKS).map(book => (
            <BookCard key={book.id} book={book} view="grid" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {(query ? filtered : BOOKS).map(book => (
            <BookCard key={book.id} book={book} view="list" />
          ))}
        </div>
      )}
    </div>
  );
}
