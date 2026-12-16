export type Role = 'ADMIN' | 'CLIENT';
export type SubscriptionStatus = 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED';
export type LeadStatus = 'NEW' | 'CONTACTED' | 'SITE_VISIT' | 'CONVERTED';
export type ModificationStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';

export interface User {
  id: number;
  username: string;
  fullName: string;
  companyName?: string;
  email: string;
  phone?: string;
  role: Role;
  projectCount?: number;
  projectCredits?: number;
  planCreditsExpiresAt?: string | null;
}

export interface PlotItem {
  plotNo: string;
  sizeSqFt: number;
  facing: string;
  priceInr: number;
  status: 'AVAILABLE' | 'BOOKED' | 'SOLD';
}

export interface Project {
  id: number;
  ownerId: number;
  ownerName: string;
  ownerPhone?: string;
  companyName?: string;
  projectName: string;
  city?: string;
  reraNumber?: string;
  licenseKey: string;
  siteDomain?: string;
  monthlyPriceInr: number;
  plotsJson?: string;
  status: SubscriptionStatus;
  active: boolean;
  expiresAt: string;
  daysRemaining: number;
  leadCount: number;
  modificationCount?: number;
}

export interface ModificationImage {
  name: string;
  dataUrl: string;
}

export interface ProjectModification {
  id: number;
  projectId: number;
  projectName: string;
  licenseKey: string;
  city?: string;
  submittedById: number;
  submittedByName: string;
  instructions: string;
  referenceLinks: string[];
  images: ModificationImage[];
  status: ModificationStatus;
  adminNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Lead {
  id: number;
  projectId: number;
  projectName: string;
  licenseKey: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail?: string;
  source: string;
  utmCampaign?: string;
  plotInterest?: string;
  notes?: string;
  status: LeadStatus;
  createdAt: string;
}

export interface AdCampaign {
  id: number;
  projectId: number;
  projectName: string;
  platform: string;
  campaignName: string;
  utmSource: string;
  trackedUrl: string;
  clicksCount: number;
  createdAt: string;
}

export interface Payment {
  id: number;
  projectId: number;
  projectName: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  amountInr: number;
  originalAmountInr?: number;
  discountPercent?: number;
  discountInr?: number;
  couponCode?: string;
  planCode?: string;
  currency: string;
  status: 'CREATED' | 'CAPTURED' | 'FAILED';
  demoMode: boolean;
  paidAt?: string;
  createdAt: string;
}

export interface ReminderLog {
  id: number;
  projectId: number;
  projectName: string;
  channel: 'EMAIL' | 'WHATSAPP' | 'SMS';
  reminderType: string;
  recipient: string;
  messagePreview: string;
  sentAt: string;
}

export interface AdminOverview {
  totalClients: number;
  totalProjects: number;
  activeProjects: number;
  expiringSoonProjects: number;
  blockedProjects: number;
  totalLeads: number;
  totalCampaigns?: number;
  totalReminders?: number;
  totalCoupons?: number;
  totalRevenueInr: number;
  razorpayLiveConfigured: boolean;
}

export interface SubscriptionPlan {
  id: number;
  code: string;
  name: string;
  projectCount: number;
  priceInr: number;
  originalPriceInr: number;
  savingsInr: number;
  validityDays: number;
  badge?: string;
  description?: string;
  active: boolean;
}

export interface Coupon {
  id: number;
  code: string;
  discountPercent: number;
  title?: string;
  description?: string;
  active: boolean;
  usageCount: number;
  createdAt: string;
}

export interface CouponPreviewResponse {
  valid: boolean;
  code: string;
  title?: string;
  discountPercent: number;
  originalAmountInr: number;
  discountInr: number;
  finalAmountInr: number;
}

export interface WhatsappWarningPayload {
  logged: boolean;
  channel: string;
  recipientName: string;
  phone: string;
  cleanedPhone: string;
  message: string;
  waMeUrl: string | null;
  sentAt: string;
}

export interface AppNotification {
  id: number;
  recipientRole: string;
  recipientUserId?: number | null;
  eventType: string;
  title: string;
  message: string;
  projectId?: number | null;
  licenseKey?: string | null;
  read: boolean;
  createdAt: string;
}

export interface ProjectDraft {
  projectName: string;
  city: string;
  reraNumber: string;
  siteDomain: string;
}

export interface CreateOrderResponse {
  orderId: string;
  amountPaise: number;
  amountInr: number;
  originalAmountInr?: number;
  discountPercent?: number;
  discountInr?: number;
  couponCode?: string | null;
  planCode?: string | null;
  currency: string;
  keyId: string;
  demoMode: boolean;
  projectId: number | null;
  projectName: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
}

export interface SiteDataResponse {
  licenseKey: string;
  projectId: number;
  projectName: string;
  city?: string;
  reraNumber?: string;
  active: boolean;
  blocked: boolean;
  status: SubscriptionStatus;
  expiresAt: string;
  daysRemaining: number;
  monthlyPriceInr: number;
  warningMessage?: string | null;
  rechargeUrl: string;
  plots?: PlotItem[];
}

