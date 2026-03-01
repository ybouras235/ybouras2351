import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { StackNavigationProp } from '@react-navigation/stack';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { MedicationStackParamList } from '../../types/navigation.types';
import { Medication, TodayReminder } from '../../types/medication.types';
import { medicationApi } from '../../services/api/medicationApi';
import { setMedications, setTodayReminders, updateReminderStatus } from '../../store/slices/medicationSlice';
import { RootState } from '../../store';
import { Colors } from '../../theme/colors';
import dayjs from 'dayjs';

type Props = {
  navigation: StackNavigationProp<MedicationStackParamList, 'MedicationList'>;
};

const AdherenceDot: React.FC<{ status: string }> = ({ status }) => {
  const color =
    status === 'taken' ? Colors.accent[500] :
    status === 'skipped' ? Colors.error :
    status === 'snoozed' ? Colors.warning :
    Colors.gray[300];
  return <View style={[styles.adherenceDot, { backgroundColor: color }]} />;
};

export const MedicationListScreen: React.FC<Props> = ({ navigation }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { medications, todayReminders, isLoading } = useSelector((s: RootState) => s.medications);

  const [refreshing, setRefreshing] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [meds, reminders] = await Promise.all([
        medicationApi.listMedications(),
        medicationApi.getTodayReminders(),
      ]);
      dispatch(setMedications(meds));
      dispatch(setTodayReminders(reminders));
    } catch {
      // silently fail; data may still be in store
    }
  }, [dispatch]);

  useEffect(() => {
    loadData();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleMarkTaken = async (reminder: TodayReminder) => {
    try {
      setMarkingId(reminder.reminder_id);
      await medicationApi.logAdherence({
        medication_id: reminder.medication_id,
        reminder_id: reminder.reminder_id,
        status: 'taken',
        taken_at: new Date().toISOString(),
      });
      dispatch(updateReminderStatus({ reminderId: reminder.reminder_id, status: 'taken' }));
    } finally {
      setMarkingId(null);
    }
  };

  const getReminderForMedication = (medicationId: string): TodayReminder | undefined =>
    todayReminders.find(r => r.medication_id === medicationId);

  const renderMedicationCard = ({ item }: { item: Medication }) => {
    const todayReminder = getReminderForMedication(item.id);

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => navigation.navigate('MedicationDetail', { medicationId: item.id })}
        activeOpacity={0.7}
      >
        <View style={styles.cardLeft}>
          <View style={[styles.medIcon, !item.is_active && styles.medIconInactive]}>
            <Text style={styles.medIconText}>💊</Text>
          </View>
        </View>

        <View style={styles.cardContent}>
          <Text style={styles.medName}>{item.name_fr}</Text>
          {item.dosage && (
            <Text style={styles.medDosage}>
              {item.dosage} {item.dosage_unit}
            </Text>
          )}
          {item.end_date && (
            <Text style={styles.medDates}>
              {t('medication.until')} {dayjs(item.end_date).format('D MMM')}
            </Text>
          )}
          {todayReminder && (
            <View style={styles.reminderRow}>
              <AdherenceDot status={todayReminder.status} />
              <Text style={styles.reminderTime}>
                {dayjs(todayReminder.scheduled_time, 'HH:mm:ss').format('HH:mm')}
              </Text>
              {todayReminder.status === 'pending' && (
                <TouchableOpacity
                  style={styles.takePillButton}
                  onPress={() => handleMarkTaken(todayReminder)}
                  disabled={markingId === todayReminder.reminder_id}
                >
                  {markingId === todayReminder.reminder_id ? (
                    <ActivityIndicator size="small" color={Colors.accent[600]} />
                  ) : (
                    <Text style={styles.takePillText}>{t('medication.markTaken')}</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {item.stock_count != null && item.stock_count <= item.stock_alert_at && (
          <View style={styles.stockAlert}>
            <Text style={styles.stockAlertText}>⚠️ {item.stock_count}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const activeMedications = medications.filter(m => m.is_active);

  return (
    <View style={styles.container}>
      {/* Today's adherence summary */}
      {todayReminders.length > 0 && (
        <View style={styles.summaryBanner}>
          <Text style={styles.summaryTitle}>{t('medication.todaySummary')}</Text>
          <View style={styles.summaryStats}>
            <Text style={styles.summaryStatText}>
              ✅ {todayReminders.filter(r => r.status === 'taken').length}/{todayReminders.length}
            </Text>
          </View>
        </View>
      )}

      {isLoading && medications.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary[500]} />
        </View>
      ) : (
        <FlatList
          data={activeMedications}
          keyExtractor={item => item.id}
          renderItem={renderMedicationCard}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={Colors.primary[500]} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>💊</Text>
              <Text style={styles.emptyTitle}>{t('medication.noMedications')}</Text>
              <Text style={styles.emptySubtitle}>{t('medication.addFirstMedication')}</Text>
            </View>
          }
        />
      )}

      {/* FAB */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('AddMedication')}
      >
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  summaryBanner: {
    backgroundColor: Colors.primary[500],
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  summaryTitle: {
    color: Colors.textOnPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  summaryStats: {
    flexDirection: 'row',
    gap: 8,
  },
  summaryStatText: {
    color: Colors.textOnPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  list: {
    padding: 16,
    paddingBottom: 80,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    marginBottom: 10,
    padding: 14,
    alignItems: 'flex-start',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  cardLeft: {
    marginRight: 12,
  },
  medIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.accent[50],
    justifyContent: 'center',
    alignItems: 'center',
  },
  medIconInactive: {
    backgroundColor: Colors.gray[100],
  },
  medIconText: {
    fontSize: 22,
  },
  cardContent: {
    flex: 1,
  },
  medName: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  medDosage: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  medDates: {
    fontSize: 12,
    color: Colors.textDisabled,
    marginTop: 2,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 6,
  },
  adherenceDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  reminderTime: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  takePillButton: {
    backgroundColor: Colors.accent[50],
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.accent[300],
    marginLeft: 8,
    minWidth: 40,
    alignItems: 'center',
  },
  takePillText: {
    fontSize: 12,
    color: Colors.accent[700],
    fontWeight: '600',
  },
  stockAlert: {
    backgroundColor: Colors.warning + '20',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  stockAlertText: {
    fontSize: 12,
    color: Colors.warning,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 80,
    paddingHorizontal: 32,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary[500],
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: Colors.primary[500],
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
  fabText: {
    fontSize: 28,
    fontWeight: '300',
    color: Colors.textOnPrimary,
    lineHeight: 32,
  },
});

export default MedicationListScreen;
