import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { MedicationStackParamList } from '../../types/navigation.types';
import { AdherenceStats } from '../../types/medication.types';
import { medicationApi } from '../../services/api/medicationApi';
import { Colors } from '../../theme/colors';

type Props = {
  navigation: StackNavigationProp<MedicationStackParamList, 'AdherenceStats'>;
  route: RouteProp<MedicationStackParamList, 'AdherenceStats'>;
};

const PERIOD_OPTIONS = [7, 14, 30, 90];
const SCREEN_WIDTH = Dimensions.get('window').width;

const CircleProgress: React.FC<{ percent: number; size?: number }> = ({
  percent,
  size = 140,
}) => {
  const radius = (size - 20) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - percent / 100);
  const color =
    percent >= 80 ? Colors.accent[500] :
    percent >= 50 ? Colors.warning :
    Colors.error;

  return (
    <View style={[styles.circleContainer, { width: size, height: size }]}>
      {/* Background ring */}
      <View style={[styles.ring, {
        width: size - 20,
        height: size - 20,
        borderRadius: (size - 20) / 2,
        borderWidth: 10,
        borderColor: Colors.gray[200],
      }]} />
      {/* Foreground ring (approximated via border) */}
      <View style={[styles.ring, {
        width: size - 20,
        height: size - 20,
        borderRadius: (size - 20) / 2,
        borderWidth: 10,
        borderColor: color,
        borderTopColor: Colors.gray[200],
        borderRightColor: percent < 25 ? Colors.gray[200] : color,
        transform: [{ rotate: '-90deg' }],
      }]} />
      <View style={styles.circleLabel}>
        <Text style={[styles.circlePercent, { color }]}>{Math.round(percent)}%</Text>
        <Text style={styles.circleSubLabel}>observance</Text>
      </View>
    </View>
  );
};

const BarChart: React.FC<{ taken: number; skipped: number; total: number }> = ({
  taken,
  skipped,
  total,
}) => {
  if (total === 0) return null;
  const takenPct = (taken / total) * 100;
  const skippedPct = (skipped / total) * 100;
  const pendingPct = Math.max(0, 100 - takenPct - skippedPct);
  const barWidth = SCREEN_WIDTH - 32 - 32; // screenWidth - margins - padding

  return (
    <View style={styles.barContainer}>
      <View style={[styles.barSegment, { width: `${takenPct}%`, backgroundColor: Colors.accent[500] }]} />
      <View style={[styles.barSegment, { width: `${skippedPct}%`, backgroundColor: Colors.error }]} />
      <View style={[styles.barSegment, { width: `${pendingPct}%`, backgroundColor: Colors.gray[200] }]} />
    </View>
  );
};

export const AdherenceScreen: React.FC<Props> = ({ navigation, route }) => {
  const { t } = useTranslation();
  const { medicationId } = route.params;

  const [stats, setStats] = useState<AdherenceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState(30);

  useEffect(() => {
    loadStats();
  }, [selectedPeriod]);

  const loadStats = async () => {
    try {
      setLoading(true);
      const data = await medicationApi.getAdherenceStats(medicationId, selectedPeriod);
      setStats(data);
    } finally {
      setLoading(false);
    }
  };

  const getAdherenceLabel = (rate: number): string => {
    if (rate >= 80) return t('medication.adherence.excellent');
    if (rate >= 60) return t('medication.adherence.good');
    if (rate >= 40) return t('medication.adherence.fair');
    return t('medication.adherence.poor');
  };

  const getAdherenceLabelColor = (rate: number): string => {
    if (rate >= 80) return Colors.accent[500];
    if (rate >= 60) return Colors.warning;
    return Colors.error;
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Period selector */}
      <View style={styles.periodSelector}>
        {PERIOD_OPTIONS.map(period => (
          <TouchableOpacity
            key={period}
            style={[styles.periodChip, selectedPeriod === period && styles.periodChipActive]}
            onPress={() => setSelectedPeriod(period)}
          >
            <Text style={[styles.periodText, selectedPeriod === period && styles.periodTextActive]}>
              {period}j
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary[500]} />
        </View>
      ) : stats ? (
        <>
          {/* Circle + label */}
          <View style={styles.circleSection}>
            <CircleProgress percent={stats.adherence_rate} />
            <Text style={[styles.adherenceLabel, { color: getAdherenceLabelColor(stats.adherence_rate) }]}>
              {getAdherenceLabel(stats.adherence_rate)}
            </Text>
            <Text style={styles.medicationName}>{stats.medication_name}</Text>
          </View>

          {/* Stats cards */}
          <View style={styles.statsGrid}>
            <StatCard
              value={stats.total_scheduled}
              label={t('medication.stats.scheduled')}
              color={Colors.primary[500]}
            />
            <StatCard
              value={stats.total_taken}
              label={t('medication.stats.taken')}
              color={Colors.accent[500]}
            />
            <StatCard
              value={stats.total_skipped}
              label={t('medication.stats.skipped')}
              color={Colors.error}
            />
            <StatCard
              value={stats.total_scheduled - stats.total_taken - stats.total_skipped}
              label={t('medication.stats.pending')}
              color={Colors.gray[400]}
            />
          </View>

          {/* Bar chart */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('medication.stats.distribution')}</Text>
            <BarChart
              taken={stats.total_taken}
              skipped={stats.total_skipped}
              total={stats.total_scheduled}
            />
            <View style={styles.legend}>
              <LegendItem color={Colors.accent[500]} label={t('medication.stats.taken')} />
              <LegendItem color={Colors.error} label={t('medication.stats.skipped')} />
              <LegendItem color={Colors.gray[200]} label={t('medication.stats.pending')} />
            </View>
          </View>

          {/* Advice */}
          <View style={[styles.section, styles.adviceCard]}>
            <Text style={styles.adviceTitle}>💡 {t('medication.advice.title')}</Text>
            <Text style={styles.adviceText}>
              {stats.adherence_rate >= 80
                ? t('medication.advice.excellent')
                : stats.adherence_rate >= 60
                ? t('medication.advice.good')
                : t('medication.advice.needsImprovement')}
            </Text>
          </View>
        </>
      ) : null}
    </ScrollView>
  );
};

const StatCard: React.FC<{ value: number; label: string; color: string }> = ({
  value,
  label,
  color,
}) => (
  <View style={styles.statCard}>
    <Text style={[styles.statValue, { color }]}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const LegendItem: React.FC<{ color: string; label: string }> = ({ color, label }) => (
  <View style={styles.legendItem}>
    <View style={[styles.legendDot, { backgroundColor: color }]} />
    <Text style={styles.legendText}>{label}</Text>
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
    paddingVertical: 80,
  },
  periodSelector: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  periodChip: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  periodChipActive: {
    borderColor: Colors.primary[500],
    backgroundColor: Colors.primary[500],
  },
  periodText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  periodTextActive: {
    color: Colors.textOnPrimary,
  },
  circleSection: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  circleContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  ring: {
    position: 'absolute',
  },
  circleLabel: {
    alignItems: 'center',
  },
  circlePercent: {
    fontSize: 32,
    fontWeight: '800',
  },
  circleSubLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  adherenceLabel: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 12,
  },
  medicationName: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    gap: 10,
    marginBottom: 4,
  },
  statCard: {
    flex: 1,
    minWidth: (SCREEN_WIDTH - 52) / 2,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  statValue: {
    fontSize: 28,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 4,
    textAlign: 'center',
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
  barContainer: {
    flexDirection: 'row',
    height: 24,
    borderRadius: 12,
    overflow: 'hidden',
  },
  barSegment: {
    height: '100%',
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    marginTop: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  adviceCard: {
    marginBottom: 32,
    backgroundColor: Colors.primary[50],
    borderWidth: 1,
    borderColor: Colors.primary[100],
  },
  adviceTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primary[700],
    marginBottom: 8,
  },
  adviceText: {
    fontSize: 14,
    color: Colors.primary[600],
    lineHeight: 20,
  },
});

export default AdherenceScreen;
