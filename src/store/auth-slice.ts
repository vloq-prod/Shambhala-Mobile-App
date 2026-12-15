import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

// Mirrors the web app's auth slice (VLOQ-CRM-FRONTEND/src/redux/slices/authSlice.ts),
// with an extra branch for clients who sign in with an email OTP.

export type AccountType = 'system_user' | 'client' | 'architect';

export interface User {
  id: number;
  vendor_id: number;
  franchise_id?: number | null;
  moduled_for_b2b?: boolean;
  user_name: string;
  user_contact: string;
  user_email: string;
  user_type_id: number;
  status: string;
  vendor: {
    id?: number;
    vendor_name?: string;
    vendor_code?: string;
    logoUrl?: string;
    iconUrl?: string;
    [key: string]: unknown;
  } | null;
  user_type: Record<string, unknown>;
  is_ho_user: boolean;
  logoUrl?: string;
  iconUrl?: string;
}

export interface Client {
  email: string;
  name: string;
  contact_no: string;
  country_code: string;
}

export interface Architect {
  email: string;
  name: string;
  mobile: string;
}

export interface ClientLead {
  id: number;
  lead_code: string;
  firstname: string;
  lastname: string;
  email: string | null;
  contact_no: string;
  country_code: string;
  site_address: string | null;
  vendor_id: number;
  vendor: { id: number; vendor_name: string } | null;
}

export interface AuthState {
  accountType: AccountType | null;
  token: string | null;
  user: User | null;
  franchise_id: number | null;
  is_ho_user: boolean;
  moduled_for_b2b: boolean;
  client: Client | null;
  architect: Architect | null;
  leads: ClientLead[];
}

const initialState: AuthState = {
  accountType: null,
  token: null,
  user: null,
  franchise_id: null,
  is_ho_user: false,
  moduled_for_b2b: false,
  client: null,
  architect: null,
  leads: [],
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials: (state, action: PayloadAction<{ user: User; token: string }>) => {
      Object.assign(state, initialState, {
        accountType: 'system_user',
        user: action.payload.user,
        token: action.payload.token,
        franchise_id: action.payload.user.franchise_id ?? null,
        is_ho_user: action.payload.user.is_ho_user ?? false,
        moduled_for_b2b: action.payload.user.moduled_for_b2b ?? false,
      });
    },
    setClientCredentials: (
      state,
      action: PayloadAction<{ client: Client; leads: ClientLead[]; token: string }>,
    ) => {
      Object.assign(state, initialState, {
        accountType: 'client',
        client: action.payload.client,
        leads: action.payload.leads,
        token: action.payload.token,
      });
    },
    setArchitectCredentials: (
      state,
      action: PayloadAction<{ architect: Architect; leads: ClientLead[]; token: string }>,
    ) => {
      Object.assign(state, initialState, {
        accountType: 'architect',
        architect: action.payload.architect,
        leads: action.payload.leads,
        token: action.payload.token,
      });
    },
    restoreSession: (_state, action: PayloadAction<AuthState>) => action.payload,
    logout: () => initialState,
  },
});

export const {
  setCredentials,
  setClientCredentials,
  setArchitectCredentials,
  restoreSession,
  logout,
} = authSlice.actions;
export default authSlice.reducer;
