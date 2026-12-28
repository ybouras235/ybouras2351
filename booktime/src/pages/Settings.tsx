import { Globe, Bell, Trash2, Shield, ChevronRight, Volume2, Download, Eye, Info } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

export default function Settings() {
  const { darkMode, toggleDarkMode, currentProfile, updatePreferences } = useApp();
  const prefs = currentProfile?.preferences;

  if (!prefs) return null;

  const fontSizeLabels: Record<string, string> = {
    xs: 'Très petit', sm: 'Petit', md: 'Moyen', lg: 'Grand', xl: 'Très grand'
  };
  const lineSpacingLabels: Record<string, string> = {
    compact: 'Compact', normal: 'Normal', relaxed: 'Aéré', loose: 'Large'
  };
  const fontFamilyLabels: Record<string, string> = {
    classic: 'Classique (Serif)', modern: 'Moderne (Sans-serif)', dyslexic: 'Dyslexie-friendly'
  };
  const languageLabels: Record<string, string> = {
    fr: '🇫🇷 Français', en: '🇬🇧 English', es: '🇪🇸 Español', ar: '🇸🇦 العربية', de: '🇩🇪 Deutsch'
  };

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="bg-gradient-to-br from-slate-600 to-gray-700 px-4 pt-6 pb-8">
        <h1 className="text-white text-2xl font-bold">Paramètres</h1>
        <p className="text-white/70 text-sm mt-1">Personnalisez votre expérience Booktime</p>
      </div>

      <div className="-mt-5 px-4 space-y-4 pb-8">
        {/* Appearance */}
        <Section title="Apparence" icon={<Eye size={16} className="text-blue-500" />}>
          <SettingRow label="Mode sombre">
            <Toggle value={darkMode} onChange={toggleDarkMode} />
          </SettingRow>

          <SettingRow label="Taille du texte" value={fontSizeLabels[prefs.fontSize]}>
            <div className="flex gap-1">
              {(['xs', 'sm', 'md', 'lg', 'xl'] as const).map(size => (
                <button
                  key={size}
                  onClick={() => updatePreferences({ fontSize: size })}
                  className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${
                    prefs.fontSize === size
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
                  }`}
                >
                  {size === 'xs' ? 'XS' : size === 'sm' ? 'S' : size === 'md' ? 'M' : size === 'lg' ? 'L' : 'XL'}
                </button>
              ))}
            </div>
          </SettingRow>

          <SettingRow label="Police">
            <select
              value={prefs.fontFamily}
              onChange={e => updatePreferences({ fontFamily: e.target.value as 'classic' | 'modern' | 'dyslexic' })}
              className="text-sm bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-orange-400"
            >
              {Object.entries(fontFamilyLabels).map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </SettingRow>

          <SettingRow label="Interligne">
            <div className="flex gap-1">
              {(['compact', 'normal', 'relaxed', 'loose'] as const).map(spacing => (
                <button
                  key={spacing}
                  onClick={() => updatePreferences({ lineSpacing: spacing })}
                  className={`px-2 py-1 rounded-lg text-xs font-medium transition-all ${
                    prefs.lineSpacing === spacing
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
                  }`}
                >
                  {lineSpacingLabels[spacing].charAt(0)}
                </button>
              ))}
            </div>
          </SettingRow>
        </Section>

        {/* Reading preview */}
        <div className={`rounded-2xl p-4 border-2 border-dashed border-gray-200 dark:border-gray-700 ${
          darkMode ? 'bg-gray-800' : 'bg-amber-50'
        }`}>
          <p className="text-xs text-gray-400 mb-2">Aperçu de lecture</p>
          <p className={`
            ${prefs.fontSize === 'xs' ? 'text-sm' : prefs.fontSize === 'sm' ? 'text-base' : prefs.fontSize === 'md' ? 'text-lg' : prefs.fontSize === 'lg' ? 'text-xl' : 'text-2xl'}
            ${prefs.lineSpacing === 'compact' ? 'leading-tight' : prefs.lineSpacing === 'normal' ? 'leading-relaxed' : prefs.lineSpacing === 'relaxed' ? 'leading-loose' : 'leading-[2.5]'}
            ${prefs.fontFamily === 'modern' ? 'font-sans' : prefs.fontFamily === 'dyslexic' ? 'font-mono' : 'font-serif'}
            ${darkMode ? 'text-gray-100' : 'text-gray-800'}
          `}>
            Il était une fois un petit chaperon rouge qui s'aventurait dans la forêt enchantée...
          </p>
        </div>

        {/* Audio */}
        <Section title="Audio" icon={<Volume2 size={16} className="text-green-500" />}>
          <SettingRow label="Vitesse de narration" value={`${prefs.audioSpeed}x`}>
            <div className="flex gap-1">
              {([0.75, 1, 1.25, 1.5] as const).map(speed => (
                <button
                  key={speed}
                  onClick={() => updatePreferences({ audioSpeed: speed })}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                    prefs.audioSpeed === speed
                      ? 'bg-green-500 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
                  }`}
                >
                  {speed}x
                </button>
              ))}
            </div>
          </SettingRow>
        </Section>

        {/* Language */}
        <Section title="Langue" icon={<Globe size={16} className="text-purple-500" />}>
          <SettingRow label="Langue de l'application">
            <select
              value={prefs.language}
              onChange={e => updatePreferences({ language: e.target.value as 'fr' | 'en' | 'es' | 'ar' | 'de' })}
              className="text-sm bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-orange-400"
            >
              {Object.entries(languageLabels).map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </SettingRow>

          <SettingRow label="Langue du contenu">
            <select
              value={prefs.contentLanguage}
              onChange={e => updatePreferences({ contentLanguage: e.target.value as 'fr' | 'en' | 'es' | 'ar' | 'de' })}
              className="text-sm bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-orange-400"
            >
              {Object.entries(languageLabels).map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </SettingRow>
        </Section>

        {/* Notifications */}
        <Section title="Notifications" icon={<Bell size={16} className="text-orange-500" />}>
          <SettingRow label="Rappel quotidien de lecture">
            <Toggle
              value={prefs.notifications.dailyReminder}
              onChange={v => updatePreferences({ notifications: { ...prefs.notifications, dailyReminder: v } })}
            />
          </SettingRow>
          <SettingRow label="Nouveau contenu">
            <Toggle
              value={prefs.notifications.newContent}
              onChange={v => updatePreferences({ notifications: { ...prefs.notifications, newContent: v } })}
            />
          </SettingRow>
          <SettingRow label="Progression de lecture">
            <Toggle
              value={prefs.notifications.readingProgress}
              onChange={v => updatePreferences({ notifications: { ...prefs.notifications, readingProgress: v } })}
            />
          </SettingRow>
          {prefs.notifications.dailyReminder && (
            <SettingRow label="Heure de rappel">
              <input
                type="time"
                value={prefs.notifications.reminderTime || '19:00'}
                onChange={e => updatePreferences({ notifications: { ...prefs.notifications, reminderTime: e.target.value } })}
                className="text-sm bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-orange-400"
              />
            </SettingRow>
          )}
        </Section>

        {/* Storage & data */}
        <Section title="Stockage & Données" icon={<Download size={16} className="text-cyan-500" />}>
          <SettingRow label="Livres téléchargés" value="3 livres · 45 MB">
            <button className="text-xs text-red-400 font-medium">Gérer</button>
          </SettingRow>
          <SettingRow label="Cache de l'application" value="12 MB">
            <button className="text-xs text-orange-500 font-medium">Vider</button>
          </SettingRow>
        </Section>

        {/* Accessibility */}
        <Section title="Accessibilité" icon={<Eye size={16} className="text-teal-500" />}>
          <div className="px-1 py-1">
            <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-3">
              <div className="flex items-start gap-2">
                <Info size={14} className="text-blue-500 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-blue-700 dark:text-blue-300">
                  Booktime est conforme aux normes WCAG 2.1 niveau AA. Activez VoiceOver (iOS) ou TalkBack (Android) pour l'accessibilité complète.
                </p>
              </div>
            </div>
          </div>
        </Section>

        {/* Privacy & security */}
        <Section title="Confidentialité" icon={<Shield size={16} className="text-red-500" />}>
          <SettingRow
            label="Politique de confidentialité"
            as="button"
            onClick={() => {}}
          >
            <ChevronRight size={16} className="text-gray-400" />
          </SettingRow>
          <SettingRow
            label="Conditions d'utilisation"
            as="button"
            onClick={() => {}}
          >
            <ChevronRight size={16} className="text-gray-400" />
          </SettingRow>
          <SettingRow
            label="Supprimer l'historique de lecture"
            as="button"
            onClick={() => {}}
          >
            <Trash2 size={14} className="text-red-400" />
          </SettingRow>
        </Section>

        {/* App info */}
        <div className="text-center py-4">
          <div className="w-12 h-12 bg-gradient-to-br from-orange-400 to-red-500 rounded-2xl flex items-center justify-center mx-auto mb-2 shadow-lg">
            <span className="text-2xl">📖</span>
          </div>
          <p className="font-bold text-gray-700 dark:text-gray-300">Booktime</p>
          <p className="text-xs text-gray-400 mt-0.5">Version 1.0.0</p>
          <p className="text-xs text-gray-400 mt-1">© 2024 Booktime — Tous droits réservés</p>
        </div>
      </div>
    </div>
  );
}

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 dark:border-gray-700">
        {icon}
        <h2 className="font-bold text-gray-900 dark:text-white text-sm">{title}</h2>
      </div>
      <div className="divide-y divide-gray-100 dark:divide-gray-700">
        {children}
      </div>
    </div>
  );
}

function SettingRow({
  label,
  value,
  children,
  as: Tag = 'div',
  onClick,
}: {
  label: string;
  value?: string;
  children?: React.ReactNode;
  as?: 'div' | 'button';
  onClick?: () => void;
}) {
  return (
    <Tag
      className={`flex items-center justify-between px-4 py-3 ${Tag === 'button' ? 'w-full' : ''}`}
      onClick={onClick}
    >
      <div className="flex-1 min-w-0 mr-3">
        <p className="text-sm text-gray-700 dark:text-gray-300">{label}</p>
        {value && <p className="text-xs text-gray-400 mt-0.5">{value}</p>}
      </div>
      {children}
    </Tag>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`relative w-12 h-6 rounded-full transition-all duration-300 ${
        value ? 'bg-orange-500' : 'bg-gray-200 dark:bg-gray-600'
      }`}
    >
      <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full shadow transition-transform duration-300 ${
        value ? 'translate-x-6' : 'translate-x-0'
      }`} />
    </button>
  );
}
