import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Heart, Share2, Download, BookOpen, Headphones,
  Star, Clock, FileText, Globe, Tag, ChevronRight, Lock, Check
} from 'lucide-react';
import { BOOKS, CATEGORIES } from '../data/books';
import { useApp } from '../contexts/AppContext';
import StarRating from '../components/StarRating';

const MOCK_REVIEWS = [
  { id: '1', userName: 'Marie L.', rating: 5, comment: 'Magnifique histoire ! Mes enfants adorent l\'écouter avant de dormir.', createdAt: new Date('2024-01-10'), helpful: 12 },
  { id: '2', userName: 'Thomas B.', rating: 4, comment: 'Très belle narration audio, illustrations superbes.', createdAt: new Date('2024-01-08'), helpful: 7 },
  { id: '3', userName: 'Sophie M.', rating: 5, comment: 'Un classique indémodable, parfait pour les enfants de 4 à 8 ans !', createdAt: new Date('2024-01-05'), helpful: 15 },
];

const LANGUAGE_NAMES: Record<string, string> = {
  fr: '🇫🇷 Français',
  en: '🇬🇧 English',
  es: '🇪🇸 Español',
  ar: '🇸🇦 العربية',
  de: '🇩🇪 Deutsch',
};

export default function BookDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toggleFavorite, isFavorite, toggleDownload, isDownloaded, getReadingProgress } = useApp();
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [userRating, setUserRating] = useState(0);

  const book = BOOKS.find(b => b.id === id);
  if (!book) return (
    <div className="flex items-center justify-center h-screen">
      <div className="text-center text-gray-500 dark:text-gray-400">
        <p className="text-lg">Livre introuvable</p>
        <Link to="/" className="text-orange-500 mt-2 block">Retour à l'accueil</Link>
      </div>
    </div>
  );

  const favorite = isFavorite(book.id);
  const downloaded = isDownloaded(book.id);
  const progress = getReadingProgress(book.id);
  const category = CATEGORIES.find(c => c.id === book.category);

  const handleShare = () => setShowShareMenu(prev => !prev);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 animate-fade-in">
      {/* Header image */}
      <div className="relative">
        <img
          src={book.coverImage}
          alt={book.title}
          className="w-full h-64 object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-gray-50 dark:from-gray-900 via-transparent to-black/30" />

        {/* Back button */}
        <button
          onClick={() => navigate(-1)}
          className="absolute top-4 left-4 bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm rounded-full p-2 shadow-lg"
        >
          <ArrowLeft size={20} className="text-gray-800 dark:text-white" />
        </button>

        {/* Action buttons */}
        <div className="absolute top-4 right-4 flex gap-2">
          <button
            onClick={() => toggleFavorite(book.id)}
            className="bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm rounded-full p-2 shadow-lg"
          >
            <Heart size={20} className={favorite ? 'fill-red-500 text-red-500' : 'text-gray-600 dark:text-gray-300'} />
          </button>
          <div className="relative">
            <button
              onClick={handleShare}
              className="bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm rounded-full p-2 shadow-lg"
            >
              <Share2 size={20} className="text-gray-600 dark:text-gray-300" />
            </button>
            {showShareMenu && (
              <div className="absolute right-0 top-12 bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-700 p-3 w-48 z-50">
                {['WhatsApp', 'Email', 'Copier le lien', 'QR Code'].map(option => (
                  <button
                    key={option}
                    onClick={() => setShowShareMenu(false)}
                    className="w-full text-left px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-xl"
                  >
                    {option}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {book.isPremium && (
          <div className="absolute bottom-4 left-4 bg-amber-400 text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1 shadow">
            <Lock size={12} />
            Contenu Premium
          </div>
        )}
      </div>

      <div className="px-4 -mt-6 relative z-10 space-y-4 pb-8">
        {/* Title block */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <img
              src={book.coverImage}
              alt={book.title}
              className="w-20 h-28 object-cover rounded-xl shadow-md flex-shrink-0 -mt-8"
            />
            <div className="flex-1 pt-1">
              <h1 className="text-lg font-bold text-gray-900 dark:text-white leading-tight">
                {book.title}
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{book.author}</p>
              <div className="flex items-center gap-2 mt-2">
                <StarRating rating={book.rating} size={14} />
                <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">{book.rating}</span>
                <span className="text-xs text-gray-400">({book.reviewCount})</span>
              </div>
              {category && (
                <span className={`inline-block text-xs font-medium px-2 py-0.5 rounded-full mt-2 ${category.color}`}>
                  {category.emoji} {category.label}
                </span>
              )}
            </div>
          </div>

          {/* Progress bar if reading */}
          {progress && (
            <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
              <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                <span>Page {progress.page} / {book.pages}</span>
                <span>{progress.percentage}% lu</span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                <div
                  className="bg-gradient-to-r from-orange-400 to-red-500 h-2 rounded-full"
                  style={{ width: `${progress.percentage}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-2">
          {[
            { icon: <FileText size={16} />, value: `${book.pages}`, label: 'Pages', color: 'text-blue-500' },
            { icon: <Clock size={16} />, value: `${book.readingTime}m`, label: 'Lecture', color: 'text-green-500' },
            { icon: <Headphones size={16} />, value: `${book.listeningTime}m`, label: 'Écoute', color: 'text-purple-500' },
            { icon: <Star size={16} />, value: book.rating.toString(), label: 'Note', color: 'text-amber-500' },
          ].map(({ icon, value, label, color }) => (
            <div key={label} className="bg-white dark:bg-gray-800 rounded-2xl p-3 text-center shadow-sm">
              <div className={`${color} flex justify-center mb-1`}>{icon}</div>
              <p className="text-sm font-bold text-gray-900 dark:text-white">{value}</p>
              <p className="text-[10px] text-gray-400">{label}</p>
            </div>
          ))}
        </div>

        {/* CTA Buttons */}
        <div className="flex gap-3">
          <Link
            to={`/read/${book.id}`}
            className="flex-1 bg-gradient-to-r from-orange-400 to-red-500 text-white rounded-2xl py-3.5 flex items-center justify-center gap-2 font-semibold shadow-lg shadow-orange-200 dark:shadow-orange-900/20"
          >
            <BookOpen size={20} />
            {progress ? 'Continuer' : 'Lire'}
          </Link>
          {book.hasAudio && (
            <Link
              to={`/listen/${book.id}`}
              className="flex-1 bg-blue-500 text-white rounded-2xl py-3.5 flex items-center justify-center gap-2 font-semibold shadow-lg shadow-blue-200 dark:shadow-blue-900/20"
            >
              <Headphones size={20} />
              Écouter
            </Link>
          )}
        </div>

        {/* Download button */}
        <button
          onClick={() => toggleDownload(book.id)}
          className={`w-full rounded-2xl py-3 flex items-center justify-center gap-2 font-medium text-sm border-2 transition-all ${
            downloaded
              ? 'border-green-500 text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20'
              : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400'
          }`}
        >
          {downloaded ? <Check size={18} /> : <Download size={18} />}
          {downloaded ? 'Téléchargé (disponible hors ligne)' : 'Télécharger pour hors ligne'}
        </button>

        {/* Description */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
          <h2 className="font-bold text-gray-900 dark:text-white mb-2">À propos</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
            {book.description}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400">
              <span className="font-medium text-gray-700 dark:text-gray-300">Âge :</span>
              {book.ageRange} ans
            </div>
            <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400">
              <span className="font-medium text-gray-700 dark:text-gray-300">Publié :</span>
              {book.publishedYear}
            </div>
          </div>
        </div>

        {/* Languages */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
          <h2 className="font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
            <Globe size={16} className="text-blue-500" />
            Langues disponibles
          </h2>
          <div className="flex flex-wrap gap-2">
            {book.availableLanguages.map(lang => (
              <span key={lang} className="bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs px-3 py-1.5 rounded-xl font-medium">
                {LANGUAGE_NAMES[lang]}
              </span>
            ))}
          </div>
        </div>

        {/* Tags */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
          <h2 className="font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
            <Tag size={16} className="text-orange-500" />
            Mots-clés
          </h2>
          <div className="flex flex-wrap gap-2">
            {book.tags.map(tag => (
              <span key={tag} className="bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 text-xs px-3 py-1.5 rounded-xl">
                #{tag}
              </span>
            ))}
          </div>
        </div>

        {/* Rate this book */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
          <h2 className="font-bold text-gray-900 dark:text-white mb-3">Votre avis</h2>
          <div className="flex items-center gap-3">
            <StarRating rating={userRating} interactive onRate={setUserRating} size={28} />
            {userRating > 0 && (
              <span className="text-sm text-gray-500 dark:text-gray-400">
                {['', 'Décevant', 'Passable', 'Bien', 'Très bien', 'Excellent !'][userRating]}
              </span>
            )}
          </div>
        </div>

        {/* Reviews */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold text-gray-900 dark:text-white">
              Avis ({book.reviewCount})
            </h2>
            <button className="text-orange-500 text-sm flex items-center gap-1">
              Voir tous <ChevronRight size={14} />
            </button>
          </div>

          {/* Rating distribution */}
          <div className="mb-4">
            {[5, 4, 3, 2, 1].map(stars => {
              const percentage = stars === 5 ? 65 : stars === 4 ? 20 : stars === 3 ? 10 : stars === 2 ? 3 : 2;
              return (
                <div key={stars} className="flex items-center gap-2 mb-1">
                  <span className="text-xs text-gray-500 w-3">{stars}</span>
                  <Star size={10} className="text-amber-400 fill-amber-400 flex-shrink-0" />
                  <div className="flex-1 bg-gray-100 dark:bg-gray-700 rounded-full h-1.5">
                    <div
                      className="bg-amber-400 h-1.5 rounded-full"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                  <span className="text-xs text-gray-400 w-8 text-right">{percentage}%</span>
                </div>
              );
            })}
          </div>

          <div className="space-y-3">
            {MOCK_REVIEWS.map(review => (
              <div key={review.id} className="border-t border-gray-100 dark:border-gray-700 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-900 dark:text-white">{review.userName}</span>
                  <StarRating rating={review.rating} size={12} />
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{review.comment}</p>
                <p className="text-xs text-gray-400 mt-1">
                  {review.createdAt.toLocaleDateString('fr-FR')} · {review.helpful} personnes trouvent ceci utile
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
