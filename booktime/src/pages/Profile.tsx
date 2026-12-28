import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus, Edit2, Trash2, BookOpen, Clock, Star,
  ChevronRight, Shield, Baby
} from 'lucide-react';
import { BOOKS } from '../data/books';
import { useApp } from '../contexts/AppContext';
import type { UserProfile } from '../types';

const AVATAR_OPTIONS = ['👦', '👧', '👨', '👩', '🧒', '👴', '👵', '🧑‍💻', '🧑‍🎨', '🧑‍🏫'];

export default function Profile() {
  const { profiles, currentProfile, setCurrentProfile, addProfile, deleteProfile } = useApp();
  const [showAddProfile, setShowAddProfile] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAvatar, setNewAvatar] = useState('👦');
  const [newType, setNewType] = useState<'child' | 'parent'>('child');
  const [newAge, setNewAge] = useState('7');

  const handleAddProfile = () => {
    if (!newName.trim()) return;
    addProfile({
      name: newName.trim(),
      avatar: newAvatar,
      type: newType,
      age: newType === 'child' ? Number(newAge) : undefined,
      ageRange: newType === 'child' ? '6-8' : undefined,
      favoriteBooks: [],
      readingHistory: [],
      bookmarks: [],
      preferences: {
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
        },
      },
    });
    setNewName('');
    setShowAddProfile(false);
  };

  const getProfileStats = (profile: UserProfile) => {
    const booksRead = profile.readingHistory.filter(h => h.completionPercentage >= 80).length;
    const totalReadTime = profile.readingHistory.reduce((acc, h) => {
      const book = BOOKS.find(b => b.id === h.bookId);
      return acc + (book ? Math.round(book.readingTime * h.completionPercentage / 100) : 0);
    }, 0);
    const favCount = profile.favoriteBooks.length;
    return { booksRead, totalReadTime, favCount };
  };

  const stats = currentProfile ? getProfileStats(currentProfile) : null;

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="bg-gradient-to-br from-teal-500 to-cyan-600 px-4 pt-6 pb-10">
        <h1 className="text-white text-2xl font-bold mb-4">Profils</h1>

        {/* Current profile */}
        {currentProfile && (
          <div className="bg-white/20 backdrop-blur-sm rounded-2xl p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-14 h-14 bg-white/30 rounded-2xl flex items-center justify-center text-3xl">
                {currentProfile.avatar}
              </div>
              <div>
                <h2 className="text-white font-bold text-lg">{currentProfile.name}</h2>
                <span className="text-white/70 text-sm flex items-center gap-1">
                  {currentProfile.type === 'parent' ? <Shield size={12} /> : <Baby size={12} />}
                  {currentProfile.type === 'parent' ? 'Compte Parent' : `${currentProfile.age} ans`}
                </span>
              </div>
            </div>
            {stats && (
              <div className="grid grid-cols-3 gap-2">
                {[
                  { icon: <BookOpen size={14} />, value: stats.booksRead, label: 'Lus' },
                  { icon: <Clock size={14} />, value: `${stats.totalReadTime}m`, label: 'Temps' },
                  { icon: <Star size={14} />, value: stats.favCount, label: 'Favoris' },
                ].map(({ icon, value, label }) => (
                  <div key={label} className="bg-white/20 rounded-xl p-2 text-center">
                    <div className="text-white flex justify-center mb-0.5">{icon}</div>
                    <p className="text-white font-bold text-sm">{value}</p>
                    <p className="text-white/70 text-[10px]">{label}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="-mt-5 px-4 space-y-4 pb-6">
        {/* Switch profiles */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
          <h2 className="font-bold text-gray-900 dark:text-white mb-3">Changer de profil</h2>
          <div className="space-y-2">
            {profiles.map(profile => (
              <div
                key={profile.id}
                className={`flex items-center justify-between p-3 rounded-xl transition-all cursor-pointer ${
                  currentProfile?.id === profile.id
                    ? 'bg-orange-50 dark:bg-orange-900/20 border-2 border-orange-400'
                    : 'bg-gray-50 dark:bg-gray-700'
                }`}
                onClick={() => setCurrentProfile(profile)}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white dark:bg-gray-600 rounded-xl flex items-center justify-center text-xl shadow-sm">
                    {profile.avatar}
                  </div>
                  <div>
                    <p className="font-medium text-gray-900 dark:text-white text-sm">{profile.name}</p>
                    <p className="text-xs text-gray-400 flex items-center gap-1">
                      {profile.type === 'parent'
                        ? <><Shield size={10} /> Parent</>
                        : <><Baby size={10} /> {profile.age} ans</>
                      }
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {currentProfile?.id === profile.id && (
                    <div className="w-2 h-2 bg-orange-500 rounded-full" />
                  )}
                  {profiles.length > 1 && profile.id !== currentProfile?.id && (
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteProfile(profile.id); }}
                      className="p-1 text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Add profile button */}
          {!showAddProfile ? (
            <button
              onClick={() => setShowAddProfile(true)}
              className="w-full mt-3 flex items-center justify-center gap-2 py-3 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-xl text-gray-400 dark:text-gray-500 text-sm font-medium hover:border-orange-300 hover:text-orange-400 transition-all"
            >
              <Plus size={16} /> Ajouter un profil
            </button>
          ) : (
            <div className="mt-3 p-4 bg-gray-50 dark:bg-gray-700 rounded-2xl">
              <h3 className="font-semibold text-gray-900 dark:text-white text-sm mb-3">Nouveau profil</h3>

              {/* Type selection */}
              <div className="flex gap-2 mb-3">
                <button
                  onClick={() => setNewType('child')}
                  className={`flex-1 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1 transition-all ${
                    newType === 'child' ? 'bg-orange-500 text-white' : 'bg-white dark:bg-gray-600 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  <Baby size={14} /> Enfant
                </button>
                <button
                  onClick={() => setNewType('parent')}
                  className={`flex-1 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1 transition-all ${
                    newType === 'parent' ? 'bg-orange-500 text-white' : 'bg-white dark:bg-gray-600 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  <Shield size={14} /> Parent
                </button>
              </div>

              {/* Avatar selection */}
              <div className="flex gap-2 mb-3 flex-wrap">
                {AVATAR_OPTIONS.map(avatar => (
                  <button
                    key={avatar}
                    onClick={() => setNewAvatar(avatar)}
                    className={`w-10 h-10 rounded-xl text-xl flex items-center justify-center transition-all ${
                      newAvatar === avatar ? 'bg-orange-500 shadow-md scale-110' : 'bg-white dark:bg-gray-600'
                    }`}
                  >
                    {avatar}
                  </button>
                ))}
              </div>

              {/* Name input */}
              <input
                type="text"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                placeholder="Prénom..."
                className="w-full bg-white dark:bg-gray-600 border border-gray-200 dark:border-gray-500 rounded-xl px-3 py-2 text-sm text-gray-900 dark:text-white mb-3 focus:outline-none focus:ring-2 focus:ring-orange-400"
              />

              {newType === 'child' && (
                <div className="mb-3">
                  <label className="text-xs text-gray-500 dark:text-gray-400 mb-1 block">Âge</label>
                  <input
                    type="number"
                    value={newAge}
                    onChange={e => setNewAge(e.target.value)}
                    min={2}
                    max={12}
                    className="w-full bg-white dark:bg-gray-600 border border-gray-200 dark:border-gray-500 rounded-xl px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-400"
                  />
                </div>
              )}

              <div className="flex gap-2">
                <button
                  onClick={() => setShowAddProfile(false)}
                  className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-400 text-sm font-medium"
                >
                  Annuler
                </button>
                <button
                  onClick={handleAddProfile}
                  disabled={!newName.trim()}
                  className="flex-1 py-2.5 rounded-xl bg-orange-500 text-white text-sm font-medium disabled:opacity-50"
                >
                  Créer
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Reading activity */}
        {currentProfile && currentProfile.readingHistory.length > 0 && (
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
            <h2 className="font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
              <Clock size={16} className="text-orange-500" />
              Activité récente
            </h2>
            <div className="space-y-3">
              {currentProfile.readingHistory.slice(0, 3).map(h => {
                const book = BOOKS.find(b => b.id === h.bookId);
                if (!book) return null;
                return (
                  <div key={h.bookId} className="flex items-center gap-3">
                    <img src={book.coverImage} alt={book.title} className="w-10 h-14 object-cover rounded-lg flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 dark:text-white line-clamp-1">{book.title}</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {h.completionPercentage}% lu · {new Date(h.lastReadAt).toLocaleDateString('fr-FR')}
                      </p>
                      <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-1 mt-1.5">
                        <div
                          className="bg-orange-400 h-1 rounded-full"
                          style={{ width: `${h.completionPercentage}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick links */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm overflow-hidden">
          {[
            { to: '/settings', icon: <Edit2 size={16} className="text-orange-500" />, label: 'Préférences de lecture' },
            { to: '/parental-controls', icon: <Shield size={16} className="text-purple-500" />, label: 'Contrôle parental' },
          ].map(({ to, icon, label }) => (
            <Link
              key={to}
              to={to}
              className="flex items-center justify-between px-4 py-3.5 border-b border-gray-100 dark:border-gray-700 last:border-0"
            >
              <div className="flex items-center gap-3">
                {icon}
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</span>
              </div>
              <ChevronRight size={16} className="text-gray-400" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
