import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/stack';
import { useTranslation } from 'react-i18next';
import { consultationApi } from '../../services/api/consultationApi';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import type { Doctor, AvailabilitySlot } from '../../types/consultation.types';
import type { ConsultationStackParamList } from '../../types/navigation.types';
import { format } from 'date-fns';

type Route = RouteProp<ConsultationStackParamList, 'DoctorProfile'>;

export default function DoctorProfileScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<any>();
  const route = useRoute<Route>();
  const { doctorId } = route.params;

  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [docResp, slotsResp] = await Promise.all([
          consultationApi.getDoctorProfile(doctorId),
          consultationApi.getDoctorAvailability(doctorId),
        ]);
        setDoctor(docResp.data);
        setSlots(slotsResp.data);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [doctorId]);

  if (loading) return <ActivityIndicator style={styles.loader} color={Colors.primary[500]} />;
  if (!doctor) return null;

  const dp = doctor.doctor_profile;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Back button */}
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
        <Text style={styles.backText}>← {t('common.back')}</Text>
      </TouchableOpacity>

      {/* Doctor card */}
      <View style={styles.card}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{doctor.first_name[0]}{doctor.last_name[0]}</Text>
        </View>
        <Text style={styles.name}>Dr. {doctor.first_name} {doctor.last_name}</Text>
        <Text style={styles.specialty}>{dp.specialty}</Text>
        {dp.city && <Text style={styles.city}>📍 {dp.city}</Text>}
        <View style={styles.metaRow}>
          <Text style={styles.rating}>⭐ {dp.rating.toFixed(1)} ({dp.total_reviews} avis)</Text>
          {dp.consultation_fee && (
            <Text style={styles.fee}>{dp.consultation_fee} MAD</Text>
          )}
        </View>
        <View style={styles.languagesRow}>
          {dp.languages.map(l => (
            <View key={l} style={styles.langBadge}>
              <Text style={styles.langText}>{l.toUpperCase()}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Bio */}
      {dp.bio_fr && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>À propos</Text>
          <Text style={styles.bio}>{dp.bio_fr}</Text>
        </View>
      )}

      {/* Available slots */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('consultation.available_slots')}</Text>
        {slots.length === 0 ? (
          <Text style={styles.noSlots}>Aucun créneau disponible pour le moment</Text>
        ) : (
          slots.slice(0, 6).map(slot => (
            <TouchableOpacity
              key={slot.id}
              style={styles.slotCard}
              onPress={() =>
                navigation.navigate('BookAppointment', {
                  doctorId: dp.id,
                  slotId: slot.id,
                })
              }
            >
              <Text style={styles.slotDate}>
                {format(new Date(slot.start_time), 'EEEE d MMM à HH:mm')}
              </Text>
              <Text style={styles.slotBtn}>{t('consultation.book_slot')} →</Text>
            </TouchableOpacity>
          ))
        )}
      </View>

      {/* Book without specific slot */}
      <TouchableOpacity
        style={styles.bookBtn}
        onPress={() => navigation.navigate('BookAppointment', { doctorId: dp.id })}
      >
        <Text style={styles.bookBtnText}>{t('consultation.book')}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.lg, paddingBottom: 40 },
  loader: { flex: 1, marginTop: 100 },
  backBtn: { marginBottom: Spacing.md, paddingTop: 48 },
  backText: { ...Typography.labelLarge, color: Colors.primary[500] },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    alignItems: 'center',
    ...Shadows.md,
    marginBottom: Spacing.lg,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.primary[100],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  avatarText: { ...Typography.headlineLarge, color: Colors.primary[600] },
  name: { ...Typography.headlineMedium, color: Colors.textPrimary, marginBottom: 4 },
  specialty: { ...Typography.bodyLarge, color: Colors.primary[500], marginBottom: 4 },
  city: { ...Typography.bodyMedium, color: Colors.textSecondary, marginBottom: Spacing.sm },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: Spacing.sm },
  rating: { ...Typography.bodyMedium, color: Colors.textSecondary },
  fee: { ...Typography.bodyLarge, color: Colors.accent[600], fontWeight: '700' },
  languagesRow: { flexDirection: 'row', gap: 8 },
  langBadge: {
    backgroundColor: Colors.primary[50],
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  langText: { ...Typography.labelSmall, color: Colors.primary[600] },
  section: { marginBottom: Spacing.lg },
  sectionTitle: { ...Typography.headlineSmall, color: Colors.textPrimary, marginBottom: Spacing.md },
  bio: { ...Typography.bodyMedium, color: Colors.textSecondary, lineHeight: 22 },
  noSlots: { ...Typography.bodyMedium, color: Colors.textSecondary },
  slotCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.primary[200],
  },
  slotDate: { ...Typography.bodyMedium, color: Colors.textPrimary },
  slotBtn: { ...Typography.labelLarge, color: Colors.primary[500] },
  bookBtn: {
    backgroundColor: Colors.primary[500],
    borderRadius: BorderRadius.md,
    paddingVertical: 16,
    alignItems: 'center',
  },
  bookBtnText: { ...Typography.buttonLarge, color: Colors.textOnPrimary },
});
