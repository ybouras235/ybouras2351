import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TextInput, FlatList, TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { consultationApi } from '../../services/api/consultationApi';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import type { Doctor } from '../../types/consultation.types';

export default function DoctorSearchScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<any>();
  const [query, setQuery] = useState('');
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const search = useCallback(async () => {
    setLoading(true);
    setSearched(true);
    try {
      const { data } = await consultationApi.searchDoctors({ specialty: query });
      setDoctors(data.items);
    } catch {
      setDoctors([]);
    } finally {
      setLoading(false);
    }
  }, [query]);

  // Load all doctors on mount
  React.useEffect(() => {
    search();
  }, []);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{t('consultation.search_doctors')}</Text>
      </View>

      {/* Search bar */}
      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder={t('consultation.filter_specialty')}
          placeholderTextColor={Colors.placeholder}
          returnKeyType="search"
          onSubmitEditing={search}
        />
        <TouchableOpacity style={styles.searchBtn} onPress={search}>
          <Text style={styles.searchBtnText}>{t('common.search')}</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={Colors.primary[500]} />
      ) : (
        <FlatList
          data={doctors}
          keyExtractor={d => d.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            searched ? (
              <Text style={styles.emptyText}>Aucun médecin trouvé</Text>
            ) : null
          }
          renderItem={({ item: d }) => (
            <TouchableOpacity
              style={styles.doctorCard}
              onPress={() =>
                navigation.navigate('DoctorProfile', { doctorId: d.doctor_profile.id })
              }
            >
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarText}>
                  {d.first_name[0]}{d.last_name[0]}
                </Text>
              </View>
              <View style={styles.flex1}>
                <Text style={styles.doctorName}>Dr. {d.first_name} {d.last_name}</Text>
                <Text style={styles.doctorSpecialty}>{d.doctor_profile.specialty}</Text>
                {d.doctor_profile.city && (
                  <Text style={styles.doctorCity}>📍 {d.doctor_profile.city}</Text>
                )}
                <View style={styles.metaRow}>
                  <Text style={styles.rating}>⭐ {d.doctor_profile.rating.toFixed(1)}</Text>
                  {d.doctor_profile.consultation_fee && (
                    <Text style={styles.fee}>
                      {t('consultation.doctor_fee', { fee: d.doctor_profile.consultation_fee })}
                    </Text>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.lg,
    paddingTop: 56,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: Spacing.md,
  },
  backBtn: { padding: 4 },
  backText: { fontSize: 24, color: Colors.primary[500] },
  title: { ...Typography.headlineMedium, color: Colors.textPrimary },
  searchRow: {
    flexDirection: 'row',
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  searchBtn: {
    backgroundColor: Colors.primary[500],
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
  },
  searchBtnText: { ...Typography.buttonMedium, color: Colors.textOnPrimary },
  list: { padding: Spacing.md, paddingBottom: 32 },
  emptyText: {
    ...Typography.bodyLarge,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 40,
  },
  doctorCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    ...Shadows.sm,
  },
  avatarPlaceholder: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.primary[100],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  avatarText: { ...Typography.headlineSmall, color: Colors.primary[600] },
  flex1: { flex: 1 },
  doctorName: { ...Typography.bodyLarge, color: Colors.textPrimary, fontWeight: '700' },
  doctorSpecialty: { ...Typography.bodyMedium, color: Colors.primary[500], marginTop: 2 },
  doctorCity: { ...Typography.bodySmall, color: Colors.textSecondary, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  rating: { ...Typography.labelMedium, color: Colors.textSecondary },
  fee: { ...Typography.labelMedium, color: Colors.accent[600], fontWeight: '600' },
});
