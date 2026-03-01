import apiClient from './client';
import type {
  Consultation, Doctor, AvailabilitySlot, Prescription, VideoToken,
} from '../../types/consultation.types';

export const consultationApi = {
  // Doctors
  searchDoctors: (params: {
    specialty?: string;
    city?: string;
    language?: string;
    min_rating?: number;
    page?: number;
    page_size?: number;
  }) => apiClient.get<{ items: Doctor[]; total: number; page: number; pages: number }>(
    '/users/doctors',
    { params }
  ),

  getDoctorProfile: (doctorId: string) =>
    apiClient.get<Doctor>(`/users/doctors/${doctorId}`),

  getDoctorAvailability: (doctorId: string) =>
    apiClient.get<AvailabilitySlot[]>(`/users/doctors/${doctorId}/availability`),

  // Consultations
  createConsultation: (data: {
    doctor_id: string;
    slot_id?: string;
    scheduled_at: string;
    consultation_type?: string;
    chief_complaint?: string;
  }) => apiClient.post<Consultation>('/consultations/', data),

  listConsultations: (params?: { status?: string; page?: number }) =>
    apiClient.get<Consultation[]>('/consultations/', { params }),

  getConsultation: (id: string) =>
    apiClient.get<Consultation>(`/consultations/${id}`),

  updateStatus: (id: string, status: string, cancel_reason?: string) =>
    apiClient.patch<Consultation>(`/consultations/${id}`, { status, cancel_reason }),

  getVideoToken: (id: string) =>
    apiClient.get<VideoToken>(`/consultations/${id}/token`),

  saveDoctorNotes: (id: string, notes: {
    subjective?: string;
    objective?: string;
    assessment?: string;
    plan?: string;
    diagnosis_codes?: string[];
  }) => apiClient.post(`/consultations/${id}/notes`, notes),

  createPrescription: (id: string, items: unknown[]) =>
    apiClient.post<Prescription>(`/consultations/${id}/prescription`, { items }),

  submitReview: (id: string, rating: number, comment?: string) =>
    apiClient.post(`/consultations/${id}/review`, { rating, comment }),
};
