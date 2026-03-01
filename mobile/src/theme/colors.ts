/**
 * TabibMa color palette — medical blues and calming greens.
 */
export const Colors = {
  // Primary blues (trustworthy, medical)
  primary: {
    50: '#E8F4FD',
    100: '#BEE3FB',
    200: '#90CBF9',
    300: '#5CB3F7',
    400: '#2E9CF5',
    500: '#0B84F3',  // Main brand blue
    600: '#086BCB',
    700: '#0553A3',
    800: '#033D7B',
    900: '#012853',
  },

  // Accent greens (health, wellness)
  accent: {
    50: '#E8F5E9',
    100: '#C8E6C9',
    200: '#A5D6A7',
    300: '#81C784',
    400: '#66BB6A',
    500: '#4CAF50',  // Main accent green
    600: '#43A047',
    700: '#388E3C',
    800: '#2E7D32',
    900: '#1B5E20',
  },

  // Neutral grays
  gray: {
    50: '#FAFAFA',
    100: '#F5F5F5',
    200: '#EEEEEE',
    300: '#E0E0E0',
    400: '#BDBDBD',
    500: '#9E9E9E',
    600: '#757575',
    700: '#616161',
    800: '#424242',
    900: '#212121',
  },

  // Semantic colors
  success: '#4CAF50',
  warning: '#FF9800',
  error: '#F44336',
  info: '#2196F3',

  // UI
  background: '#F8FAFB',
  surface: '#FFFFFF',
  border: '#E0E0E0',
  divider: '#F0F0F0',
  placeholder: '#9E9E9E',

  // Text
  textPrimary: '#212121',
  textSecondary: '#616161',
  textDisabled: '#BDBDBD',
  textOnPrimary: '#FFFFFF',

  // Status colors for consultations
  status: {
    pending: '#FF9800',
    confirmed: '#2196F3',
    in_progress: '#4CAF50',
    completed: '#757575',
    cancelled: '#F44336',
  },

  // Transparent
  transparent: 'transparent',
} as const;

export type ColorKey = keyof typeof Colors;
