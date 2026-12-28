import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, Search, BookOpen, User, Settings, Wifi, WifiOff } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

interface NavItem {
  path: string;
  icon: React.ReactNode;
  label: string;
}

const navItems: NavItem[] = [
  { path: '/', icon: <Home size={22} />, label: 'Accueil' },
  { path: '/search', icon: <Search size={22} />, label: 'Recherche' },
  { path: '/library', icon: <BookOpen size={22} />, label: 'Ma Bibliothèque' },
  { path: '/profile', icon: <User size={22} />, label: 'Profil' },
  { path: '/settings', icon: <Settings size={22} />, label: 'Paramètres' },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { darkMode, isOffline } = useApp();

  const isReader = location.pathname.includes('/read/') || location.pathname.includes('/listen/');

  if (isReader) {
    return <div className="min-h-screen bg-white dark:bg-gray-900">{children}</div>;
  }

  return (
    <div className={`min-h-screen flex flex-col ${darkMode ? 'dark bg-gray-900' : 'bg-gray-50'}`}>
      {/* Header */}
      <header className="bg-white dark:bg-gray-800 shadow-sm sticky top-0 z-40">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-9 h-9 bg-gradient-to-br from-orange-400 to-red-500 rounded-xl flex items-center justify-center shadow-md">
              <span className="text-white text-lg">📖</span>
            </div>
            <span className="text-xl font-bold text-gray-900 dark:text-white tracking-tight">
              Book<span className="text-orange-500">time</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            {isOffline ? (
              <div className="flex items-center gap-1 bg-orange-100 text-orange-700 rounded-full px-2 py-1 text-xs font-medium">
                <WifiOff size={12} />
                <span>Hors ligne</span>
              </div>
            ) : (
              <div className="flex items-center gap-1 bg-green-100 text-green-700 rounded-full px-2 py-1 text-xs font-medium">
                <Wifi size={12} />
                <span>En ligne</span>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 max-w-lg mx-auto w-full pb-24">
        {children}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 z-40 shadow-lg">
        <div className="max-w-lg mx-auto flex justify-around items-center h-16">
          {navItems.map(({ path, icon, label }) => {
            const isActive = path === '/'
              ? location.pathname === '/'
              : location.pathname.startsWith(path);
            return (
              <Link
                key={path}
                to={path}
                className={`flex flex-col items-center gap-0.5 py-2 px-3 rounded-xl transition-all duration-200 ${
                  isActive
                    ? 'text-orange-500'
                    : 'text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300'
                }`}
              >
                <div className={`transition-transform ${isActive ? 'scale-110' : ''}`}>
                  {icon}
                </div>
                <span className="text-[10px] font-medium">{label}</span>
                {isActive && (
                  <div className="w-1 h-1 bg-orange-500 rounded-full absolute bottom-2" />
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
