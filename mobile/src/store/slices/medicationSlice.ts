import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { MedicationState, Medication, TodayReminder, AdherenceStatus } from '../../types/medication.types';

const initialState: MedicationState = {
  medications: [],
  todayReminders: [],
  isLoading: false,
  error: null,
};

const medicationSlice = createSlice({
  name: 'medication',
  initialState,
  reducers: {
    setMedications(state, action: PayloadAction<Medication[]>) {
      state.medications = action.payload;
    },
    addMedication(state, action: PayloadAction<Medication>) {
      state.medications.unshift(action.payload);
    },
    updateMedication(state, action: PayloadAction<Medication>) {
      const idx = state.medications.findIndex(m => m.id === action.payload.id);
      if (idx >= 0) {
        state.medications[idx] = action.payload;
      }
    },
    removeMedication(state, action: PayloadAction<string>) {
      state.medications = state.medications.filter(m => m.id !== action.payload);
    },
    setTodayReminders(state, action: PayloadAction<TodayReminder[]>) {
      state.todayReminders = action.payload;
    },
    updateReminderStatus(
      state,
      action: PayloadAction<{ reminderId: string; status: AdherenceStatus }>
    ) {
      const idx = state.todayReminders.findIndex(
        r => r.reminder_id === action.payload.reminderId
      );
      if (idx >= 0) {
        state.todayReminders[idx] = {
          ...state.todayReminders[idx],
          status: action.payload.status,
        };
      }
    },
    setLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
    setError(state, action: PayloadAction<string | null>) {
      state.error = action.payload;
    },
  },
});

export const {
  setMedications,
  addMedication,
  updateMedication,
  removeMedication,
  setTodayReminders,
  updateReminderStatus,
  setLoading,
  setError,
} = medicationSlice.actions;

export default medicationSlice.reducer;
