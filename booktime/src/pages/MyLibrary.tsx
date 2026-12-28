import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Clock, Download, BookOpen, Headphones, Trash2, Calendar } from 'lucide-react';
import BookCard from '../components/BookCard';
import { BOOKS } from '../data/books';
import { useApp } from '../contexts/AppContext';

type Tab = 'favorites' | 'history' | 'downloaded' | 'bookmarks';

export default function MyLibrary() {
  const { currentProfile, downloadedBooks, toggleDownload, removeBookmark } = useApp();
  const [activeTab, setActiveTab] = useState<Tab>('favorites');

  const favoriteBooks = BOOKS.filter(b => currentProfile?.favoriteBooks.includes(b.id));
  const downloadedBooksList = BOOKS.filter(b => downloadedBooks.includes(b.id));
  const historyBooks = (currentProfile?.readingHistory || [])
    .sort((a, b) => new Date(b.lastReadAt).getTime() - new Date(a.lastReadAt).getTime())
    .map(h => ({ history: h, book: BOOKS.find(b => b.id === h.bookId) }))
    .filter(item => item.book);

  const allBookmarks = currentProfile?.bookmarks
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map(bm => ({ bookmark: bm, book: BOOKS.find(b => b.id === bm.bookId) }))
    .filter(item => item.book) || [];

  const tabs: { id: Tab; label: string; icon: React.ReactNode; count: number }[] = [
    { id: 'favorites', label: 'Favoris', icon: <Heart size={16} />, count: favoriteBooks.length },
    { id: 'history', label: 'Historique', icon: <Clock size={16} />, count: historyBooks.length },
    { id: 'downloaded', label: 'Hors ligne', icon: <Download size={16} />, count: downloadedBooksList.length },
    { id: 'bookmarks', label: 'Signets', icon: <BookOpen size={16} />, count: allBookmarks.length },
  ];

  const formatDate = (date: Date | string) => {
    return new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  };

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="bg-gradient-to-br from-purple-500 to-indigo-600 px-4 pt-6 pb-8">
        <h1 className="text-white text-2xl font-bold">Ma Bibliothèque</h1>
        <p className="text-white/70 text-sm mt-1">
          {favoriteBooks.length} favori{favoriteBooks.length !== 1 ? 's' : ''} · {downloadedBooksList.length} téléchargé{downloadedBooksList.length !== 1 ? 's' : ''}
        </p>
      </div>

      {/* Tabs */}
      <div className="-mt-4 mx-4 bg-white dark:bg-gray-800 rounded-2xl shadow-lg overflow-hidden">
        <div className="flex">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex flex-col items-center gap-1 py-3 px-1 text-xs font-medium transition-all ${
                activeTab === tab.id
                  ? 'text-orange-500 border-b-2 border-orange-500'
                  : 'text-gray-400 dark:text-gray-500'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.count > 0 && (
                <span className={`text-[10px] font-bold px-1.5 rounded-full ${
                  activeTab === tab.id ? 'bg-orange-100 text-orange-600' : 'bg-gray-100 dark:bg-gray-700 text-gray-400'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 mt-4 pb-6">
        {/* Favorites tab */}
        {activeTab === 'favorites' && (
          <div>
            {favoriteBooks.length === 0 ? (
              <EmptyState icon={<Heart size={48} className="text-gray-200 dark:text-gray-700" />} title="Aucun favori" desc="Ajoutez des livres à vos favoris en appuyant sur le cœur" />
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {favoriteBooks.map(book => <BookCard key={book.id} book={book} />)}
              </div>
            )}
          </div>
        )}

        {/* History tab */}
        {activeTab === 'history' && (
          <div>
            {historyBooks.length === 0 ? (
              <EmptyState icon={<Clock size={48} className="text-gray-200 dark:text-gray-700" />} title="Aucun historique" desc="Les livres que vous lisez apparaîtront ici" />
            ) : (
              <div className="space-y-3">
                {historyBooks.map(({ history, book }) => book && (
                  <div key={book.id} className="bg-white dark:bg-gray-800 rounded-2xl p-3 shadow-sm border border-gray-100 dark:border-gray-700">
                    <div className="flex gap-3 items-center">
                      <img src={book.coverImage} alt={book.title} className="w-14 h-20 object-cover rounded-xl flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-gray-900 dark:text-white text-sm line-clamp-1">{book.title}</h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">{book.author}</p>
                        <div className="flex items-center gap-1 mt-1 text-xs text-gray-400">
                          <Calendar size={11} />
                          <span>{formatDate(history.lastReadAt)}</span>
                          <span>·</span>
                          {history.mode === 'listening'
                            ? <><Headphones size={11} /> Écoute</>
                            : <><BookOpen size={11} /> Lecture</>
                          }
                        </div>
                        <div className="mt-2">
                          <div className="flex justify-between text-xs text-gray-400 mb-1">
                            <span>Page {history.currentPage} / {book.pages}</span>
                            <span>{history.completionPercentage}%</span>
                          </div>
                          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
                            <div
                              className="bg-gradient-to-r from-orange-400 to-red-500 h-1.5 rounded-full"
                              style={{ width: `${history.completionPercentage}%` }}
                            />
                          </div>
                        </div>
                      </div>
                      <Link
                        to={`/read/${book.id}`}
                        className="flex-shrink-0 bg-orange-500 text-white text-xs font-medium px-3 py-1.5 rounded-xl"
                      >
                        Reprendre
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Downloaded tab */}
        {activeTab === 'downloaded' && (
          <div>
            {downloadedBooksList.length === 0 ? (
              <EmptyState icon={<Download size={48} className="text-gray-200 dark:text-gray-700" />} title="Aucun téléchargement" desc="Téléchargez des livres pour les lire sans connexion" />
            ) : (
              <>
                <p className="text-xs text-gray-400 dark:text-gray-500 mb-3">
                  {downloadedBooksList.length} livre{downloadedBooksList.length !== 1 ? 's' : ''} disponible{downloadedBooksList.length !== 1 ? 's' : ''} hors ligne
                </p>
                <div className="space-y-3">
                  {downloadedBooksList.map(book => (
                    <div key={book.id} className="relative">
                      <BookCard book={book} view="list" />
                      <button
                        onClick={() => toggleDownload(book.id)}
                        className="absolute top-3 right-3 p-1.5 bg-red-50 dark:bg-red-900/20 text-red-400 rounded-xl"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Bookmarks tab */}
        {activeTab === 'bookmarks' && (
          <div>
            {allBookmarks.length === 0 ? (
              <EmptyState icon={<BookOpen size={48} className="text-gray-200 dark:text-gray-700" />} title="Aucun signet" desc="Créez des signets pendant la lecture pour retrouver vos passages préférés" />
            ) : (
              <div className="space-y-3">
                {allBookmarks.map(({ bookmark, book }) => book && (
                  <div key={bookmark.id} className="bg-white dark:bg-gray-800 rounded-2xl p-3 shadow-sm border border-gray-100 dark:border-gray-700">
                    <div className="flex gap-3 items-center">
                      <img src={book.coverImage} alt={book.title} className="w-12 h-16 object-cover rounded-xl flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-gray-900 dark:text-white text-sm line-clamp-1">{book.title}</h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">Page {bookmark.pageNumber}</p>
                        <p className="text-xs text-gray-400 mt-0.5">{formatDate(bookmark.createdAt)}</p>
                        {bookmark.note && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 italic line-clamp-1">{bookmark.note}</p>
                        )}
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Link
                          to={`/read/${book.id}`}
                          className="bg-orange-500 text-white text-xs font-medium px-3 py-1.5 rounded-xl text-center"
                        >
                          Aller à
                        </Link>
                        <button
                          onClick={() => removeBookmark(bookmark.id)}
                          className="text-red-400 text-xs font-medium px-3 py-1.5 rounded-xl text-center border border-red-100 dark:border-red-900/30"
                        >
                          Supprimer
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div className="text-center py-16">
      <div className="flex justify-center mb-3">{icon}</div>
      <p className="font-medium text-gray-500 dark:text-gray-400">{title}</p>
      <p className="text-sm text-gray-400 dark:text-gray-500 mt-1 max-w-56 mx-auto">{desc}</p>
    </div>
  );
}
