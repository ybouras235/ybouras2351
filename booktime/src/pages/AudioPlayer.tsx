import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Play, Pause, SkipBack, SkipForward,
  Volume2, VolumeX, Moon, ChevronDown, ChevronUp,
  Heart, Share2, Repeat, Shuffle
} from 'lucide-react';
import { BOOKS } from '../data/books';
import { useApp } from '../contexts/AppContext';

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;
const SLEEP_TIMER_OPTIONS = [15, 30, 45, 60] as const;

export default function AudioPlayer() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toggleFavorite, isFavorite } = useApp();

  const book = BOOKS.find(b => b.id === id);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration] = useState((book?.listeningTime || 15) * 60);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [speed, setSpeed] = useState<0.75 | 1 | 1.25 | 1.5>(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [showSleepTimer, setShowSleepTimer] = useState(false);
  const [sleepTimer, setSleepTimer] = useState<number | null>(null);
  const [sleepCountdown, setSleepCountdown] = useState<number | null>(null);
  const [isTextExpanded, setIsTextExpanded] = useState(true);
  const [isRepeat, setIsRepeat] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sleepRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (isPlaying) {
      intervalRef.current = setInterval(() => {
        setCurrentTime(prev => {
          if (prev >= duration) {
            setIsPlaying(false);
            return 0;
          }
          // Sync page based on time
          const pagesCount = book?.content.length || 1;
          const timePerPage = duration / pagesCount;
          const newPage = Math.min(Math.floor(prev / timePerPage) + 1, pagesCount);
          setCurrentPage(newPage);
          return prev + 1;
        });
      }, 1000 / speed);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [isPlaying, duration, speed, book]);

  useEffect(() => {
    if (sleepTimer !== null) {
      setSleepCountdown(sleepTimer * 60);
      sleepRef.current = setInterval(() => {
        setSleepCountdown(prev => {
          if (prev === null || prev <= 1) {
            setIsPlaying(false);
            setSleepTimer(null);
            if (sleepRef.current) clearInterval(sleepRef.current);
            return null;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => { if (sleepRef.current) clearInterval(sleepRef.current); };
  }, [sleepTimer]);

  if (!book) return (
    <div className="flex items-center justify-center h-screen bg-gray-900">
      <p className="text-gray-400">Livre introuvable</p>
    </div>
  );

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const favorite = isFavorite(book.id);
  const currentPageData = book.content[currentPage - 1] || book.content[0];

  const skipForward = () => setCurrentTime(prev => Math.min(prev + 30, duration));
  const skipBack = () => setCurrentTime(prev => Math.max(prev - 15, 0));

  const handleSleepTimer = (minutes: number) => {
    setSleepTimer(minutes);
    setShowSleepTimer(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-900 via-gray-900 to-black text-white">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-12 pb-4">
        <button onClick={() => navigate(`/book/${book.id}`)}>
          <ChevronDown size={28} className="text-gray-300" />
        </button>
        <div className="text-center">
          <p className="text-xs text-gray-400 uppercase tracking-widest">En écoute</p>
        </div>
        <div className="flex items-center gap-3">
          {sleepCountdown !== null && (
            <div className="flex items-center gap-1 bg-blue-900/60 px-2 py-1 rounded-full text-xs text-blue-300">
              <Moon size={12} />
              {formatTime(sleepCountdown)}
            </div>
          )}
          <button onClick={() => toggleFavorite(book.id)}>
            <Heart size={22} className={favorite ? 'fill-red-400 text-red-400' : 'text-gray-400'} />
          </button>
          <button>
            <Share2 size={22} className="text-gray-400" />
          </button>
        </div>
      </div>

      {/* Cover art */}
      <div className="px-10 py-6">
        <div className="relative rounded-3xl overflow-hidden shadow-2xl shadow-black/50">
          <img
            src={book.coverImage}
            alt={book.title}
            className={`w-full h-72 object-cover transition-all duration-500 ${isPlaying ? 'scale-105' : 'scale-100'}`}
          />
          {isPlaying && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="flex items-end gap-1 h-10">
                {[1, 2, 3, 4, 5].map(i => (
                  <div
                    key={i}
                    className="w-1.5 bg-white/80 rounded-full"
                    style={{
                      height: `${20 + Math.sin(Date.now() / 200 + i) * 15}px`,
                      animation: `pulse ${0.5 + i * 0.1}s ease-in-out infinite alternate`,
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Book info */}
      <div className="px-6 mb-6">
        <h2 className="text-xl font-bold text-white">{book.title}</h2>
        <p className="text-gray-400 mt-0.5">{book.author}</p>
        <p className="text-xs text-gray-500 mt-1">Page {currentPage} / {book.content.length}</p>
      </div>

      {/* Text sync */}
      {currentPageData && (
        <div className="mx-5 mb-4 bg-white/5 rounded-2xl overflow-hidden">
          <button
            onClick={() => setIsTextExpanded(p => !p)}
            className="w-full px-4 py-3 flex items-center justify-between text-sm text-gray-300"
          >
            <span>Texte synchronisé</span>
            {isTextExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          {isTextExpanded && (
            <div className="px-4 pb-4">
              <p className="text-sm text-gray-300 leading-relaxed italic">
                "{currentPageData.text}"
              </p>
            </div>
          )}
        </div>
      )}

      {/* Progress bar */}
      <div className="px-6 mb-4">
        <input
          type="range"
          min={0}
          max={duration}
          value={currentTime}
          onChange={e => setCurrentTime(Number(e.target.value))}
          className="w-full h-1 bg-gray-700 rounded-full appearance-none cursor-pointer accent-orange-500"
        />
        <div className="flex justify-between text-xs text-gray-400 mt-1.5">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* Controls */}
      <div className="px-6">
        {/* Speed and extra */}
        <div className="flex items-center justify-between mb-5">
          <button
            onClick={() => setIsRepeat(p => !p)}
            className={isRepeat ? 'text-orange-400' : 'text-gray-500'}
          >
            <Repeat size={20} />
          </button>

          {/* Speed selector */}
          <div className="flex gap-1.5">
            {SPEED_OPTIONS.map(s => (
              <button
                key={s}
                onClick={() => setSpeed(s)}
                className={`text-xs px-2.5 py-1.5 rounded-xl font-medium transition-all ${
                  speed === s ? 'bg-orange-500 text-white' : 'bg-white/10 text-gray-400'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>

          <button
            onClick={() => setIsShuffle(p => !p)}
            className={isShuffle ? 'text-orange-400' : 'text-gray-500'}
          >
            <Shuffle size={20} />
          </button>
        </div>

        {/* Main controls */}
        <div className="flex items-center justify-between mb-6">
          <button onClick={skipBack} className="text-gray-300 flex flex-col items-center gap-0.5">
            <SkipBack size={32} />
            <span className="text-[10px] text-gray-500">-15s</span>
          </button>

          <button
            onClick={() => setIsPlaying(p => !p)}
            className="w-18 h-18 bg-orange-500 rounded-full flex items-center justify-center shadow-xl shadow-orange-500/30 hover:bg-orange-400 active:scale-95 transition-all"
            style={{ width: 72, height: 72 }}
          >
            {isPlaying
              ? <Pause size={32} className="text-white fill-white" />
              : <Play size={32} className="text-white fill-white ml-1" />
            }
          </button>

          <button onClick={skipForward} className="text-gray-300 flex flex-col items-center gap-0.5">
            <SkipForward size={32} />
            <span className="text-[10px] text-gray-500">+30s</span>
          </button>
        </div>

        {/* Volume */}
        <div className="flex items-center gap-3 mb-4">
          <button onClick={() => setIsMuted(p => !p)}>
            {isMuted || volume === 0
              ? <VolumeX size={18} className="text-gray-400" />
              : <Volume2 size={18} className="text-gray-400" />
            }
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={isMuted ? 0 : volume}
            onChange={e => { setVolume(Number(e.target.value)); setIsMuted(false); }}
            className="flex-1 h-1 bg-gray-700 rounded-full appearance-none cursor-pointer accent-orange-500"
          />
          <Volume2 size={22} className="text-gray-400" />
        </div>

        {/* Sleep timer */}
        <button
          onClick={() => setShowSleepTimer(p => !p)}
          className={`w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-sm font-medium transition-all mb-6 ${
            sleepTimer !== null
              ? 'bg-blue-900/40 text-blue-300 border border-blue-700'
              : 'bg-white/5 text-gray-400 border border-white/10'
          }`}
        >
          <Moon size={16} />
          {sleepTimer !== null
            ? `Minuteur actif — ${formatTime(sleepCountdown ?? 0)}`
            : 'Minuteur de sommeil'
          }
        </button>

        {showSleepTimer && (
          <div className="bg-gray-800 rounded-2xl p-4 mb-6 border border-gray-700">
            <p className="text-xs text-gray-400 mb-3 text-center">Arrêt automatique après :</p>
            <div className="grid grid-cols-4 gap-2">
              {SLEEP_TIMER_OPTIONS.map(min => (
                <button
                  key={min}
                  onClick={() => handleSleepTimer(min)}
                  className="py-2 rounded-xl bg-white/10 text-gray-300 text-sm font-medium hover:bg-orange-500 hover:text-white transition-all"
                >
                  {min}min
                </button>
              ))}
            </div>
            {sleepTimer !== null && (
              <button
                onClick={() => { setSleepTimer(null); setSleepCountdown(null); }}
                className="w-full mt-3 text-red-400 text-sm font-medium"
              >
                Annuler le minuteur
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
