import React, { useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, I18nManager,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import type { RootState } from '../../store';
import { setTodayReminders } from '../../store/slices/medicationSlice';
import { setConsultations } from '../../store/slices/consultationSlice';
import { medicationApi } from '../../services/api/medicationApi';
import { consultationApi } from '../../services/api/consultationApi';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { format } from 'date-fns';

export default function HomeScreen() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigation = useNavigation<any>();

  const user = useSelector((state: RootState) => state.auth.user);
  const reminders = useSelector((state: RootState) => state.medication.todayReminders);
  const upcoming = useSelector((state: RootState) => state.consultation.upcoming);
  const [refreshing, setRefreshing] = React.useState(false);

  const loadData = useCallback(async () => {
    try {
      const [remindersResp, consultationsResp] = await Promise.all([
        medicationApi.getTodayReminders(),
        consultationApi.listConsultations({ status: 'confirmed' }),
      ]);
      dispatch(setTodayReminders(remindersResp.data));
      dispatch(setConsultations({ upcoming: consultationsResp.data.slice(0, 3), history: [] }));
    } catch (e) {
      // Silent fail on home screen
    }
  }, [dispatch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const pendingReminders = reminders.filter(r => r.status === 'pending');
  const textAlign = I18nManager.isRTL ? 'right' : 'left';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {/* Welcome header */}
      <View style={styles.header}>
        <Text style={[styles.welcome, { textAlign }]}>
          {t('home.welcome', { name: user?.first_name ?? '' })}
        </Text>
        <Text style={[styles.date, { textAlign }]}>
          {format(new Date(), 'EEEE d MMMM yyyy')}
        </Text>
      </View>

      {/* Upcoming consultations */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { textAlign }]}>{t('home.upcoming_appointments')}</Text>
        {upcoming.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>{t('home.no_appointments')}</Text>
            <TouchableOpacity
              style={styles.bookBtn}
              onPress={() => navigation.navigate('Consultations', { screen: 'DoctorSearch' })}
            >
              <Text style={styles.bookBtnText}>{t('home.book_now')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          upcoming.map(c => (
            <TouchableOpacity
              key={c.id}
              style={styles.appointmentCard}
              onPress={() =>
                navigation.navigate('Consultations', {
                  screen: 'ConsultationDetail',
                  params: { consultationId: c.id },
                })
              }
            >
              <View style={[styles.statusDot, { backgroundColor: Colors.status[c.status as keyof typeof Colors.status] ?? Colors.gray[400] }]} />
              <View style={styles.flex1}>
                <Text style={styles.appointmentDate}>
                  {format(new Date(c.scheduled_at), 'dd/MM/yyyy à HH:mm')}
                </Text>
                <Text style={styles.appointmentType}>{c.consultation_type} — {c.status}</Text>
              </View>
            </TouchableOpacity>
          ))
        )}
      </View>

      {/* Today's medication reminders */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { textAlign }]}>{t('home.todays_medications')}</Text>
        {pendingReminders.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>{t('medication.no_reminders_today')}</Text>
          </View>
        ) : (
          pendingReminders.map(r => (
            <View key={r.reminder_id} style={styles.reminderCard}>
              <View style={styles.reminderTime}>
                <Text style={styles.reminderTimeText}>{r.scheduled_time}</Text>
              </View>
              <View style={styles.flex1}>
                <Text style={styles.reminderName}>{r.medication_name_fr}</Text>
                {r.dosage && (
                  <Text style={styles.reminderDosage}>{r.dosage}</Text>
                )}
              </View>
              <TouchableOpacity
                style={styles.takenBtn}
                onPress={() =>
                  navigation.navigate('Medications', { screen: 'MedicationList' })
                }
              >
                <Text style={styles.takenBtnText}>{t('medication.taken')}</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.lg, paddingBottom: 32 },
  header: {
    marginBottom: Spacing.xl,
    paddingTop: 48,
  },
  welcome: {
    ...Typography.headlineLarge,
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  date: {
    ...Typography.bodyMedium,
    color: Colors.textSecondary,
  },
  section: { marginBottom: Spacing.xl },
  sectionTitle: {
    ...Typography.headlineSmall,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    alignItems: 'center',
    ...Shadows.sm,
  },
  emptyText: {
    ...Typography.bodyMedium,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
  },
  bookBtn: {
    backgroundColor: Colors.primary[500],
    borderRadius: BorderRadius.md,
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  bookBtnText: { ...Typography.buttonMedium, color: Colors.textOnPrimary },
  appointmentCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    ...Shadows.sm,
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: Spacing.md,
  },
  flex1: { flex: 1 },
  appointmentDate: { ...Typography.labelLarge, color: Colors.textPrimary },
  appointmentType: { ...Typography.bodySmall, color: Colors.textSecondary, marginTop: 2 },
  reminderCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    ...Shadows.sm,
  },
  reminderTime: {
    backgroundColor: Colors.primary[50],
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    marginRight: Spacing.md,
  },
  reminderTimeText: { ...Typography.labelLarge, color: Colors.primary[600] },
  reminderName: { ...Typography.bodyLarge, color: Colors.textPrimary, fontWeight: '600' },
  reminderDosage: { ...Typography.bodySmall, color: Colors.textSecondary },
  takenBtn: {
    backgroundColor: Colors.accent[500],
    borderRadius: BorderRadius.md,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  takenBtnText: { ...Typography.buttonMedium, color: Colors.textOnPrimary, fontSize: 13 },
});
