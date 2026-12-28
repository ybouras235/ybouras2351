import React from 'react';
import { Link } from 'react-router-dom';
import { Star, Headphones, Download, Heart, Clock, BookOpen, Lock } from 'lucide-react';
import type { Book } from '../types';
import { useApp } from '../contexts/AppContext';

interface BookCardProps {
  book: Book;
  view?: 'grid' | 'list';
}

export default function BookCard({ book, view = 'grid' }: BookCardProps) {
  const { toggleFavorite, isFavorite, isDownloaded } = useApp();
  const favorite = isFavorite(book.id);
  const downloaded = isDownloaded(book.id);

  const handleFavorite = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleFavorite(book.id);
  };

  if (view === 'list') {
    return (
      <Link to={`/book/${book.id}`} className="block">
        <div className="flex gap-3 bg-white dark:bg-gray-800 rounded-2xl p-3 shadow-sm hover:shadow-md transition-all duration-200 border border-gray-100 dark:border-gray-700">
          <div className="relative flex-shrink-0">
            <img
              src={book.coverImage}
              alt={book.title}
              className="w-20 h-28 object-cover rounded-xl"
            />
            {book.isPremium && (
              <div className="absolute top-1 left-1 bg-amber-400 rounded-full p-0.5">
                <Lock size={10} className="text-white" />
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-semibold text-gray-900 dark:text-white text-sm leading-tight line-clamp-2">
                  {book.title}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{book.author}</p>
              </div>
              <button onClick={handleFavorite} className="flex-shrink-0 p-1">
                <Heart
                  size={16}
                  className={favorite ? 'fill-red-500 text-red-500' : 'text-gray-300'}
                />
              </button>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
              {book.description}
            </p>
            <div className="flex items-center gap-3 mt-2">
              <div className="flex items-center gap-1">
                <Star size={12} className="fill-amber-400 text-amber-400" />
                <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{book.rating}</span>
              </div>
              <div className="flex items-center gap-1 text-gray-400">
                <Clock size={12} />
                <span className="text-xs">{book.readingTime}min</span>
              </div>
              {book.hasAudio && (
                <div className="flex items-center gap-1 text-blue-400">
                  <Headphones size={12} />
                  <span className="text-xs">Audio</span>
                </div>
              )}
              {downloaded && (
                <div className="flex items-center gap-1 text-green-500">
                  <Download size={12} />
                  <span className="text-xs">Téléchargé</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-1 mt-1.5">
              <span className="text-[10px] bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded-full">
                {book.ageRange} ans
              </span>
              <span className="text-[10px] bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 px-2 py-0.5 rounded-full">
                {book.pages} pages
              </span>
            </div>
          </div>
        </div>
      </Link>
    );
  }

  return (
    <Link to={`/book/${book.id}`} className="block">
      <div className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition-all duration-200 border border-gray-100 dark:border-gray-700 hover:-translate-y-0.5">
        <div className="relative">
          <img
            src={book.coverImage}
            alt={book.title}
            className="w-full h-44 object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
          {book.isPremium && (
            <div className="absolute top-2 right-2 bg-amber-400 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
              <Lock size={10} />
              Premium
            </div>
          )}
          {downloaded && (
            <div className="absolute top-2 left-2 bg-green-500 text-white rounded-full p-1">
              <Download size={12} />
            </div>
          )}
          <button
            onClick={handleFavorite}
            className="absolute bottom-2 right-2 bg-white/90 backdrop-blur-sm rounded-full p-1.5 shadow"
          >
            <Heart
              size={16}
              className={favorite ? 'fill-red-500 text-red-500' : 'text-gray-400'}
            />
          </button>
          {book.hasAudio && (
            <div className="absolute bottom-2 left-2 bg-blue-500 text-white rounded-full p-1">
              <Headphones size={12} />
            </div>
          )}
        </div>
        <div className="p-3">
          <h3 className="font-semibold text-gray-900 dark:text-white text-sm leading-tight line-clamp-1">
            {book.title}
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{book.author}</p>
          <div className="flex items-center justify-between mt-2">
            <div className="flex items-center gap-1">
              <Star size={12} className="fill-amber-400 text-amber-400" />
              <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{book.rating}</span>
              <span className="text-xs text-gray-400">({book.reviewCount})</span>
            </div>
            <div className="flex items-center gap-1 text-gray-400 dark:text-gray-500">
              <BookOpen size={12} />
              <span className="text-xs">{book.pages}p</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 mt-2">
            <span className="text-[10px] bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded-full">
              {book.ageRange} ans
            </span>
            <span className="text-[10px] bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 px-2 py-0.5 rounded-full">
              {book.readingTime}min
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
