import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Switch,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import * as Keychain from 'react-native-keychain';
import { RootState } from '../../store';
import { logout, setLanguage } from '../../store/slices/authSlice';
import { authApi } from '../../services/api/authApi';
import { switchLanguage } from '../../i18n';
import { Colors } from '../../theme/colors';

const LANGUAGES = [
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  { code: 'ar', label: 'العربية', flag: '🇲🇦' },
  { code: 'ary', label: 'الدارجة', flag: '🇲🇦' },
];

export const ProfileScreen: React.FC = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { user, language } = useSelector((s: RootState) => s.auth);

  const [loggingOut, setLoggingOut] = useState(false);
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);

  const handleLanguageChange = async (langCode: string) => {
    const needsRestart = await switchLanguage(langCode);
    dispatch(setLanguage(langCode));
    setShowLanguagePicker(false);
    if (needsRestart) {
      Alert.alert(t('settings.restartRequired'), t('settings.restartMessage'));
    }
  };

  const handleLogout = () => {
    Alert.alert(
      t('auth.logoutConfirmTitle'),
      t('auth.logoutConfirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('auth.logout'),
          style: 'destructive',
          onPress: async () => {
            try {
              setLoggingOut(true);
              await authApi.logout();
            } finally {
              await Keychain.resetGenericPassword();
              dispatch(logout());
            }
          },
        },
      ],
    );
  };

  const currentLang = LANGUAGES.find(l => l.code === language) ?? LANGUAGES[0];

  const initials = user
    ? `${user.first_name?.[0] ?? ''}${user.last_name?.[0] ?? ''}`.toUpperCase()
    : '?';

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Avatar + name */}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
        <Text style={styles.userName}>
          {user?.first_name} {user?.last_name}
        </Text>
        <Text style={styles.userPhone}>{user?.phone}</Text>
        {user?.role && (
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>{t(`roles.${user.role}`)}</Text>
          </View>
        )}
      </View>

      {/* Language section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('settings.language')}</Text>
        <TouchableOpacity
          style={styles.row}
          onPress={() => setShowLanguagePicker(!showLanguagePicker)}
        >
          <Text style={styles.rowLabel}>{t('settings.appLanguage')}</Text>
          <View style={styles.rowRight}>
            <Text style={styles.rowValue}>
              {currentLang.flag} {currentLang.label}
            </Text>
            <Text style={styles.chevron}>›</Text>
          </View>
        </TouchableOpacity>

        {showLanguagePicker && (
          <View style={styles.languagePicker}>
            {LANGUAGES.map(lang => (
              <TouchableOpacity
                key={lang.code}
                style={[
                  styles.languageOption,
                  language === lang.code && styles.languageOptionActive,
                ]}
                onPress={() => handleLanguageChange(lang.code)}
              >
                <Text style={styles.languageFlag}>{lang.flag}</Text>
                <Text style={[
                  styles.languageLabel,
                  language === lang.code && styles.languageLabelActive,
                ]}>
                  {lang.label}
                </Text>
                {language === lang.code && (
                  <Text style={styles.checkmark}>✓</Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {/* Security section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('settings.security')}</Text>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('auth.twoFactor')}</Text>
          <View style={styles.rowRight}>
            <Text style={[
              styles.rowValue,
              { color: user?.totp_enabled ? Colors.accent[600] : Colors.textSecondary },
            ]}>
              {user?.totp_enabled ? t('common.enabled') : t('common.disabled')}
            </Text>
          </View>
        </View>

        <TouchableOpacity style={styles.row}>
          <Text style={styles.rowLabel}>{t('auth.changePassword')}</Text>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
      </View>

      {/* About section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('settings.about')}</Text>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('settings.version')}</Text>
          <Text style={styles.rowValue}>1.0.0</Text>
        </View>

        <TouchableOpacity style={styles.row}>
          <Text style={styles.rowLabel}>{t('settings.privacyPolicy')}</Text>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.row}>
          <Text style={styles.rowLabel}>{t('settings.termsOfService')}</Text>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('settings.dataProtection')}</Text>
          <Text style={styles.rowValue}>CNDP Loi 09-08</Text>
        </View>
      </View>

      {/* Logout */}
      <TouchableOpacity
        style={styles.logoutButton}
        onPress={handleLogout}
        disabled={loggingOut}
      >
        {loggingOut ? (
          <ActivityIndicator color={Colors.error} size="small" />
        ) : (
          <Text style={styles.logoutText}>{t('auth.logout')}</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.primary[500],
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: Colors.primary[500],
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  avatarText: {
    fontSize: 32,
    fontWeight: '800',
    color: Colors.textOnPrimary,
  },
  userName: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  userPhone: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  roleBadge: {
    backgroundColor: Colors.primary[50],
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 20,
    marginTop: 8,
    borderWidth: 1,
    borderColor: Colors.primary[200],
  },
  roleText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary[600],
  },
  section: {
    backgroundColor: Colors.surface,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    overflow: 'hidden',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  rowLabel: {
    fontSize: 15,
    color: Colors.textPrimary,
    flex: 1,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowValue: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  chevron: {
    fontSize: 20,
    color: Colors.gray[400],
    marginLeft: 4,
  },
  languagePicker: {
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  languageOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  languageOptionActive: {
    backgroundColor: Colors.primary[50],
  },
  languageFlag: {
    fontSize: 20,
  },
  languageLabel: {
    flex: 1,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  languageLabelActive: {
    color: Colors.primary[600],
    fontWeight: '600',
  },
  checkmark: {
    fontSize: 16,
    color: Colors.primary[500],
    fontWeight: '700',
  },
  logoutButton: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 48,
    paddingVertical: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.error + '60',
    backgroundColor: Colors.error + '08',
    alignItems: 'center',
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.error,
  },
});

export default ProfileScreen;
