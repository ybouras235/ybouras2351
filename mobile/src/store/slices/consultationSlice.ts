import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { ConsultationState, Consultation, ActiveCall } from '../../types/consultation.types';

const initialState: ConsultationState = {
  upcoming: [],
  history: [],
  activeCall: null,
  isLoading: false,
  error: null,
};

const consultationSlice = createSlice({
  name: 'consultation',
  initialState,
  reducers: {
    setConsultations(
      state,
      action: PayloadAction<{ upcoming: Consultation[]; history: Consultation[] }>
    ) {
      state.upcoming = action.payload.upcoming;
      state.history = action.payload.history;
    },
    addConsultation(state, action: PayloadAction<Consultation>) {
      state.upcoming.unshift(action.payload);
    },
    updateConsultation(state, action: PayloadAction<Consultation>) {
      const idx = state.upcoming.findIndex(c => c.id === action.payload.id);
      if (idx >= 0) {
        state.upcoming[idx] = action.payload;
      }
    },
    startCall(state, action: PayloadAction<ActiveCall>) {
      state.activeCall = action.payload;
    },
    updateCallState(state, action: PayloadAction<Partial<ActiveCall>>) {
      if (state.activeCall) {
        state.activeCall = { ...state.activeCall, ...action.payload };
      }
    },
    endCall(state) {
      state.activeCall = null;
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
  setConsultations,
  addConsultation,
  updateConsultation,
  startCall,
  updateCallState,
  endCall,
  setLoading,
  setError,
} = consultationSlice.actions;

export default consultationSlice.reducer;
