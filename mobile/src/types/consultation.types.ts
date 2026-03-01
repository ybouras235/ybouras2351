export type ConsultationStatus =
  | 'pending'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type ConsultationType = 'video' | 'audio' | 'chat';

export interface Doctor {
  id: string;
  first_name: string;
  last_name: string;
  phone: string;
  avatar_url?: string;
  language_pref: string;
  doctor_profile: DoctorProfile;
}

export interface DoctorProfile {
  id: string;
  user_id: string;
  specialty: string;
  license_number: string;
  license_verified: boolean;
  bio_fr?: string;
  bio_ar?: string;
  bio_ary?: string;
  consultation_fee?: number;
  city?: string;
  languages: string[];
  rating: number;
  total_reviews: number;
  years_experience?: number;
}

export interface AvailabilitySlot {
  id: string;
  doctor_id: string;
  start_time: string;
  end_time: string;
  is_booked: boolean;
}

export interface Consultation {
  id: string;
  patient_id: string;
  doctor_id: string;
  slot_id?: string;
  status: ConsultationStatus;
  consultation_type: ConsultationType;
  chief_complaint?: string;
  scheduled_at: string;
  started_at?: string;
  ended_at?: string;
  duration_seconds?: number;
  created_at: string;
}

export interface PrescriptionItem {
  medication_name_fr: string;
  medication_name_ar?: string;
  dosage?: string;
  frequency?: string;
  duration_days?: number;
  instructions_fr?: string;
}

export interface Prescription {
  id: string;
  consultation_id: string;
  doctor_id: string;
  patient_id: string;
  items: PrescriptionItem[];
  valid_until?: string;
  issued_at: string;
}

export interface VideoToken {
  room_id: string;
  token: string;
  provider: string;
}

export interface ActiveCall {
  consultationId: string;
  roomId: string;
  localStreamReady: boolean;
  remoteStreamReady: boolean;
  isMuted: boolean;
  isCameraOff: boolean;
  connectionState: string;
}

export interface ConsultationState {
  upcoming: Consultation[];
  history: Consultation[];
  activeCall: ActiveCall | null;
  isLoading: boolean;
  error: string | null;
}
