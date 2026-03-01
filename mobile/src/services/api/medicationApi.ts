import apiClient from './client';
import type { Medication, TodayReminder, AdherenceStats } from '../../types/medication.types';

export const medicationApi = {
  create: (data: {
    name_fr: string;
    name_ar?: string;
    name_ary?: string;
    dosage?: string;
    dosage_unit?: string;
    start_date: string;
    end_date?: string;
    notes?: string;
    stock_count?: number;
    reminders?: Array<{ reminder_time: string; days_of_week: number[] }>;
  }) => apiClient.post<Medication>('/medications/', data),

  list: (active_only = true) =>
    apiClient.get<Medication[]>('/medications/', { params: { active_only } }),

  getById: (id: string) =>
    apiClient.get<Medication>(`/medications/${id}`),

  update: (id: string, data: Partial<Medication>) =>
    apiClient.patch<Medication>(`/medications/${id}`, data),

  delete: (id: string) =>
    apiClient.delete(`/medications/${id}`),

  getTodayReminders: () =>
    apiClient.get<TodayReminder[]>('/medications/reminders/today'),

  logAdherence: (data: {
    medication_id: string;
    scheduled_at: string;
    status: string;
    snooze_count?: number;
  }) => apiClient.post('/medications/adherence', data),

  getAdherenceStats: (id: string, period_days = 30) =>
    apiClient.get<AdherenceStats>(`/medications/${id}/adherence`, {
      params: { period_days },
    }),
};
