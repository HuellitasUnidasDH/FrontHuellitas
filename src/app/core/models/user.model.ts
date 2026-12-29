export enum UserRole {
  ADMIN = 'ADMIN',
  USUARIO_GENERAL = 'USUARIO_GENERAL',
  ADOPTANTE_VERIFICADO = 'ADOPTANTE_VERIFICADO',
  RESCATISTA_VERIFICADO = 'RESCATISTA_VERIFICADO',
  ALBERGUE = 'ALBERGUE',
  CLINICA_ALIADA = 'CLINICA_ALIADA',
  // Compatibilidad con registros existentes
  VETERINARIAN = 'VETERINARIAN',
  PET_OWNER = 'PET_OWNER',
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  hasContactPhone?: boolean;
  isPhoneVerified?: boolean;
  verificationLevel?: number; // 0: No verificado, 1: Teléfono, 2: Cuestionario, 3: Compromiso
  coloniaId?: string;
  colonia?: any;
  profilePhotoUrl?: string;
  role: UserRole;
  isActive: boolean;
  isBanned?: boolean;
  acceptedPrivacyVersion?: string;
  privacyAcceptedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken?: string;
  rememberMe?: boolean;
  user: User;
}

export interface LoginDto {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface RegisterDto {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  coloniaId?: string;
  role?: UserRole;
}
