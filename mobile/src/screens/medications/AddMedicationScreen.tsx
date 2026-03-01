import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Switch,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { StackNavigationProp } from '@react-navigation/stack';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { MedicationStackParamList } from '../../types/navigation.types';
import { medicationApi } from '../../services/api/medicationApi';
import { Colors } from '../../theme/colors';
import dayjs from 'dayjs';

type Props = {
  navigation: StackNavigationProp<MedicationStackParamList, 'AddMedication'>;
};

const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DOSAGE_UNITS = ['mg', 'ml', 'g', 'µg', 'UI', 'cp', 'gél', 'sach'];

interface ReminderConfig {
  time: string;
  days: number[];
}

export const AddMedicationScreen: React.FC<Props> = ({ navigation }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();

  const [nameFr, setNameFr] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [dosage, setDosage] = useState('');
  const [dosageUnit, setDosageUnit] = useState('mg');
  const [startDate, setStartDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [endDate, setEndDate] = useState('');
  const [notes, setNotes] = useState('');
  const [stockCount, setStockCount] = useState('');
  const [stockAlertAt, setStockAlertAt] = useState('5');
  const [reminders, setReminders] = useState<ReminderConfig[]>([
    { time: '08:00', days: [0, 1, 2, 3, 4, 5, 6] },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const handleAddReminder = () => {
    setReminders(prev => [...prev, { time: '12:00', days: [0, 1, 2, 3, 4, 5, 6] }]);
  };

  const handleRemoveReminder = (idx: number) => {
    setReminders(prev => prev.filter((_, i) => i !== idx));
  };

  const handleReminderTimeChange = (idx: number, time: string) => {
    setReminders(prev => prev.map((r, i) => i === idx ? { ...r, time } : r));
  };

  const handleToggleDay = (reminderIdx: number, day: number) => {
    setReminders(prev => prev.map((r, i) => {
      if (i !== reminderIdx) return r;
      const days = r.days.includes(day)
        ? r.days.filter(d => d !== day)
        : [...r.days, day].sort();
      return { ...r, days };
    }));
  };

  const handleSubmit = async () => {
    if (!nameFr.trim()) {
      Alert.alert(t('common.error'), t('medication.nameRequired'));
      return;
    }

    try {
      setSubmitting(true);
      await medicationApi.createMedication({
        name_fr: nameFr.trim(),
        name_ar: nameAr.trim() || undefined,
        dosage: dosage.trim() || undefined,
        dosage_unit: dosageUnit,
        start_date: startDate,
        end_date: endDate || undefined,
        notes: notes.trim() || undefined,
        stock_count: stockCount ? parseInt(stockCount, 10) : undefined,
        stock_alert_at: parseInt(stockAlertAt, 10) || 5,
        reminders: reminders.map(r => ({
          reminder_time: r.time,
          days_of_week: r.days,
        })),
      });
      navigation.goBack();
    } catch {
      Alert.alert(t('common.error'), t('medication.createError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Medication info */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('medication.medicationInfo')}</Text>

        <Text style={styles.label}>{t('medication.nameFr')} *</Text>
        <TextInput
          style={styles.input}
          placeholder={t('medication.nameFrPlaceholder')}
          placeholderTextColor={Colors.placeholder}
          value={nameFr}
          onChangeText={setNameFr}
          autoCapitalize="words"
        />

        <Text style={styles.label}>{t('medication.nameAr')}</Text>
        <TextInput
          style={[styles.input, styles.inputRtl]}
          placeholder={t('medication.nameArPlaceholder')}
          placeholderTextColor={Colors.placeholder}
          value={nameAr}
          onChangeText={setNameAr}
          textAlign="right"
        />

        <View style={styles.row}>
          <View style={styles.flex1}>
            <Text style={styles.label}>{t('medication.dosage')}</Text>
            <TextInput
              style={styles.input}
              placeholder="500"
              placeholderTextColor={Colors.placeholder}
              value={dosage}
              onChangeText={setDosage}
              keyboardType="decimal-pad"
            />
          </View>
          <View style={[styles.flex1, { marginLeft: 12 }]}>
            <Text style={styles.label}>{t('medication.unit')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.unitRow}>
                {DOSAGE_UNITS.map(unit => (
                  <TouchableOpacity
                    key={unit}
                    style={[styles.unitChip, dosageUnit === unit && styles.unitChipActive]}
                    onPress={() => setDosageUnit(unit)}
                  >
                    <Text style={[styles.unitText, dosageUnit === unit && styles.unitTextActive]}>
                      {unit}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          </View>
        </View>

        <View style={styles.row}>
          <View style={styles.flex1}>
            <Text style={styles.label}>{t('medication.startDate')}</Text>
            <TextInput
              style={styles.input}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={Colors.placeholder}
              value={startDate}
              onChangeText={setStartDate}
            />
          </View>
          <View style={[styles.flex1, { marginLeft: 12 }]}>
            <Text style={styles.label}>{t('medication.endDate')}</Text>
            <TextInput
              style={styles.input}
              placeholder={t('medication.optional')}
              placeholderTextColor={Colors.placeholder}
              value={endDate}
              onChangeText={setEndDate}
            />
          </View>
        </View>

        <Text style={styles.label}>{t('medication.notes')}</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          placeholder={t('medication.notesPlaceholder')}
          placeholderTextColor={Colors.placeholder}
          value={notes}
          onChangeText={setNotes}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />
      </View>

      {/* Stock tracking */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('medication.stockTracking')}</Text>
        <View style={styles.row}>
          <View style={styles.flex1}>
            <Text style={styles.label}>{t('medication.currentStock')}</Text>
            <TextInput
              style={styles.input}
              placeholder="30"
              placeholderTextColor={Colors.placeholder}
              value={stockCount}
              onChangeText={setStockCount}
              keyboardType="number-pad"
            />
          </View>
          <View style={[styles.flex1, { marginLeft: 12 }]}>
            <Text style={styles.label}>{t('medication.alertAt')}</Text>
            <TextInput
              style={styles.input}
              placeholder="5"
              placeholderTextColor={Colors.placeholder}
              value={stockAlertAt}
              onChangeText={setStockAlertAt}
              keyboardType="number-pad"
            />
          </View>
        </View>
      </View>

      {/* Reminders */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t('medication.reminders')}</Text>
          <TouchableOpacity onPress={handleAddReminder} style={styles.addReminderButton}>
            <Text style={styles.addReminderText}>+ {t('medication.addReminder')}</Text>
          </TouchableOpacity>
        </View>

        {reminders.map((reminder, idx) => (
          <View key={idx} style={styles.reminderCard}>
            <View style={styles.reminderHeader}>
              <Text style={styles.reminderLabel}>
                {t('medication.reminder')} {idx + 1}
              </Text>
              {reminders.length > 1 && (
                <TouchableOpacity onPress={() => handleRemoveReminder(idx)}>
                  <Text style={styles.removeText}>{t('common.remove')}</Text>
                </TouchableOpacity>
              )}
            </View>

            <Text style={styles.label}>{t('medication.reminderTime')}</Text>
            <TextInput
              style={styles.input}
              placeholder="HH:MM"
              placeholderTextColor={Colors.placeholder}
              value={reminder.time}
              onChangeText={time => handleReminderTimeChange(idx, time)}
              keyboardType="numbers-and-punctuation"
            />

            <Text style={styles.label}>{t('medication.daysOfWeek')}</Text>
            <View style={styles.daysRow}>
              {DAYS_OF_WEEK.map((day, dayIdx) => (
                <TouchableOpacity
                  key={dayIdx}
                  style={[styles.dayChip, reminder.days.includes(dayIdx) && styles.dayChipActive]}
                  onPress={() => handleToggleDay(idx, dayIdx)}
                >
                  <Text style={[styles.dayText, reminder.days.includes(dayIdx) && styles.dayTextActive]}>
                    {t(`days.${day.toLowerCase()}`)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}
      </View>

      {/* Submit */}
      <TouchableOpacity
        style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
        onPress={handleSubmit}
        disabled={submitting}
      >
        {submitting ? (
          <ActivityIndicator color={Colors.textOnPrimary} />
        ) : (
          <Text style={styles.submitButtonText}>{t('medication.addMedication')}</Text>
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
  section: {
    backgroundColor: Colors.surface,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    padding: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.textSecondary,
    marginBottom: 4,
    marginTop: 8,
  },
  input: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: Colors.textPrimary,
    backgroundColor: Colors.surface,
  },
  inputRtl: {
    textAlign: 'right',
  },
  textArea: {
    minHeight: 80,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  flex1: {
    flex: 1,
  },
  unitRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  unitChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  unitChipActive: {
    borderColor: Colors.primary[500],
    backgroundColor: Colors.primary[50],
  },
  unitText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  unitTextActive: {
    color: Colors.primary[600],
    fontWeight: '700',
  },
  addReminderButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: Colors.primary[50],
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.primary[200],
  },
  addReminderText: {
    fontSize: 13,
    color: Colors.primary[600],
    fontWeight: '600',
  },
  reminderCard: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
  },
  reminderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  reminderLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  removeText: {
    fontSize: 13,
    color: Colors.error,
    fontWeight: '500',
  },
  daysRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  dayChip: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayChipActive: {
    borderColor: Colors.primary[500],
    backgroundColor: Colors.primary[500],
  },
  dayText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  dayTextActive: {
    color: Colors.textOnPrimary,
  },
  submitButton: {
    backgroundColor: Colors.primary[500],
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 40,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: Colors.primary[200],
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textOnPrimary,
  },
});

export default AddMedicationScreen;
