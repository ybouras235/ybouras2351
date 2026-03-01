import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { ConsultationStackParamList } from '../../types/navigation.types';
import { AvailabilitySlot, Doctor } from '../../types/consultation.types';
import { consultationApi } from '../../services/api/consultationApi';
import { Colors } from '../../theme/colors';
import dayjs from 'dayjs';

type Props = {
  navigation: StackNavigationProp<ConsultationStackParamList, 'BookAppointment'>;
  route: RouteProp<ConsultationStackParamList, 'BookAppointment'>;
};

export const BookAppointmentScreen: React.FC<Props> = ({ navigation, route }) => {
  const { t } = useTranslation();
  const { doctorId, slotId } = route.params;

  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<string | undefined>(slotId);
  const [consultationType, setConsultationType] = useState<'video' | 'audio' | 'chat'>('video');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [doctorData, slotsData] = await Promise.all([
        consultationApi.getDoctorProfile(doctorId),
        consultationApi.getDoctorAvailability(doctorId),
      ]);
      setDoctor(doctorData);
      setSlots(slotsData.filter((s: AvailabilitySlot) => !s.is_booked));
    } catch {
      Alert.alert(t('common.error'), t('consultation.loadError'));
    } finally {
      setLoading(false);
    }
  };

  const handleBook = async () => {
    if (!selectedSlot) {
      Alert.alert(t('common.error'), t('consultation.selectSlotRequired'));
      return;
    }
    if (!chiefComplaint.trim()) {
      Alert.alert(t('common.error'), t('consultation.complaintRequired'));
      return;
    }

    try {
      setSubmitting(true);
      const slot = slots.find(s => s.id === selectedSlot);
      await consultationApi.createConsultation({
        doctor_id: doctorId,
        slot_id: selectedSlot,
        consultation_type: consultationType,
        chief_complaint: chiefComplaint.trim(),
        scheduled_at: slot!.start_time,
      });
      Alert.alert(
        t('consultation.bookingSuccess'),
        t('consultation.bookingSuccessMessage'),
        [{ text: t('common.ok'), onPress: () => navigation.navigate('ConsultationList') }],
      );
    } catch {
      Alert.alert(t('common.error'), t('consultation.bookingError'));
    } finally {
      setSubmitting(false);
    }
  };

  const groupSlotsByDate = () => {
    const groups: Record<string, AvailabilitySlot[]> = {};
    slots.forEach(slot => {
      const date = dayjs(slot.start_time).format('YYYY-MM-DD');
      if (!groups[date]) groups[date] = [];
      groups[date].push(slot);
    });
    return groups;
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary[500]} />
      </View>
    );
  }

  const slotGroups = groupSlotsByDate();

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Doctor summary */}
      {doctor && (
        <View style={styles.doctorCard}>
          <View style={styles.doctorAvatar}>
            <Text style={styles.doctorAvatarText}>
              {doctor.first_name[0]}{doctor.last_name[0]}
            </Text>
          </View>
          <View style={styles.doctorInfo}>
            <Text style={styles.doctorName}>
              Dr. {doctor.first_name} {doctor.last_name}
            </Text>
            <Text style={styles.doctorSpecialty}>
              {doctor.doctor_profile.specialty}
            </Text>
            {doctor.doctor_profile.consultation_fee != null && (
              <Text style={styles.doctorFee}>
                {doctor.doctor_profile.consultation_fee} MAD
              </Text>
            )}
          </View>
        </View>
      )}

      {/* Consultation type */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('consultation.type')}</Text>
        <View style={styles.typeRow}>
          {(['video', 'audio', 'chat'] as const).map(type => (
            <TouchableOpacity
              key={type}
              style={[
                styles.typeChip,
                consultationType === type && styles.typeChipActive,
              ]}
              onPress={() => setConsultationType(type)}
            >
              <Text style={[
                styles.typeChipText,
                consultationType === type && styles.typeChipTextActive,
              ]}>
                {t(`consultation.types.${type}`)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Chief complaint */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('consultation.chiefComplaint')}</Text>
        <TextInput
          style={styles.textArea}
          placeholder={t('consultation.chiefComplaintPlaceholder')}
          placeholderTextColor={Colors.placeholder}
          value={chiefComplaint}
          onChangeText={setChiefComplaint}
          multiline
          numberOfLines={4}
          maxLength={500}
          textAlignVertical="top"
        />
        <Text style={styles.charCount}>{chiefComplaint.length}/500</Text>
      </View>

      {/* Available slots */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('consultation.selectSlot')}</Text>
        {Object.keys(slotGroups).length === 0 ? (
          <Text style={styles.emptyText}>{t('consultation.noSlotsAvailable')}</Text>
        ) : (
          Object.entries(slotGroups).map(([date, dateSlots]) => (
            <View key={date} style={styles.dateGroup}>
              <Text style={styles.dateLabel}>
                {dayjs(date).format('dddd D MMMM YYYY')}
              </Text>
              <View style={styles.slotsRow}>
                {dateSlots.map(slot => (
                  <TouchableOpacity
                    key={slot.id}
                    style={[
                      styles.slotChip,
                      selectedSlot === slot.id && styles.slotChipActive,
                    ]}
                    onPress={() => setSelectedSlot(slot.id)}
                  >
                    <Text style={[
                      styles.slotTime,
                      selectedSlot === slot.id && styles.slotTimeActive,
                    ]}>
                      {dayjs(slot.start_time).format('HH:mm')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))
        )}
      </View>

      {/* Book button */}
      <TouchableOpacity
        style={[styles.bookButton, (submitting || !selectedSlot) && styles.bookButtonDisabled]}
        onPress={handleBook}
        disabled={submitting || !selectedSlot}
      >
        {submitting ? (
          <ActivityIndicator color={Colors.textOnPrimary} />
        ) : (
          <Text style={styles.bookButtonText}>{t('consultation.confirmBooking')}</Text>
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
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  doctorCard: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    margin: 16,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  doctorAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary[100],
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  doctorAvatarText: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.primary[600],
  },
  doctorInfo: {
    flex: 1,
  },
  doctorName: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  doctorSpecialty: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  doctorFee: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary[500],
    marginTop: 4,
  },
  section: {
    backgroundColor: Colors.surface,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 12,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  typeChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    backgroundColor: Colors.surface,
  },
  typeChipActive: {
    borderColor: Colors.primary[500],
    backgroundColor: Colors.primary[50],
  },
  typeChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  typeChipTextActive: {
    color: Colors.primary[600],
    fontWeight: '700',
  },
  textArea: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
    color: Colors.textPrimary,
    minHeight: 100,
  },
  charCount: {
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'right',
    marginTop: 4,
  },
  dateGroup: {
    marginBottom: 16,
  },
  dateLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 8,
    textTransform: 'capitalize',
  },
  slotsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  slotChipActive: {
    borderColor: Colors.primary[500],
    backgroundColor: Colors.primary[500],
  },
  slotTime: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textPrimary,
  },
  slotTimeActive: {
    color: Colors.textOnPrimary,
    fontWeight: '700',
  },
  emptyText: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    paddingVertical: 16,
  },
  bookButton: {
    backgroundColor: Colors.primary[500],
    marginHorizontal: 16,
    marginBottom: 32,
    marginTop: 8,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  bookButtonDisabled: {
    backgroundColor: Colors.primary[200],
  },
  bookButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textOnPrimary,
  },
});

export default BookAppointmentScreen;
