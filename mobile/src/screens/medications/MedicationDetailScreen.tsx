import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { MedicationStackParamList } from '../../types/navigation.types';
import { Medication } from '../../types/medication.types';
import { medicationApi } from '../../services/api/medicationApi';
import { Colors } from '../../theme/colors';
import dayjs from 'dayjs';

type Props = {
  navigation: StackNavigationProp<MedicationStackParamList, 'MedicationDetail'>;
  route: RouteProp<MedicationStackParamList, 'MedicationDetail'>;
};

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const MedicationDetailScreen: React.FC<Props> = ({ navigation, route }) => {
  const { t } = useTranslation();
  const { medicationId } = route.params;

  const [medication, setMedication] = useState<Medication | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadMedication();
  }, []);

  const loadMedication = async () => {
    try {
      setLoading(true);
      const data = await medicationApi.getMedication(medicationId);
      setMedication(data);
    } catch {
      Alert.alert(t('common.error'), t('medication.loadError'));
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      t('medication.deleteConfirmTitle'),
      t('medication.deleteConfirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              setDeleting(true);
              await medicationApi.deleteMedication(medicationId);
              navigation.goBack();
            } catch {
              Alert.alert(t('common.error'), t('medication.deleteError'));
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary[500]} />
      </View>
    );
  }

  if (!medication) return null;

  const daysRemaining = medication.end_date
    ? dayjs(medication.end_date).diff(dayjs(), 'day')
    : null;

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header card */}
      <View style={styles.headerCard}>
        <View style={styles.medIconLarge}>
          <Text style={styles.medIconText}>💊</Text>
        </View>
        <Text style={styles.medName}>{medication.name_fr}</Text>
        {medication.name_ar && (
          <Text style={styles.medNameAr}>{medication.name_ar}</Text>
        )}
        {medication.dosage && (
          <Text style={styles.dosageBadge}>
            {medication.dosage} {medication.dosage_unit}
          </Text>
        )}
      </View>

      {/* Info section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('medication.details')}</Text>

        <InfoRow label={t('medication.startDate')} value={dayjs(medication.start_date).format('D MMM YYYY')} />
        {medication.end_date && (
          <InfoRow
            label={t('medication.endDate')}
            value={dayjs(medication.end_date).format('D MMM YYYY')}
          />
        )}
        {daysRemaining !== null && (
          <InfoRow
            label={t('medication.daysRemaining')}
            value={daysRemaining > 0 ? `${daysRemaining} ${t('common.days')}` : t('medication.ended')}
            valueColor={daysRemaining <= 3 ? Colors.warning : undefined}
          />
        )}
        {medication.stock_count != null && (
          <InfoRow
            label={t('medication.stock')}
            value={`${medication.stock_count} ${t('common.units')}`}
            valueColor={medication.stock_count <= medication.stock_alert_at ? Colors.warning : undefined}
          />
        )}
        {medication.notes && (
          <InfoRow label={t('medication.notes')} value={medication.notes} />
        )}
      </View>

      {/* Reminders section */}
      {medication.reminders.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('medication.reminders')}</Text>
          {medication.reminders.map((reminder, idx) => (
            <View key={reminder.id} style={styles.reminderRow}>
              <View style={styles.reminderTime}>
                <Text style={styles.reminderTimeText}>
                  {dayjs(reminder.reminder_time, 'HH:mm:ss').format('HH:mm')}
                </Text>
              </View>
              <View style={styles.reminderDays}>
                {DAY_NAMES.map((day, dayIdx) => (
                  <View
                    key={dayIdx}
                    style={[
                      styles.dayDot,
                      reminder.days_of_week.includes(dayIdx) && styles.dayDotActive,
                    ]}
                  >
                    <Text style={[
                      styles.dayDotText,
                      reminder.days_of_week.includes(dayIdx) && styles.dayDotTextActive,
                    ]}>
                      {t(`days.${day.toLowerCase()}`)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Actions */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={styles.statsButton}
          onPress={() => navigation.navigate('AdherenceStats', { medicationId })}
        >
          <Text style={styles.statsButtonText}>📊 {t('medication.viewStats')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.deleteButton}
          onPress={handleDelete}
          disabled={deleting}
        >
          {deleting ? (
            <ActivityIndicator size="small" color={Colors.error} />
          ) : (
            <Text style={styles.deleteButtonText}>🗑️ {t('common.delete')}</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const InfoRow: React.FC<{ label: string; value: string; valueColor?: string }> = ({
  label,
  value,
  valueColor,
}) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={[styles.infoValue, valueColor ? { color: valueColor } : null]}>{value}</Text>
  </View>
);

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
  headerCard: {
    backgroundColor: Colors.surface,
    alignItems: 'center',
    padding: 24,
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  medIconLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.accent[50],
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  medIconText: {
    fontSize: 40,
  },
  medName: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  medNameAr: {
    fontSize: 18,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  dosageBadge: {
    backgroundColor: Colors.primary[50],
    color: Colors.primary[600],
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 10,
    overflow: 'hidden',
  },
  section: {
    backgroundColor: Colors.surface,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  infoLabel: {
    fontSize: 14,
    color: Colors.textSecondary,
    flex: 1,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textPrimary,
    flex: 1.5,
    textAlign: 'right',
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
    gap: 12,
  },
  reminderTime: {
    backgroundColor: Colors.primary[500],
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    minWidth: 60,
    alignItems: 'center',
  },
  reminderTimeText: {
    color: Colors.textOnPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  reminderDays: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  dayDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayDotActive: {
    backgroundColor: Colors.primary[100],
    borderColor: Colors.primary[300],
  },
  dayDotText: {
    fontSize: 9,
    fontWeight: '600',
    color: Colors.gray[400],
  },
  dayDotTextActive: {
    color: Colors.primary[700],
  },
  actionsRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 40,
    gap: 12,
  },
  statsButton: {
    flex: 1,
    backgroundColor: Colors.primary[50],
    borderWidth: 1.5,
    borderColor: Colors.primary[200],
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  statsButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary[600],
  },
  deleteButton: {
    flex: 1,
    backgroundColor: Colors.error + '10',
    borderWidth: 1.5,
    borderColor: Colors.error + '40',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  deleteButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.error,
  },
});

export default MedicationDetailScreen;
