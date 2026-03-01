import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { consultationApi } from '../../services/api/consultationApi';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import type { Consultation } from '../../types/consultation.types';
import { format } from 'date-fns';

export default function ConsultationListScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<any>();
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadConsultations = async () => {
    try {
      const { data } = await consultationApi.listConsultations();
      setConsultations(data);
    } catch {}
  };

  useEffect(() => { loadConsultations(); }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadConsultations();
    setRefreshing(false);
  };

  const statusColor = (status: string) =>
    Colors.status[status as keyof typeof Colors.status] ?? Colors.gray[400];

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>{t('consultation.title')}</Text>
        <TouchableOpacity
          style={styles.bookBtn}
          onPress={() => navigation.navigate('DoctorSearch')}
        >
          <Text style={styles.bookBtnText}>{t('consultation.book')}</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={consultations}
        keyExtractor={c => c.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{t('home.no_appointments')}</Text>
            <TouchableOpacity style={styles.bookBtnLarge} onPress={() => navigation.navigate('DoctorSearch')}>
              <Text style={styles.bookBtnText}>{t('consultation.book')}</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item: c }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => navigation.navigate('ConsultationDetail', { consultationId: c.id })}
          >
            <View style={styles.cardHeader}>
              <View style={[styles.statusBadge, { backgroundColor: statusColor(c.status) + '20', borderColor: statusColor(c.status) }]}>
                <Text style={[styles.statusText, { color: statusColor(c.status) }]}>
                  {t(`consultation.status.${c.status}`, { defaultValue: c.status })}
                </Text>
              </View>
              <Text style={styles.typeText}>{c.consultation_type}</Text>
            </View>
            <Text style={styles.dateText}>
              {format(new Date(c.scheduled_at), 'dd/MM/yyyy à HH:mm')}
            </Text>
            {c.chief_complaint && (
              <Text style={styles.complaintText} numberOfLines={2}>
                {c.chief_complaint}
              </Text>
            )}
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.lg,
    paddingTop: 56,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: { ...Typography.headlineMedium, color: Colors.textPrimary },
  bookBtn: {
    backgroundColor: Colors.primary[500],
    borderRadius: BorderRadius.md,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  bookBtnLarge: {
    backgroundColor: Colors.primary[500],
    borderRadius: BorderRadius.md,
    paddingVertical: 14,
    paddingHorizontal: 32,
    marginTop: Spacing.md,
  },
  bookBtnText: { ...Typography.buttonMedium, color: Colors.textOnPrimary },
  list: { padding: Spacing.md, paddingBottom: 32 },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyText: { ...Typography.bodyLarge, color: Colors.textSecondary },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    ...Shadows.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xs,
  },
  statusBadge: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusText: { ...Typography.labelMedium },
  typeText: { ...Typography.bodySmall, color: Colors.textSecondary },
  dateText: { ...Typography.bodyLarge, color: Colors.textPrimary, fontWeight: '600', marginBottom: 4 },
  complaintText: { ...Typography.bodySmall, color: Colors.textSecondary },
});
