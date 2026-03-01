export type AdherenceStatus = 'pending' | 'taken' | 'skipped' | 'snoozed';

export interface ReminderSchedule {
  id: string;
  medication_id: string;
  reminder_time: string;
  days_of_week: number[];
  is_active: boolean;
}

export interface Medication {
  id: string;
  user_id: string;
  name_fr: string;
  name_ar?: string;
  name_ary?: string;
  dosage?: string;
  dosage_unit?: string;
  start_date: string;
  end_date?: string;
  is_active: boolean;
  notes?: string;
  stock_count?: number;
  stock_alert_at: number;
  reminders: ReminderSchedule[];
  created_at: string;
}

export interface TodayReminder {
  reminder_id: string;
  medication_id: string;
  medication_name_fr: string;
  medication_name_ar?: string;
  medication_name_ary?: string;
  dosage?: string;
  scheduled_time: string;
  status: AdherenceStatus;
}

export interface AdherenceStats {
  medication_id: string;
  medication_name: string;
  period_days: number;
  total_scheduled: number;
  total_taken: number;
  total_skipped: number;
  adherence_rate: number;
}

export interface MedicationState {
  medications: Medication[];
  todayReminders: TodayReminder[];
  isLoading: boolean;
  error: string | null;
}
