import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import { useTranslation } from 'react-i18next';
import { Colors } from '../theme';
import type { MainTabParamList, ConsultationStackParamList, MedicationStackParamList } from '../types/navigation.types';

// Screens
import HomeScreen from '../screens/dashboard/HomeScreen';
import ConsultationListScreen from '../screens/consultation/ConsultationListScreen';
import DoctorSearchScreen from '../screens/consultation/DoctorSearchScreen';
import DoctorProfileScreen from '../screens/consultation/DoctorProfileScreen';
import BookAppointmentScreen from '../screens/consultation/BookAppointmentScreen';
import ConsultationDetailScreen from '../screens/consultation/ConsultationDetailScreen';
import ConsultationRoomScreen from '../screens/consultation/ConsultationRoomScreen';
import MedicationListScreen from '../screens/medications/MedicationListScreen';
import AddMedicationScreen from '../screens/medications/AddMedicationScreen';
import MedicationDetailScreen from '../screens/medications/MedicationDetailScreen';
import AdherenceScreen from '../screens/medications/AdherenceScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';

const Tab = createBottomTabNavigator<MainTabParamList>();
const ConsultStack = createStackNavigator<ConsultationStackParamList>();
const MedStack = createStackNavigator<MedicationStackParamList>();

function ConsultationNavigator() {
  return (
    <ConsultStack.Navigator screenOptions={{ headerShown: false }}>
      <ConsultStack.Screen name="ConsultationList" component={ConsultationListScreen} />
      <ConsultStack.Screen name="DoctorSearch" component={DoctorSearchScreen} />
      <ConsultStack.Screen name="DoctorProfile" component={DoctorProfileScreen} />
      <ConsultStack.Screen name="BookAppointment" component={BookAppointmentScreen} />
      <ConsultStack.Screen name="ConsultationDetail" component={ConsultationDetailScreen} />
      <ConsultStack.Screen
        name="ConsultationRoom"
        component={ConsultationRoomScreen}
        options={{ gestureEnabled: false }} // Prevent accidental swipe-back during call
      />
    </ConsultStack.Navigator>
  );
}

function MedicationNavigator() {
  return (
    <MedStack.Navigator screenOptions={{ headerShown: false }}>
      <MedStack.Screen name="MedicationList" component={MedicationListScreen} />
      <MedStack.Screen name="AddMedication" component={AddMedicationScreen} />
      <MedStack.Screen name="MedicationDetail" component={MedicationDetailScreen} />
      <MedStack.Screen name="AdherenceStats" component={AdherenceScreen} />
    </MedStack.Navigator>
  );
}

export function MainNavigator() {
  const { t } = useTranslation();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.primary[500],
        tabBarInactiveTintColor: Colors.gray[500],
        tabBarStyle: {
          backgroundColor: Colors.surface,
          borderTopColor: Colors.border,
          height: 60,
          paddingBottom: 8,
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '500' },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: t('nav.home') }} />
      <Tab.Screen
        name="Consultations"
        component={ConsultationNavigator}
        options={{ tabBarLabel: t('nav.consultations') }}
      />
      <Tab.Screen
        name="Medications"
        component={MedicationNavigator}
        options={{ tabBarLabel: t('nav.medications') }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ tabBarLabel: t('nav.profile') }}
      />
    </Tab.Navigator>
  );
}
