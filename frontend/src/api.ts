import type {
  AdCampaign,
  AdminOverview,
  AppNotification,
  Coupon,
  CouponPreviewResponse,
  CreateOrderResponse,
  Lead,
  LeadStatus,
  ModificationImage,
  ModificationStatus,
  Payment,
  Project,
  ProjectDraft,
  ProjectModification,
  ReminderLog,
  SiteDataResponse,
  SubscriptionPlan,
  User,
  WhatsappWarningPayload,
} from './types';

const TOKEN_KEY = 'plotguard_token';
const ENV_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export function getPublicBackendUrl(): string {
  if (ENV_API_BASE) return ENV_API_BASE;
  if (typeof window !== 'undefined' && window.location.port === '5173') {
    return 'http://localhost:8080';
  }
  return typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8080';
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function apiFetch<T>(url: string, options: RequestInit = {}, allow402 = false): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const targetUrl = ENV_API_BASE && url.startsWith('/') ? `${ENV_API_BASE}${url}` : url;
  const res = await fetch(targetUrl, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && token) {
    setStoredToken(null);
  }
  if (!res.ok && !(allow402 && res.status === 402)) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  login: (username: string, password: string) =>
    apiFetch<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  signup: (payload: {
    username: string;
    password: string;
    fullName: string;
    companyName?: string;
    email: string;
    phone: string;
  }) =>
    apiFetch<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => apiFetch<User>('/api/auth/me'),

  getPlans: () => apiFetch<SubscriptionPlan[]>('/api/portal/plans'),
  getProjects: () => apiFetch<Project[]>('/api/portal/projects'),
  getProjectById: (id: number) => apiFetch<Project>(`/api/portal/projects/${id}`),
  getProjectModifications: (projectId: number) =>
    apiFetch<ProjectModification[]>(`/api/portal/projects/${projectId}/modifications`),
  submitProjectModification: (
    projectId: number,
    payload: {
      instructions: string;
      referenceLinks?: string[];
      images?: ModificationImage[];
    }
  ) =>
    apiFetch<ProjectModification>(`/api/portal/projects/${projectId}/modifications`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  useProjectCredit: (payload: {
    projectName: string;
    city?: string;
    reraNumber?: string;
    siteDomain?: string;
  }) =>
    apiFetch<Project & { remainingProjectCredits?: number }>('/api/portal/projects/use-credit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getLeads: () => apiFetch<Lead[]>('/api/portal/leads'),
  getCampaigns: () => apiFetch<AdCampaign[]>('/api/portal/campaigns'),
  getPayments: () => apiFetch<Payment[]>('/api/portal/payments'),
  getReminders: () => apiFetch<ReminderLog[]>('/api/portal/reminders'),
  getNotifications: () => apiFetch<{ items: AppNotification[]; unreadCount: number }>('/api/portal/notifications'),
  markAllNotificationsRead: () => apiFetch<{ ok: boolean }>('/api/portal/notifications/read-all', { method: 'POST' }),
  markNotificationRead: (id: number) => apiFetch<{ ok: boolean }>(`/api/portal/notifications/${id}/read`, { method: 'POST' }),

  updateLeadStatus: (leadId: number, status: LeadStatus) =>
    apiFetch<Lead>(`/api/portal/leads/${leadId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  createCampaign: (payload: {
    projectId: number;
    platform: string;
    campaignName: string;
    baseSiteUrl?: string;
  }) =>
    apiFetch<AdCampaign>('/api/portal/campaigns', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  validateCoupon: (code: string, amountInr: number) =>
    apiFetch<CouponPreviewResponse>(
      `/api/billing/validate-coupon?code=${encodeURIComponent(code)}&amountInr=${amountInr}`
    ),

  createOrder: (projectId: number, couponCode?: string) =>
    apiFetch<CreateOrderResponse>('/api/billing/create-order', {
      method: 'POST',
      body: JSON.stringify({ projectId, couponCode: couponCode || null }),
    }),

  createPlanOrder: (payload: {
    planCode: string;
    projects: ProjectDraft[];
    couponCode?: string;
  }) =>
    apiFetch<CreateOrderResponse>('/api/billing/create-plan-order', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyPayment: (payload: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) =>
    apiFetch<{
      status: string;
      message: string;
      newExpiresAt?: string;
      createdProject?: Project;
      createdProjects?: Project[];
      remainingProjectCredits?: number;
    }>('/api/billing/verify-payment', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Admin endpoints
  getAdminOverview: () => apiFetch<AdminOverview>('/api/admin/overview'),
  getClients: () => apiFetch<User[]>('/api/admin/clients'),

  createClient: (payload: {
    username: string;
    password: string;
    fullName: string;
    companyName?: string;
    email: string;
    phone?: string;
  }) =>
    apiFetch<User>('/api/admin/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateClient: (
    id: number,
    payload: {
      fullName: string;
      companyName?: string;
      email: string;
      phone?: string;
      newPassword?: string;
    }
  ) =>
    apiFetch<User>(`/api/admin/clients/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteClient: (id: number) =>
    apiFetch<{ deleted: boolean }>(`/api/admin/clients/${id}`, { method: 'DELETE' }),

  createProject: (payload: {
    ownerId?: number;
    newClient?: {
      username: string;
      password: string;
      fullName: string;
      companyName?: string;
      email: string;
      phone?: string;
    };
    projectName: string;
    city?: string;
    reraNumber?: string;
    siteDomain?: string;
    monthlyPriceInr: number;
    initialValidDays: number;
  }) =>
    apiFetch<Project>('/api/admin/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProject: (
    id: number,
    payload: {
      ownerId: number;
      projectName: string;
      city?: string;
      reraNumber?: string;
      siteDomain?: string;
      monthlyPriceInr: number;
      plotsJson?: string;
    }
  ) =>
    apiFetch<Project>(`/api/admin/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteProject: (id: number) =>
    apiFetch<{ deleted: boolean }>(`/api/admin/projects/${id}`, { method: 'DELETE' }),

  updateProjectSubscription: (
    id: number,
    payload: { action: 'EXTEND' | 'WARN_SOON' | 'EXPIRE'; days?: number; graceDays?: number }
  ) =>
    apiFetch<Project & { whatsappWarning?: WhatsappWarningPayload }>(`/api/admin/projects/${id}/subscription`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getAdminCoupons: () => apiFetch<Coupon[]>('/api/admin/coupons'),

  createAdminCoupon: (payload: {
    code: string;
    discountPercent: number;
    title?: string;
    description?: string;
  }) =>
    apiFetch<Coupon>('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleAdminCoupon: (id: number) =>
    apiFetch<Coupon>(`/api/admin/coupons/${id}/toggle`, { method: 'PATCH' }),

  deleteAdminCoupon: (id: number) =>
    apiFetch<{ deleted: boolean; id: number }>(`/api/admin/coupons/${id}`, { method: 'DELETE' }),

  expireProjectNow: (projectId: number) =>
    apiFetch<Project>(`/api/admin/projects/${projectId}/expire-now`, {
      method: 'POST',
    }),

  runRemindersNow: () =>
    apiFetch<{ checkedSubscriptions: number; remindersDispatched: number; currentlyBlocked: number }>(
      '/api/admin/reminders/run-now',
      { method: 'POST' }
    ),

  getAdminModifications: () => apiFetch<ProjectModification[]>('/api/admin/modifications'),

  updateModificationStatus: (
    id: number,
    payload: { status: ModificationStatus; adminNote?: string }
  ) =>
    apiFetch<ProjectModification>(`/api/admin/modifications/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Public delivered plotting-site endpoints
  getSiteProjectData: (licenseKey: string) =>
    apiFetch<SiteDataResponse>(
      `/api/license/project-data?key=${encodeURIComponent(licenseKey)}`,
      {},
      true
    ),

  captureSiteLead: (payload: {
    licenseKey: string;
    buyerName: string;
    buyerPhone: string;
    buyerEmail?: string;
    source?: string;
    utmCampaign?: string;
    plotInterest?: string;
    notes?: string;
  }) =>
    apiFetch<{ leadId: number; deduplicated: boolean; message: string }>('/api/leads/capture', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

