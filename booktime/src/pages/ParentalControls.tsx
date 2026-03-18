import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Shield, ArrowLeft, Lock, Unlock, Clock, Eye, EyeOff,
  Baby, CheckCircle2, XCircle, AlertTriangle
} from 'lucide-react';
import { CATEGORIES, AGE_RANGES } from '../data/books';
import { useApp } from '../contexts/AppContext';
import type { AgeRange, BookCategory } from '../types';

export default function ParentalControls() {
  const navigate = useNavigate();
  const { parentalControls, updateParentalControls } = useApp();
  const [pinInput, setPinInput] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(!parentalControls.enabled);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinError, setPinError] = useState('');
  const [showChangePin, setShowChangePin] = useState(false);

  const handleUnlock = () => {
    if (pinInput === parentalControls.pin) {
      setIsUnlocked(true);
      setPinError('');
      setPinInput('');
    } else {
      setPinError('Code PIN incorrect');
    }
  };

  const handleSavePin = () => {
    if (newPin.length < 4) {
      setPinError('Le PIN doit contenir au moins 4 chiffres');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError('Les PINs ne correspondent pas');
      return;
    }
    updateParentalControls({ pin: newPin });
    setNewPin('');
    setConfirmPin('');
    setShowChangePin(false);
    setPinError('');
  };

  const toggleAgeRange = (range: AgeRange) => {
    const current = parentalControls.allowedAgeRanges;
    const updated = current.includes(range)
      ? current.filter(r => r !== range)
      : [...current, range];
    updateParentalControls({ allowedAgeRanges: updated });
  };

  const toggleCategory = (category: BookCategory) => {
    const current = parentalControls.contentRestrictions;
    const updated = current.includes(category)
      ? current.filter(c => c !== category)
      : [...current, category];
    updateParentalControls({ contentRestrictions: updated });
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 animate-fade-in">
      {/* Header */}
      <div className="bg-gradient-to-br from-purple-600 to-indigo-700 px-4 pt-12 pb-8">
        <button onClick={() => navigate(-1)} className="text-white/80 mb-4">
          <ArrowLeft size={22} />
        </button>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center">
            <Shield size={24} className="text-white" />
          </div>
          <div>
            <h1 className="text-white text-xl font-bold">Contrôle Parental</h1>
            <p className="text-white/70 text-sm">Protégez l'expérience de vos enfants</p>
          </div>
        </div>
      </div>

      {/* PIN lock screen */}
      {!isUnlocked && (
        <div className="px-4 pt-8">
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm text-center">
            <Lock size={40} className="text-purple-500 mx-auto mb-3" />
            <h2 className="font-bold text-gray-900 dark:text-white text-lg mb-1">Accès protégé</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-5">
              Entrez votre code PIN parent pour accéder aux paramètres
            </p>
            <div className="flex justify-center gap-3 mb-4">
              {Array.from({ length: 4 }, (_, i) => (
                <div
                  key={i}
                  className={`w-12 h-12 rounded-xl border-2 flex items-center justify-center text-xl ${
                    pinInput.length > i
                      ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/20'
                      : 'border-gray-200 dark:border-gray-700'
                  }`}
                >
                  {pinInput.length > i ? '•' : ''}
                </div>
              ))}
            </div>
            {pinError && (
              <p className="text-red-500 text-sm mb-3 flex items-center justify-center gap-1">
                <AlertTriangle size={14} /> {pinError}
              </p>
            )}
            {/* PIN keypad */}
            <div className="grid grid-cols-3 gap-3 max-w-xs mx-auto mb-4">
              {['1','2','3','4','5','6','7','8','9','','0','⌫'].map((key, i) => (
                <button
                  key={i}
                  disabled={!key}
                  onClick={() => {
                    if (key === '⌫') {
                      setPinInput(p => p.slice(0, -1));
                    } else if (key && pinInput.length < 6) {
                      const next = pinInput + key;
                      setPinInput(next);
                    }
                  }}
                  className={`h-14 rounded-2xl font-bold text-xl transition-all ${
                    !key ? 'invisible' : 'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white hover:bg-purple-100 dark:hover:bg-purple-900/30 active:scale-95'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
            <button
              onClick={handleUnlock}
              disabled={pinInput.length < 4}
              className="w-full py-3.5 bg-purple-600 text-white rounded-2xl font-semibold disabled:opacity-50"
            >
              Déverrouiller
            </button>
            <button
              onClick={() => setIsUnlocked(true)}
              className="mt-3 text-xs text-gray-400 underline"
            >
              Code PIN oublié ? (démo)
            </button>
          </div>
        </div>
      )}

      {/* Controls (unlocked) */}
      {isUnlocked && (
        <div className="px-4 -mt-4 space-y-4 pb-8">
          {/* Status */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {parentalControls.enabled
                  ? <Lock size={20} className="text-purple-500" />
                  : <Unlock size={20} className="text-gray-400" />
                }
                <div>
                  <p className="font-semibold text-gray-900 dark:text-white text-sm">Contrôle parental</p>
                  <p className="text-xs text-gray-400">
                    {parentalControls.enabled ? 'Activé — contenu filtré' : 'Désactivé'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => updateParentalControls({ enabled: !parentalControls.enabled })}
                className={`relative w-12 h-6 rounded-full transition-all duration-300 ${
                  parentalControls.enabled ? 'bg-purple-500' : 'bg-gray-200 dark:bg-gray-600'
                }`}
              >
                <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full shadow transition-transform duration-300 ${
                  parentalControls.enabled ? 'translate-x-6' : 'translate-x-0'
                }`} />
              </button>
            </div>
          </div>

          {parentalControls.enabled && (
            <>
              {/* Age ranges */}
              <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
                <h2 className="font-bold text-gray-900 dark:text-white mb-1 flex items-center gap-2">
                  <Baby size={16} className="text-blue-500" />
                  Tranches d'âge autorisées
                </h2>
                <p className="text-xs text-gray-400 dark:text-gray-500 mb-3">
                  Limitez le contenu accessible selon l'âge
                </p>
                <div className="flex flex-wrap gap-2">
                  {AGE_RANGES.map(range => {
                    const allowed = parentalControls.allowedAgeRanges.includes(range.id as AgeRange);
                    return (
                      <button
                        key={range.id}
                        onClick={() => toggleAgeRange(range.id as AgeRange)}
                        className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                          allowed
                            ? 'bg-blue-500 text-white'
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
                        }`}
                      >
                        {allowed ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                        {range.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Content restrictions */}
              <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
                <h2 className="font-bold text-gray-900 dark:text-white mb-1 flex items-center gap-2">
                  <Eye size={16} className="text-orange-500" />
                  Catégories bloquées
                </h2>
                <p className="text-xs text-gray-400 dark:text-gray-500 mb-3">
                  Choisissez les catégories à masquer pour les enfants
                </p>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map(cat => {
                    const isBlocked = parentalControls.contentRestrictions.includes(cat.id as BookCategory);
                    return (
                      <button
                        key={cat.id}
                        onClick={() => toggleCategory(cat.id as BookCategory)}
                        className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                          isBlocked
                            ? 'bg-red-500 text-white'
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
                        }`}
                      >
                        {cat.emoji}
                        {cat.label}
                        {isBlocked && <XCircle size={12} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Screen time */}
              <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
                <h2 className="font-bold text-gray-900 dark:text-white mb-1 flex items-center gap-2">
                  <Clock size={16} className="text-green-500" />
                  Limite de temps d'écran
                </h2>
                <p className="text-xs text-gray-400 dark:text-gray-500 mb-3">
                  Définissez une durée maximale d'utilisation par jour
                </p>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={15}
                    max={180}
                    step={15}
                    value={parentalControls.screenTimeLimit || 60}
                    onChange={e => updateParentalControls({ screenTimeLimit: Number(e.target.value) })}
                    className="flex-1 accent-green-500"
                  />
                  <span className="text-sm font-bold text-gray-900 dark:text-white min-w-[60px] text-right">
                    {parentalControls.screenTimeLimit || 60} min
                  </span>
                </div>
                <div className="flex justify-between text-xs text-gray-400 mt-1">
                  <span>15 min</span>
                  <span>3 heures</span>
                </div>
              </div>
            </>
          )}

          {/* Change PIN */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Lock size={16} className="text-purple-500" />
                Code PIN Parent
              </h2>
              <button
                onClick={() => setShowChangePin(p => !p)}
                className="text-purple-500 text-sm font-medium"
              >
                {showChangePin ? 'Annuler' : 'Modifier'}
              </button>
            </div>

            {!showChangePin ? (
              <div className="flex items-center gap-2">
                <div className="flex gap-1.5">
                  {Array.from({ length: parentalControls.pin.length }, () => (
                    <div key={Math.random()} className="w-3 h-3 bg-purple-400 rounded-full" />
                  ))}
                </div>
                <span className="text-xs text-gray-400">Code PIN actuel ({parentalControls.pin.length} chiffres)</span>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative">
                  <input
                    type={showPin ? 'text' : 'password'}
                    value={newPin}
                    onChange={e => setNewPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Nouveau PIN (4-6 chiffres)"
                    maxLength={6}
                    className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-2.5 text-sm pr-10 focus:outline-none focus:ring-2 focus:ring-purple-400"
                  />
                  <button
                    onClick={() => setShowPin(p => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                  >
                    {showPin ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <input
                  type={showPin ? 'text' : 'password'}
                  value={confirmPin}
                  onChange={e => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Confirmer le PIN"
                  maxLength={6}
                  className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
                />
                {pinError && (
                  <p className="text-red-500 text-xs flex items-center gap-1">
                    <AlertTriangle size={12} /> {pinError}
                  </p>
                )}
                <button
                  onClick={handleSavePin}
                  className="w-full py-3 bg-purple-600 text-white rounded-xl font-medium text-sm"
                >
                  Enregistrer le nouveau PIN
                </button>
              </div>
            )}
          </div>

          {/* Privacy notice */}
          <div className="bg-blue-50 dark:bg-blue-900/20 rounded-2xl p-4">
            <div className="flex items-start gap-2">
              <Shield size={16} className="text-blue-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-blue-800 dark:text-blue-300">Conformité et sécurité</p>
                <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
                  Booktime est conforme COPPA, RGPD et à la politique Google Play Families.
                  Aucune donnée personnelle d'enfant n'est collectée sans consentement parental.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
