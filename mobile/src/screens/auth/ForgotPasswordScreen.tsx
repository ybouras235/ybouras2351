import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useTranslation } from 'react-i18next';
import type { AuthStackParamList } from '../../types/navigation.types';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme';
import { authApi } from '../../services/api/authApi';

type Nav = StackNavigationProp<AuthStackParamList, 'ForgotPassword'>;

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<Nav>();
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSend = async () => {
    if (!phone.trim()) return;
    setLoading(true);
    try {
      await authApi.forgotPassword(phone.trim());
      Alert.alert('', 'Si ce numéro est enregistré, un code vous a été envoyé.', [
        {
          text: 'OK',
          onPress: () =>
            navigation.navigate('OTPVerify', { phone: phone.trim(), purpose: 'reset_password' }),
        },
      ]);
    } catch {
      Alert.alert('', 'Une erreur est survenue');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
        <Text style={styles.backText}>← {t('common.back')}</Text>
      </TouchableOpacity>
      <Text style={styles.title}>{t('auth.forgot_password.title')}</Text>
      <Text style={styles.description}>{t('auth.forgot_password.description')}</Text>

      <TextInput
        style={styles.input}
        value={phone}
        onChangeText={setPhone}
        placeholder="+212 6XX XXX XXX"
        placeholderTextColor={Colors.placeholder}
        keyboardType="phone-pad"
        autoFocus
      />

      <TouchableOpacity style={styles.submitBtn} onPress={handleSend} disabled={loading}>
        {loading ? (
          <ActivityIndicator color={Colors.textOnPrimary} />
        ) : (
          <Text style={styles.submitText}>{t('auth.forgot_password.submit')}</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    padding: Spacing.lg,
    paddingTop: 60,
  },
  backBtn: { marginBottom: Spacing.xl },
  backText: { ...Typography.labelLarge, color: Colors.primary[500] },
  title: { ...Typography.headlineLarge, color: Colors.primary[700], marginBottom: Spacing.md },
  description: {
    ...Typography.bodyLarge,
    color: Colors.textSecondary,
    marginBottom: Spacing.xl,
    lineHeight: 24,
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
    marginBottom: Spacing.lg,
  },
  submitBtn: {
    backgroundColor: Colors.primary[500],
    borderRadius: BorderRadius.md,
    paddingVertical: 16,
    alignItems: 'center',
  },
  submitText: { ...Typography.buttonLarge, color: Colors.textOnPrimary },
});
