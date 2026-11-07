import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { logout } from '@/store/auth-slice';

interface CustomPrivilegesState {
  codes: string[];
}

const initialState: CustomPrivilegesState = { codes: [] };

const customPrivilegesSlice = createSlice({
  name: 'customPrivileges',
  initialState,
  reducers: {
    setCustomPrivileges: (state, action: PayloadAction<string[]>) => {
      state.codes = [...new Set(action.payload)];
    },
  },
  extraReducers: (builder) => {
    builder.addCase(logout, () => initialState);
  },
});

export const { setCustomPrivileges } = customPrivilegesSlice.actions;
export default customPrivilegesSlice.reducer;
