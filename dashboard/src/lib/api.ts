// In dev: empty (uses Vite proxy), in prod: full URL like https://api.yoursite.com
const API_BASE = import.meta.env.VITE_API_URL || '/api';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }

  return data;
}

// Auth
export async function signup(email: string, password: string, name: string, orgName: string) {
  return request<{ user: User; org: Org }>('/saas/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password, name, orgName }),
  });
}

export async function login(email: string, password: string) {
  return request<{ user: User; orgs: OrgWithRole[] }>('/saas/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function logout() {
  return request<{ success: boolean }>('/saas/auth/logout', { method: 'POST' });
}

export async function getMe() {
  return request<{ user: User; orgs: OrgWithRole[] }>('/saas/auth/me');
}

// Orgs
export async function getOrgs() {
  return request<{ orgs: OrgWithRole[] }>('/saas/orgs');
}

export async function getOrg(slug: string) {
  return request<{ org: Org; members: Member[]; projectCount: number; userRole: string }>(
    `/saas/orgs/${slug}`
  );
}

export async function createOrg(name: string) {
  return request<{ org: Org }>('/saas/orgs', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export async function inviteToOrg(slug: string, email: string, role: string = 'member') {
  return request<{ success: boolean }>(`/saas/orgs/${slug}/invite`, {
    method: 'POST',
    body: JSON.stringify({ email, role }),
  });
}

// Projects
export async function getProjects(orgSlug: string) {
  return request<{ projects: ProjectWithCounts[] }>(`/saas/orgs/${orgSlug}/projects`);
}

export async function getProject(orgSlug: string, projectSlug: string) {
  return request<{ project: Project; stats: ProjectStats }>(`/saas/orgs/${orgSlug}/projects/${projectSlug}`);
}

export async function createProject(orgSlug: string, data: CreateProjectData) {
  return request<{ project: Project }>(`/saas/orgs/${orgSlug}/projects`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateProject(orgSlug: string, projectSlug: string, data: Partial<CreateProjectData>) {
  return request<{ success: boolean }>(`/saas/orgs/${orgSlug}/projects/${projectSlug}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteProject(orgSlug: string, projectSlug: string) {
  return request<{ success: boolean }>(`/saas/orgs/${orgSlug}/projects/${projectSlug}`, {
    method: 'DELETE',
  });
}

// Tasks
export async function getTasks(orgSlug: string, projectSlug: string, params?: { status?: string; limit?: number; offset?: number }) {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);
  if (params?.limit) query.set('limit', String(params.limit));
  if (params?.offset) query.set('offset', String(params.offset));

  const qs = query.toString();
  return request<{ tasks: Task[] }>(`/saas/orgs/${orgSlug}/projects/${projectSlug}/tasks${qs ? '?' + qs : ''}`);
}

export async function uploadTasks(orgSlug: string, projectSlug: string, tasks: { contentUrl: string; contentType?: string }[]) {
  return request<{ created: number; duplicatesSkipped: number; sizeExceeded: number; total: number }>(
    `/saas/orgs/${orgSlug}/projects/${projectSlug}/tasks`,
    {
      method: 'POST',
      body: JSON.stringify({ tasks }),
    }
  );
}

export async function getResults(orgSlug: string, projectSlug: string) {
  return request<{ results: LabeledResult[] }>(`/saas/orgs/${orgSlug}/projects/${projectSlug}/results`);
}

// Types
export interface User {
  id: string;
  email: string;
  name: string | null;
}

export interface Org {
  id: string;
  name: string;
  slug: string;
  billingTier?: string;
  storageUsedBytes?: number;
  createdAt?: string;
}

export interface OrgWithRole extends Org {
  role: string;
}

export interface Member {
  id: string;
  email: string;
  name: string | null;
  role: string;
  joinedAt: string;
}

export interface Project {
  id: string;
  name: string;
  slug: string;
  classificationPrompt?: string;
  labelsRequired: number;
  autoDeleteAfterLabels?: boolean;
  webhookUrl?: string;
  webhookSecret?: string;
  createdAt?: string;
}

export interface ProjectWithCounts extends Project {
  taskCounts: {
    pending: number;
    labeled: number;
    total: number;
  };
}

export interface ProjectStats {
  pending: number;
  in_progress: number;
  labeled: number;
  deleted: number;
  total: number;
  totalLabels: number;
}

export interface Task {
  id: string;
  contentUrl: string;
  contentType: string;
  status: string;
  labelsCount: number;
  consensusLabel: string | null;
  consensusConfidence: number | null;
  createdAt: string;
  labeledAt: string | null;
}

export interface LabeledResult {
  taskId: string;
  contentUrl: string;
  consensusLabel: string;
  consensusConfidence: number;
  labeledAt: string;
  labels: { labelValue: string; provider: string; createdAt: string }[];
}

export interface CreateProjectData {
  name: string;
  classificationPrompt: string;
  labelsRequired?: number;
  autoDeleteAfterLabels?: boolean;
  webhookUrl?: string;
}
