import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, Alert, ActivityIndicator, I18nManager, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import * as Keychain from 'react-native-keychain';
import type { AuthStackParamList } from '../../types/navigation.types';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme';
import { authApi } from '../../services/api/authApi';
import { setCredentials, setRequires2FA } from '../../store/slices/authSlice';

type Nav = StackNavigationProp<AuthStackParamList, 'Login'>;

export default function LoginScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<Nav>();
  const dispatch = useDispatch();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [showTotp, setShowTotp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async () => {
    if (!phone.trim() || !password.trim()) {
      Alert.alert('', t('auth.errors.invalid_credentials'));
      return;
    }

    setLoading(true);
    try {
      const { data } = await authApi.login({
        phone: phone.trim(),
        password,
        totp_code: totpCode || undefined,
      });

      if (data.requires_2fa && !totpCode) {
        setShowTotp(true);
        setLoading(false);
        return;
      }

      // Store refresh token securely
      await Keychain.setGenericPassword('refresh_token', data.refresh_token, {
        service: 'tabibma_refresh',
      });

      // Get user profile
      const meResp = await authApi.getMe();

      dispatch(setCredentials({
        user: meResp.data,
        accessToken: data.access_token,
      }));
    } catch (err: any) {
      const msg = err.response?.data?.detail || t('auth.errors.invalid_credentials');
      Alert.alert('', msg);
    } finally {
      setLoading(false);
    }
  };

  const textAlign = I18nManager.isRTL ? 'right' : 'left';

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <Text style={[styles.title, { textAlign }]}>{t('auth.login.title')}</Text>
        <Text style={[styles.subtitle, { textAlign }]}>{t('auth.login.subtitle')}</Text>

        {/* Phone field */}
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { textAlign }]}>{t('auth.login.phone_label')}</Text>
          <TextInput
            style={[styles.input, { textAlign }]}
            value={phone}
            onChangeText={setPhone}
            placeholder={t('auth.login.phone_placeholder')}
            placeholderTextColor={Colors.placeholder}
            keyboardType="phone-pad"
            autoComplete="tel"
            autoCapitalize="none"
          />
        </View>

        {/* Password field */}
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { textAlign }]}>{t('auth.login.password_label')}</Text>
          <View style={styles.inputRow}>
            <TextInput
              style={[styles.input, styles.flex1, { textAlign }]}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="password"
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
              <Text style={styles.eyeText}>{showPassword ? '🙈' : '👁'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* TOTP field (shown when 2FA required) */}
        {showTotp && (
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { textAlign }]}>Code 2FA</Text>
            <TextInput
              style={[styles.input, { textAlign }]}
              value={totpCode}
              onChangeText={setTotpCode}
              placeholder="000000"
              placeholderTextColor={Colors.placeholder}
              keyboardType="number-pad"
              maxLength={6}
            />
          </View>
        )}

        {/* Forgot password */}
        <TouchableOpacity
          style={styles.forgotBtn}
          onPress={() => navigation.navigate('ForgotPassword')}
        >
          <Text style={styles.forgotText}>{t('auth.login.forgot_password')}</Text>
        </TouchableOpacity>

        {/* Login button */}
        <TouchableOpacity style={styles.submitBtn} onPress={handleLogin} disabled={loading}>
          {loading ? (
            <ActivityIndicator color={Colors.textOnPrimary} />
          ) : (
            <Text style={styles.submitText}>{t('auth.login.submit')}</Text>
          )}
        </TouchableOpacity>

        {/* Register link */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>{t('auth.login.no_account')} </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Register')}>
            <Text style={styles.linkText}>{t('auth.login.register_link')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: Colors.background,
    padding: Spacing.lg,
    justifyContent: 'center',
  },
  title: {
    ...Typography.headlineLarge,
    color: Colors.primary[700],
    marginBottom: Spacing.xs,
  },
  subtitle: {
    ...Typography.bodyLarge,
    color: Colors.textSecondary,
    marginBottom: Spacing.xl,
  },
  fieldGroup: {
    marginBottom: Spacing.md,
  },
  label: {
    ...Typography.labelLarge,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  input: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 14,
    ...Typography.bodyLarge,
    color: Colors.textPrimary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flex1: { flex: 1 },
  eyeBtn: { padding: Spacing.sm, marginLeft: Spacing.xs },
  eyeText: { fontSize: 20 },
  forgotBtn: {
    alignSelf: I18nManager.isRTL ? 'flex-start' : 'flex-end',
    marginBottom: Spacing.lg,
  },
  forgotText: {
    ...Typography.labelLarge,
    color: Colors.primary[500],
  },
  submitBtn: {
    backgroundColor: Colors.primary[500],
    borderRadius: BorderRadius.md,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  submitText: {
    ...Typography.buttonLarge,
    color: Colors.textOnPrimary,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  footerText: {
    ...Typography.bodyMedium,
    color: Colors.textSecondary,
  },
  linkText: {
    ...Typography.bodyMedium,
    color: Colors.primary[500],
    fontWeight: '600',
  },
});
