export type AuthStackParamList = {
  Splash: undefined;
  Onboarding: undefined;
  Login: undefined;
  Register: undefined;
  OTPVerify: { phone: string; purpose: string };
  ForgotPassword: undefined;
  TwoFactorSetup: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Consultations: undefined;
  Medications: undefined;
  Profile: undefined;
};

export type ConsultationStackParamList = {
  ConsultationList: undefined;
  DoctorSearch: undefined;
  DoctorProfile: { doctorId: string };
  BookAppointment: { doctorId: string; slotId?: string };
  ConsultationDetail: { consultationId: string };
  ConsultationRoom: { consultationId: string; roomId: string; token: string };
  ConsultationHistory: undefined;
};

export type MedicationStackParamList = {
  MedicationList: undefined;
  AddMedication: undefined;
  MedicationDetail: { medicationId: string };
  AdherenceStats: { medicationId: string };
  ReminderSettings: { medicationId: string };
};

export type ProfileStackParamList = {
  ProfileMain: undefined;
  EditProfile: undefined;
  SecuritySettings: undefined;
  LanguagePicker: undefined;
  Settings: undefined;
};
