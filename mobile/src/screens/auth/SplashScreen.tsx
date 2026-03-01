import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useSelector } from 'react-redux';
import type { AuthStackParamList } from '../../types/navigation.types';
import type { RootState } from '../../store';
import { Colors, Typography } from '../../theme';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Nav = StackNavigationProp<AuthStackParamList, 'Splash'>;

export default function SplashScreen() {
  const navigation = useNavigation<Nav>();
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);

  useEffect(() => {
    const checkOnboarding = async () => {
      // Small delay for splash visibility
      await new Promise(r => setTimeout(r, 1500));

      if (isAuthenticated) {
        // Navigate to main app (handled by AppNavigator)
        return;
      }

      const hasSeenOnboarding = await AsyncStorage.getItem('onboarding_completed');
      if (!hasSeenOnboarding) {
        navigation.replace('Onboarding');
      } else {
        navigation.replace('Login');
      }
    };

    checkOnboarding();
  }, [isAuthenticated, navigation]);

  return (
    <View style={styles.container}>
      <Text style={styles.logo}>طبيب ما</Text>
      <Text style={styles.tagline}>TabibMa</Text>
      <ActivityIndicator color={Colors.primary[500]} style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.primary[500],
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    ...Typography.displayLarge,
    color: Colors.textOnPrimary,
    marginBottom: 8,
  },
  tagline: {
    ...Typography.headlineMedium,
    color: Colors.primary[100],
    letterSpacing: 4,
  },
  spinner: {
    marginTop: 48,
  },
});
