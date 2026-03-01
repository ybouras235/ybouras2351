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
import { ConsultationStackParamList } from '../../types/navigation.types';
import { Consultation, Prescription } from '../../types/consultation.types';
import { consultationApi } from '../../services/api/consultationApi';
import { Colors } from '../../theme/colors';
import dayjs from 'dayjs';

type Props = {
  navigation: StackNavigationProp<ConsultationStackParamList, 'ConsultationDetail'>;
  route: RouteProp<ConsultationStackParamList, 'ConsultationDetail'>;
};

const statusColors: Record<string, string> = {
  pending: Colors.status.pending,
  confirmed: Colors.status.confirmed,
  in_progress: Colors.status.in_progress,
  completed: Colors.status.completed,
  cancelled: Colors.status.cancelled,
};

export const ConsultationDetailScreen: React.FC<Props> = ({ navigation, route }) => {
  const { t } = useTranslation();
  const { consultationId } = route.params;

  const [consultation, setConsultation] = useState<Consultation | null>(null);
  const [prescription, setPrescription] = useState<Prescription | null>(null);
  const [loading, setLoading] = useState(true);
  const [reviewText, setReviewText] = useState('');
  const [rating, setRating] = useState(0);
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await consultationApi.getConsultation(consultationId);
      setConsultation(data.consultation);
      if (data.prescription) setPrescription(data.prescription);
    } catch {
      Alert.alert(t('common.error'), t('consultation.loadError'));
    } finally {
      setLoading(false);
    }
  };

  const handleJoinCall = async () => {
    if (!consultation) return;
    try {
      const tokenData = await consultationApi.getVideoToken(consultationId);
      navigation.navigate('ConsultationRoom', {
        consultationId,
        roomId: tokenData.room_id,
        token: tokenData.token,
      });
    } catch {
      Alert.alert(t('common.error'), t('consultation.tokenError'));
    }
  };

  const handleSubmitReview = async () => {
    if (rating === 0) {
      Alert.alert(t('common.error'), t('consultation.ratingRequired'));
      return;
    }
    try {
      setSubmittingReview(true);
      await consultationApi.submitReview(consultationId, { rating, comment: reviewText });
      Alert.alert(t('common.success'), t('consultation.reviewSubmitted'));
    } catch {
      Alert.alert(t('common.error'), t('consultation.reviewError'));
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary[500]} />
      </View>
    );
  }

  if (!consultation) return null;

  const isJoinable = ['confirmed', 'in_progress'].includes(consultation.status);
  const isCompleted = consultation.status === 'completed';

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Status badge */}
      <View style={styles.header}>
        <View style={[styles.statusBadge, { backgroundColor: statusColors[consultation.status] + '20' }]}>
          <View style={[styles.statusDot, { backgroundColor: statusColors[consultation.status] }]} />
          <Text style={[styles.statusText, { color: statusColors[consultation.status] }]}>
            {t(`consultation.status.${consultation.status}`)}
          </Text>
        </View>
        <Text style={styles.consultationType}>
          {t(`consultation.types.${consultation.consultation_type}`)}
        </Text>
      </View>

      {/* Info card */}
      <View style={styles.card}>
        <InfoRow
          label={t('consultation.scheduledAt')}
          value={dayjs(consultation.scheduled_at).format('dddd D MMMM YYYY, HH:mm')}
        />
        {consultation.started_at && (
          <InfoRow
            label={t('consultation.startedAt')}
            value={dayjs(consultation.started_at).format('HH:mm')}
          />
        )}
        {consultation.duration_seconds && (
          <InfoRow
            label={t('consultation.duration')}
            value={`${Math.round(consultation.duration_seconds / 60)} ${t('common.minutes')}`}
          />
        )}
        {consultation.chief_complaint && (
          <InfoRow
            label={t('consultation.chiefComplaint')}
            value={consultation.chief_complaint}
          />
        )}
      </View>

      {/* Join call button */}
      {isJoinable && (
        <TouchableOpacity style={styles.joinButton} onPress={handleJoinCall}>
          <Text style={styles.joinButtonText}>{t('consultation.joinCall')}</Text>
        </TouchableOpacity>
      )}

      {/* Prescription */}
      {prescription && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('consultation.prescription')}</Text>
          <View style={styles.card}>
            <Text style={styles.prescriptionDate}>
              {t('consultation.issuedAt')}: {dayjs(prescription.issued_at).format('D MMM YYYY')}
            </Text>
            {prescription.items.map((item, idx) => (
              <View key={idx} style={styles.prescriptionItem}>
                <Text style={styles.medicationName}>{item.medication_name_fr}</Text>
                {item.dosage && (
                  <Text style={styles.medicationDetail}>{item.dosage}</Text>
                )}
                {item.frequency && (
                  <Text style={styles.medicationDetail}>{item.frequency}</Text>
                )}
                {item.duration_days && (
                  <Text style={styles.medicationDetail}>
                    {item.duration_days} {t('common.days')}
                  </Text>
                )}
                {item.instructions_fr && (
                  <Text style={styles.medicationInstructions}>{item.instructions_fr}</Text>
                )}
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Review section */}
      {isCompleted && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('consultation.rateConsultation')}</Text>
          <View style={styles.card}>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map(star => (
                <TouchableOpacity
                  key={star}
                  onPress={() => setRating(star)}
                  style={styles.starButton}
                >
                  <Text style={[styles.star, star <= rating && styles.starActive]}>
                    ★
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              style={[styles.reviewButton, submittingReview && styles.reviewButtonDisabled]}
              onPress={handleSubmitReview}
              disabled={submittingReview}
            >
              {submittingReview ? (
                <ActivityIndicator color={Colors.textOnPrimary} size="small" />
              ) : (
                <Text style={styles.reviewButtonText}>{t('consultation.submitReview')}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}
    </ScrollView>
  );
};

const InfoRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue}>{value}</Text>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
  },
  consultationType: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  card: {
    backgroundColor: Colors.surface,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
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
    color: Colors.textPrimary,
    fontWeight: '500',
    flex: 2,
    textAlign: 'right',
  },
  joinButton: {
    backgroundColor: Colors.primary[500],
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  joinButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textOnPrimary,
  },
  section: {
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginHorizontal: 16,
    marginBottom: 8,
    marginTop: 8,
  },
  prescriptionDate: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: 12,
  },
  prescriptionItem: {
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary[300],
    paddingLeft: 12,
    marginBottom: 12,
  },
  medicationName: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  medicationDetail: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  medicationInstructions: {
    fontSize: 13,
    color: Colors.primary[600],
    fontStyle: 'italic',
    marginTop: 4,
  },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 16,
    gap: 8,
  },
  starButton: {
    padding: 4,
  },
  star: {
    fontSize: 36,
    color: Colors.gray[300],
  },
  starActive: {
    color: '#FFC107',
  },
  reviewButton: {
    backgroundColor: Colors.primary[500],
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  reviewButtonDisabled: {
    backgroundColor: Colors.primary[200],
  },
  reviewButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textOnPrimary,
  },
});

export default ConsultationDetailScreen;
