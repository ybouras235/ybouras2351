import React, { useRef, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, Dimensions, TouchableOpacity,
  I18nManager,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AuthStackParamList } from '../../types/navigation.types';
import { Colors, Typography, Spacing } from '../../theme';

const { width } = Dimensions.get('window');
type Nav = StackNavigationProp<AuthStackParamList, 'Onboarding'>;

const SLIDES = [
  { key: '1', titleKey: 'onboarding.slide1.title', descKey: 'onboarding.slide1.description', emoji: '🏥' },
  { key: '2', titleKey: 'onboarding.slide2.title', descKey: 'onboarding.slide2.description', emoji: '📹' },
  { key: '3', titleKey: 'onboarding.slide3.title', descKey: 'onboarding.slide3.description', emoji: '💊' },
];

export default function OnboardingScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<Nav>();
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);

  const handleFinish = async () => {
    await AsyncStorage.setItem('onboarding_completed', '1');
    navigation.replace('Login');
  };

  const handleNext = () => {
    if (activeIndex < SLIDES.length - 1) {
      flatListRef.current?.scrollToIndex({ index: activeIndex + 1 });
    } else {
      handleFinish();
    }
  };

  const isLast = activeIndex === SLIDES.length - 1;

  return (
    <View style={styles.container}>
      {/* Skip button */}
      <TouchableOpacity style={styles.skipBtn} onPress={handleFinish}>
        <Text style={styles.skipText}>{t('onboarding.skip')}</Text>
      </TouchableOpacity>

      <FlatList
        ref={flatListRef}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        inverted={I18nManager.isRTL}
        onMomentumScrollEnd={e => {
          const index = Math.round(e.nativeEvent.contentOffset.x / width);
          setActiveIndex(index);
        }}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width }]}>
            <Text style={styles.emoji}>{item.emoji}</Text>
            <Text style={styles.title}>{t(item.titleKey)}</Text>
            <Text style={styles.description}>{t(item.descKey)}</Text>
          </View>
        )}
        keyExtractor={item => item.key}
      />

      {/* Dots indicator */}
      <View style={styles.dotsRow}>
        {SLIDES.map((_, idx) => (
          <View
            key={idx}
            style={[styles.dot, idx === activeIndex && styles.dotActive]}
          />
        ))}
      </View>

      {/* CTA Button */}
      <TouchableOpacity style={styles.ctaBtn} onPress={handleNext}>
        <Text style={styles.ctaText}>
          {isLast ? t('onboarding.get_started') : t('common.next')}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
  },
  skipBtn: {
    alignSelf: 'flex-end',
    padding: Spacing.md,
    marginTop: 48,
  },
  skipText: {
    ...Typography.labelLarge,
    color: Colors.gray[500],
  },
  slide: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  emoji: {
    fontSize: 80,
    marginBottom: Spacing.xl,
  },
  title: {
    ...Typography.headlineLarge,
    color: Colors.primary[700],
    textAlign: 'center',
    marginBottom: Spacing.md,
    writingDirection: I18nManager.isRTL ? 'rtl' : 'ltr',
  },
  description: {
    ...Typography.bodyLarge,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 28,
    writingDirection: I18nManager.isRTL ? 'rtl' : 'ltr',
  },
  dotsRow: {
    flexDirection: 'row',
    marginBottom: Spacing.xl,
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.gray[300],
  },
  dotActive: {
    backgroundColor: Colors.primary[500],
    width: 24,
  },
  ctaBtn: {
    backgroundColor: Colors.primary[500],
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 48,
    marginBottom: 48,
  },
  ctaText: {
    ...Typography.buttonLarge,
    color: Colors.textOnPrimary,
  },
});
