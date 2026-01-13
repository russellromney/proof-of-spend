import { writable } from 'svelte/store';
import type { User, OrgWithRole } from '$lib/api';
import * as api from '$lib/api';

interface AuthState {
  user: User | null;
  orgs: OrgWithRole[];
  currentOrg: OrgWithRole | null;
  loading: boolean;
  initialized: boolean;
}

function createAuthStore() {
  const { subscribe, set, update } = writable<AuthState>({
    user: null,
    orgs: [],
    currentOrg: null,
    loading: true,
    initialized: false,
  });

  return {
    subscribe,

    async init() {
      try {
        const data = await api.getMe();
        update((state) => ({
          ...state,
          user: data.user,
          orgs: data.orgs,
          currentOrg: data.orgs[0] || null,
          loading: false,
          initialized: true,
        }));
      } catch {
        update((state) => ({
          ...state,
          user: null,
          orgs: [],
          currentOrg: null,
          loading: false,
          initialized: true,
        }));
      }
    },

    async login(email: string, password: string) {
      const data = await api.login(email, password);
      update((state) => ({
        ...state,
        user: data.user,
        orgs: data.orgs,
        currentOrg: data.orgs[0] || null,
      }));
      return data;
    },

    async signup(email: string, password: string, name: string, orgName: string) {
      const data = await api.signup(email, password, name, orgName);
      const orgWithRole: OrgWithRole = { ...data.org, role: 'owner' };
      update((state) => ({
        ...state,
        user: data.user,
        orgs: [orgWithRole],
        currentOrg: orgWithRole,
      }));
      return data;
    },

    async logout() {
      await api.logout();
      set({
        user: null,
        orgs: [],
        currentOrg: null,
        loading: false,
        initialized: true,
      });
    },

    selectOrg(org: OrgWithRole) {
      update((state) => ({ ...state, currentOrg: org }));
    },

    addOrg(org: OrgWithRole) {
      update((state) => ({
        ...state,
        orgs: [...state.orgs, org],
        currentOrg: org,
      }));
    },
  };
}

export const auth = createAuthStore();
