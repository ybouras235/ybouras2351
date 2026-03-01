import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator, I18nManager,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { StackNavigationProp, RouteProp } from '@react-navigation/stack';
import { useTranslation } from 'react-i18next';
import type { AuthStackParamList } from '../../types/navigation.types';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme';
import { authApi } from '../../services/api/authApi';

type Nav = StackNavigationProp<AuthStackParamList, 'OTPVerify'>;
type Route = RouteProp<AuthStackParamList, 'OTPVerify'>;

const RESEND_COOLDOWN = 60; // seconds

export default function OTPVerifyScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { phone, purpose } = route.params;

  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState(RESEND_COOLDOWN);
  const [canResend, setCanResend] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval>>();

  useEffect(() => {
    startCountdown();
    return () => clearInterval(timerRef.current);
  }, []);

  const startCountdown = () => {
    setCountdown(RESEND_COOLDOWN);
    setCanResend(false);
    timerRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          setCanResend(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleVerify = async () => {
    if (code.length !== 6) {
      Alert.alert('', 'Le code doit être composé de 6 chiffres');
      return;
    }

    setLoading(true);
    try {
      await authApi.verifyOTP(phone, code, purpose);
      Alert.alert('✓', 'Vérification réussie!', [
        { text: 'OK', onPress: () => navigation.navigate('Login') },
      ]);
    } catch (err: any) {
      const msg = err.response?.data?.detail || 'Code invalide ou expiré';
      Alert.alert('', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!canResend) return;
    try {
      await authApi.resendOTP(phone);
      startCountdown();
      Alert.alert('', 'Code renvoyé');
    } catch {
      Alert.alert('', 'Erreur lors de l\'envoi');
    }
  };

  const textAlign = I18nManager.isRTL ? 'right' : 'left';

  return (
    <View style={styles.container}>
      <Text style={[styles.title, { textAlign }]}>{t('auth.otp.title')}</Text>
      <Text style={[styles.description, { textAlign }]}>
        {t('auth.otp.description', { phone })}
      </Text>

      <TextInput
        style={styles.codeInput}
        value={code}
        onChangeText={text => setCode(text.replace(/\D/g, '').slice(0, 6))}
        placeholder="000000"
        placeholderTextColor={Colors.placeholder}
        keyboardType="number-pad"
        maxLength={6}
        textAlign="center"
        autoFocus
      />

      <TouchableOpacity style={styles.submitBtn} onPress={handleVerify} disabled={loading}>
        {loading ? (
          <ActivityIndicator color={Colors.textOnPrimary} />
        ) : (
          <Text style={styles.submitText}>{t('auth.otp.submit')}</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity onPress={handleResend} disabled={!canResend}>
        <Text style={[styles.resendText, !canResend && styles.resendDisabled]}>
          {canResend
            ? t('auth.otp.resend')
            : t('auth.otp.resend_in', { seconds: countdown })}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    padding: Spacing.lg,
    paddingTop: 80,
    alignItems: 'center',
  },
  title: {
    ...Typography.headlineLarge,
    color: Colors.primary[700],
    marginBottom: Spacing.md,
    alignSelf: 'stretch',
  },
  description: {
    ...Typography.bodyLarge,
    color: Colors.textSecondary,
    marginBottom: Spacing.xl,
    alignSelf: 'stretch',
    lineHeight: 24,
  },
  codeInput: {
    width: 200,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.primary[300],
    borderRadius: BorderRadius.lg,
    paddingVertical: 16,
    fontSize: 32,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: 12,
    marginBottom: Spacing.xl,
  },
  submitBtn: {
    backgroundColor: Colors.primary[500],
    borderRadius: BorderRadius.md,
    paddingVertical: 16,
    paddingHorizontal: 48,
    alignItems: 'center',
    marginBottom: Spacing.lg,
    width: '100%',
  },
  submitText: { ...Typography.buttonLarge, color: Colors.textOnPrimary },
  resendText: {
    ...Typography.labelLarge,
    color: Colors.primary[500],
  },
  resendDisabled: {
    color: Colors.textDisabled,
  },
});
