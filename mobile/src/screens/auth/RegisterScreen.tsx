import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, Alert, ActivityIndicator, I18nManager, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useTranslation } from 'react-i18next';
import type { AuthStackParamList } from '../../types/navigation.types';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme';
import { authApi } from '../../services/api/authApi';

type Nav = StackNavigationProp<AuthStackParamList, 'Register'>;
type Role = 'patient' | 'doctor';

export default function RegisterScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<Nav>();

  const [role, setRole] = useState<Role>('patient');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [loading, setLoading] = useState(false);

  const textAlign = I18nManager.isRTL ? 'right' : 'left';

  const handleRegister = async () => {
    if (!phone || !password || !firstName || !lastName) {
      Alert.alert('', 'Veuillez remplir tous les champs obligatoires');
      return;
    }

    setLoading(true);
    try {
      if (role === 'doctor') {
        await authApi.registerDoctor({
          phone: phone.trim(),
          password,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          role: 'doctor',
          specialty: specialty.trim(),
          license_number: licenseNumber.trim(),
        });
      } else {
        await authApi.register({
          phone: phone.trim(),
          password,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          role: 'patient',
        });
      }

      // Navigate to OTP verification
      navigation.navigate('OTPVerify', { phone: phone.trim(), purpose: 'verify_phone' });
    } catch (err: any) {
      const msg = err.response?.data?.detail || 'Une erreur est survenue';
      Alert.alert('', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={[styles.title, { textAlign }]}>{t('auth.register.title')}</Text>

        {/* Role selector */}
        <View style={styles.roleRow}>
          <TouchableOpacity
            style={[styles.roleBtn, role === 'patient' && styles.roleBtnActive]}
            onPress={() => setRole('patient')}
          >
            <Text style={[styles.roleBtnText, role === 'patient' && styles.roleBtnTextActive]}>
              {t('auth.register.role_patient')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.roleBtn, role === 'doctor' && styles.roleBtnActive]}
            onPress={() => setRole('doctor')}
          >
            <Text style={[styles.roleBtnText, role === 'doctor' && styles.roleBtnTextActive]}>
              {t('auth.register.role_doctor')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Name fields */}
        <View style={styles.row}>
          <View style={[styles.fieldGroup, styles.flex1, styles.mr8]}>
            <Text style={[styles.label, { textAlign }]}>{t('auth.register.first_name')}</Text>
            <TextInput style={[styles.input, { textAlign }]} value={firstName} onChangeText={setFirstName} />
          </View>
          <View style={[styles.fieldGroup, styles.flex1]}>
            <Text style={[styles.label, { textAlign }]}>{t('auth.register.last_name')}</Text>
            <TextInput style={[styles.input, { textAlign }]} value={lastName} onChangeText={setLastName} />
          </View>
        </View>

        {/* Phone */}
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { textAlign }]}>{t('auth.register.phone_label')}</Text>
          <TextInput
            style={[styles.input, { textAlign }]}
            value={phone}
            onChangeText={setPhone}
            placeholder="+212 6XX XXX XXX"
            placeholderTextColor={Colors.placeholder}
            keyboardType="phone-pad"
          />
        </View>

        {/* Password */}
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { textAlign }]}>{t('auth.register.password_label')}</Text>
          <TextInput
            style={[styles.input, { textAlign }]}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
          />
          <Text style={styles.hint}>{t('auth.register.password_hint')}</Text>
        </View>

        {/* Doctor-specific fields */}
        {role === 'doctor' && (
          <>
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { textAlign }]}>Spécialité</Text>
              <TextInput
                style={[styles.input, { textAlign }]}
                value={specialty}
                onChangeText={setSpecialty}
                placeholder="ex: Médecine générale"
                placeholderTextColor={Colors.placeholder}
              />
            </View>
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { textAlign }]}>N° INPE (Ordre des médecins)</Text>
              <TextInput
                style={[styles.input, { textAlign }]}
                value={licenseNumber}
                onChangeText={setLicenseNumber}
                placeholder="INPE-XXXXX"
                placeholderTextColor={Colors.placeholder}
                autoCapitalize="characters"
              />
            </View>
          </>
        )}

        {/* Submit */}
        <TouchableOpacity style={styles.submitBtn} onPress={handleRegister} disabled={loading}>
          {loading ? (
            <ActivityIndicator color={Colors.textOnPrimary} />
          ) : (
            <Text style={styles.submitText}>{t('auth.register.submit')}</Text>
          )}
        </TouchableOpacity>

        {/* Login link */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>{t('auth.register.have_account')} </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Login')}>
            <Text style={styles.linkText}>{t('auth.register.login_link')}</Text>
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
    paddingTop: 60,
  },
  title: {
    ...Typography.headlineLarge,
    color: Colors.primary[700],
    marginBottom: Spacing.lg,
  },
  roleRow: {
    flexDirection: 'row',
    marginBottom: Spacing.lg,
    gap: 12,
  },
  roleBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  roleBtnActive: {
    borderColor: Colors.primary[500],
    backgroundColor: Colors.primary[50],
  },
  roleBtnText: {
    ...Typography.labelLarge,
    color: Colors.textSecondary,
  },
  roleBtnTextActive: {
    color: Colors.primary[600],
    fontWeight: '700',
  },
  row: { flexDirection: 'row' },
  mr8: { marginRight: 8 },
  flex1: { flex: 1 },
  fieldGroup: { marginBottom: Spacing.md },
  label: { ...Typography.labelLarge, color: Colors.textPrimary, marginBottom: Spacing.xs },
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
  hint: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  submitBtn: {
    backgroundColor: Colors.primary[500],
    borderRadius: BorderRadius.md,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  submitText: { ...Typography.buttonLarge, color: Colors.textOnPrimary },
  footer: { flexDirection: 'row', justifyContent: 'center' },
  footerText: { ...Typography.bodyMedium, color: Colors.textSecondary },
  linkText: { ...Typography.bodyMedium, color: Colors.primary[500], fontWeight: '600' },
});
