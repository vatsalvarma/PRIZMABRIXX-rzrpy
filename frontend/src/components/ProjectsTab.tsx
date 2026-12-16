import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Calendar,
  Check,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Filter,
  KeyRound,
  Lock,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type {
  CouponPreviewResponse,
  CreateOrderResponse,
  Payment,
  Project,
  ProjectDraft,
  SubscriptionPlan,
  User,
} from '../types';
import { api } from '../api';
import { RazorpayModal } from './RazorpayModal';
import { AnimatedCounter, EASE_SMOOTH, MiniDotSparkline, MiniGradientBars } from './MotionPrimitives';

interface ProjectsTabProps {
  user: User;
  projects: Project[];
  plans: SubscriptionPlan[];
  payments: Payment[];
  initialLicenseKey?: string | null;
  onRefresh: () => void;
  onPreviewSite: (licenseKey: string) => void;
  onOpenProjectDetails: (projectId: number) => void;
  onNotify: (msg: string) => void;
}

const emptyDraft = (): ProjectDraft => ({
  projectName: '',
  city: '',
  reraNumber: '',
  siteDomain: '',
});

const resizeDrafts = (prev: ProjectDraft[], count: number): ProjectDraft[] =>
  Array.from({ length: count }, (_, idx) => prev[idx] ?? emptyDraft());

const FALLBACK_PLANS: SubscriptionPlan[] = [
  {
    id: 1,
    code: 'SINGLE_1',
    name: '1 Project Plan',
    projectCount: 1,
    priceInr: 2999,
    originalPriceInr: 2999,
    savingsInr: 0,
    validityDays: 30,
    badge: 'Single Site',
    description: 'Create 1 active licensed plotting website with full CRM & WhatsApp alerts.',
    active: true,
  },
  {
    id: 2,
    code: 'BUNDLE_3',
    name: '3 Projects Bundle',
    projectCount: 3,
    priceInr: 7499,
    originalPriceInr: 8997,
    savingsInr: 1498,
    validityDays: 30,
    badge: 'Most Popular',
    description: 'Create 3 active licensed plotting websites together & save Rs 1,498.',
    active: true,
  },
  {
    id: 3,
    code: 'BUNDLE_5',
    name: '5 Projects Pro Pack',
    projectCount: 5,
    priceInr: 10999,
    originalPriceInr: 14995,
    savingsInr: 3996,
    validityDays: 30,
    badge: 'Best Value',
    description: 'Create 5 active licensed plotting websites together & save Rs 3,996.',
    active: true,
  },
];

export function ProjectsTab({
  user,
  projects,
  plans,
  payments,
  initialLicenseKey,
  onRefresh,
  onPreviewSite,
  onOpenProjectDetails,
  onNotify,
}: ProjectsTabProps) {
  const [activeOrder, setActiveOrder] = useState<CreateOrderResponse | null>(null);
  const [pendingPlanContext, setPendingPlanContext] = useState<{
    planCode: string;
    projects: ProjectDraft[];
  } | null>(null);
  const [busyProjectId, setBusyProjectId] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>('SINGLE_1');
  const [projectDrafts, setProjectDrafts] = useState<ProjectDraft[]>(() => [emptyDraft()]);
  const [showPlanCouponInput, setShowPlanCouponInput] = useState(false);
  const [planCouponInput, setPlanCouponInput] = useState('');
  const [appliedPlanCoupon, setAppliedPlanCoupon] = useState<CouponPreviewResponse | null>(null);
  const [couponError, setCouponError] = useState('');
  const [creatingPlanOrder, setCreatingPlanOrder] = useState(false);

  const [statusTab, setStatusTab] = useState<'ALL' | 'ACTIVE' | 'EXPIRED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const matchedInit = initialLicenseKey
    ? projects.find((p) => p.licenseKey === initialLicenseKey)?.id
    : undefined;
  const [selectedId, setSelectedId] = useState<number | null>(matchedInit ?? projects[0]?.id ?? null);
  const [payChoice, setPayChoice] = useState<'UPI' | 'RAZORPAY' | 'CARD'>('RAZORPAY');
  const [justCreatedProjects, setJustCreatedProjects] = useState<Project[]>([]);

  useEffect(() => {
    if (!initialLicenseKey || projects.length === 0) return;
    const match = projects.find((p) => p.licenseKey === initialLicenseKey);
    if (match) {
      setSelectedId(match.id);
    }
  }, [initialLicenseKey, projects]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (statusTab === 'ACTIVE' && p.status === 'EXPIRED') return false;
      if (statusTab === 'EXPIRED' && p.status !== 'EXPIRED') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          p.projectName.toLowerCase().includes(q) ||
          p.licenseKey.toLowerCase().includes(q) ||
          (p.city || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [projects, statusTab, searchQuery]);

  const selectedProject =
    filteredProjects.find((p) => p.id === selectedId) || filteredProjects[0] || projects[0] || null;

  const overdueTotal = useMemo(
    () => projects.filter((p) => p.status === 'EXPIRED').reduce((acc, p) => acc + p.monthlyPriceInr, 0),
    [projects]
  );
  const mrrTotal = useMemo(
    () => projects.reduce((acc, p) => acc + p.monthlyPriceInr, 0),
    [projects]
  );
  const avgDaysLeft = useMemo(() => {
    if (projects.length === 0) return 0;
    const sum = projects.reduce((acc, p) => acc + Math.max(0, p.daysRemaining), 0);
    return Math.round(sum / projects.length);
  }, [projects]);
  const capturedTotal = useMemo(
    () => payments.filter((p) => p.status === 'CAPTURED').reduce((acc, p) => acc + p.amountInr, 0),
    [payments]
  );

  const activeCount = projects.filter((p) => p.status !== 'EXPIRED').length;
  const expiredCount = projects.filter((p) => p.status === 'EXPIRED').length;

  async function handleStartRecharge(projectId: number) {
    setBusyProjectId(projectId);
    setPendingPlanContext(null);
    try {
      const order = await api.createOrder(projectId);
      setActiveOrder(order);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to start payment');
    } finally {
      setBusyProjectId(null);
    }
  }

  const effectivePlans = plans.length > 0 ? plans : FALLBACK_PLANS;
  const chosenPlan = effectivePlans.find((pl) => pl.code === selectedPlanCode) || effectivePlans[0];
  const availableCredits = user.projectCredits ?? 0;

  function updateDraftField(index: number, field: keyof ProjectDraft, value: string) {
    setProjectDrafts((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  }

  async function handleSelectPlan(code: string) {
    setSelectedPlanCode(code);
    setCouponError('');
    const nextPlan = effectivePlans.find((pl) => pl.code === code);
    if (nextPlan) {
      setProjectDrafts((prev) => resizeDrafts(prev, nextPlan.projectCount));
    }
    if (appliedPlanCoupon && nextPlan) {
      try {
        const refreshed = await api.validateCoupon(appliedPlanCoupon.code, nextPlan.priceInr);
        setAppliedPlanCoupon(refreshed);
      } catch {
        setAppliedPlanCoupon(null);
      }
    }
  }

  async function handleApplyPlanCoupon() {
    if (!chosenPlan || !planCouponInput.trim()) return;
    setCouponError('');
    try {
      const res = await api.validateCoupon(planCouponInput.trim(), chosenPlan.priceInr);
      setAppliedPlanCoupon(res);
      onNotify(`Coupon ${res.code} applied (-${res.discountPercent}%)!`);
    } catch (err) {
      setAppliedPlanCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon');
    }
  }

  async function handleUseBundleCredit() {
    const first = projectDrafts[0] || emptyDraft();
    if (!first.projectName.trim()) {
      setCouponError('Please enter Project #1 name first to use a prepaid slot');
      return;
    }
    setCreatingPlanOrder(true);
    setCouponError('');
    try {
      const created = await api.useProjectCredit(first);
      setShowCreateModal(false);
      setProjectDrafts(resizeDrafts([], chosenPlan.projectCount));
      setSelectedId(created.id);
      setJustCreatedProjects([created]);
      onNotify(`Created ${created.projectName} (${created.licenseKey}) using prepaid slot!`);
      onRefresh();
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Unable to use bundle credit');
    } finally {
      setCreatingPlanOrder(false);
    }
  }

  async function handlePayAndCreateProject(e: React.FormEvent) {
    e.preventDefault();
    if (!chosenPlan) return;
    for (let i = 0; i < projectDrafts.length; i++) {
      if (!projectDrafts[i].projectName.trim()) {
        setCouponError(`Please enter a Project Name for Project #${i + 1}`);
        return;
      }
    }
    setCreatingPlanOrder(true);
    setCouponError('');
    try {
      const ctx = {
        planCode: chosenPlan.code,
        projects: projectDrafts.map((d) => ({
          projectName: d.projectName.trim(),
          city: d.city.trim(),
          reraNumber: d.reraNumber.trim(),
          siteDomain: d.siteDomain.trim(),
        })),
      };
      const order = await api.createPlanOrder({
        ...ctx,
        couponCode: appliedPlanCoupon?.code,
      });
      setPendingPlanContext(ctx);
      setShowCreateModal(false);
      setActiveOrder(order);
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Unable to start Razorpay checkout');
    } finally {
      setCreatingPlanOrder(false);
    }
  }

  function handleCopy(text: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(text);
    setTimeout(() => setCopiedKey(null), 1500);
  }

  const barData = projects.slice(0, 6).map((p) => ({
    label: p.projectName.split(' ')[0].slice(0, 5),
    pct: Math.min(100, Math.round((p.monthlyPriceInr / 4500) * 100)),
  }));

  const sparkPoints =
    projects.length > 1
      ? projects.map((p) => Math.max(1, p.daysRemaining + 5))
      : [12, 16, 14, 22, 19, 26];

  const selectedPayments = useMemo(
    () => payments.filter((pay) => pay.projectId === selectedProject?.id).slice(0, 2),
    [payments, selectedProject]
  );

  return (
    <div className="space-y-5">
      {/* Page Title Header Row (Finnova style) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => selectedProject && onPreviewSite(selectedProject.licenseKey)}
            title="Preview plotting site"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:border-[#5B4DF7] hover:text-[#5B4DF7] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#14132A]">
              Projects &amp; Billing
            </h1>
            <p className="text-xs text-slate-500">
              Manage licensed plotting projects, view cycle status &amp; recharge via Razorpay in one place.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {availableCredits > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
              <Sparkles className="h-3.5 w-3.5" /> {availableCredits} Bundle Slot(s) Left
            </span>
          )}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              setCouponError('');
              setShowCreateModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#14132A] px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-[#25234a] cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Create Project
          </motion.button>
          <button
            onClick={() => selectedProject && handleCopy(selectedProject.licenseKey)}
            title="Copy selected license key"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:border-[#5B4DF7] cursor-pointer"
          >
            {copiedKey === selectedProject?.licenseKey ? (
              <Check className="h-4 w-4 text-emerald-600" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
          </button>
          {selectedProject && (
            <>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => onOpenProjectDetails(selectedProject.id)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DDDDF7] bg-white px-4 py-2.5 text-xs font-bold text-[#5B4DF7] shadow-xs hover:border-[#5B4DF7] hover:bg-[#F8F8FE] cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Details
                {(selectedProject.modificationCount ?? 0) > 0 && (
                  <span className="rounded-full bg-[#EEF0FF] px-1.5 py-0.5 text-[10px] font-extrabold text-[#5B4DF7]">
                    {selectedProject.modificationCount}
                  </span>
                )}
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => handleStartRecharge(selectedProject.id)}
                disabled={busyProjectId === selectedProject.id}
                className="btn-sheen inline-flex items-center gap-2 rounded-full bg-[#5B4DF7] px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-[#5B4DF7]/25 hover:bg-[#4E40EB] cursor-pointer"
              >
                <CreditCard className="h-4 w-4" />
                {busyProjectId === selectedProject.id
                  ? 'Opening...'
                  : `Pay / Recharge`}
              </motion.button>
            </>
          )}
        </div>
      </div>

      {/* 4-Card Bento KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Overdue / Blocked */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE_SMOOTH }}
          className="finnova-card flex flex-col justify-between rounded-[24px] p-5"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Overdue / Blocked</div>
              <div className="mt-1 font-display text-2xl font-bold text-[#14132A]">
                <AnimatedCounter value={overdueTotal} prefix="₹" />
              </div>
              <div className="mt-1 text-[11px] font-semibold text-rose-500">
                {expiredCount} project(s) showing 402 Lock
              </div>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-500">
              <Lock className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#F5F6FA] px-3 py-2.5 text-xs">
            <span className="font-medium text-slate-600">Auto-lock active</span>
            <span className="rounded-full bg-white px-2.5 py-0.5 font-mono font-semibold text-[#5B4DF7] shadow-2xs">
              402 Guard
            </span>
          </div>
        </motion.div>

        {/* Card 2: Monthly Plan Value + Gradient Bars */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05, ease: EASE_SMOOTH }}
          className="finnova-card flex flex-col justify-between rounded-[24px] p-5"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Total Monthly Billing</div>
              <div className="mt-1 font-display text-2xl font-bold text-[#14132A]">
                <AnimatedCounter value={mrrTotal} prefix="₹" />
              </div>
              <div className="mt-1 text-[11px] font-semibold text-[#5B4DF7]">
                {projects.length} licensed project(s)
              </div>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-indigo-200 bg-indigo-50 text-[#5B4DF7]">
              <Calendar className="h-3.5 w-3.5" />
            </div>
          </div>
          <MiniGradientBars
            values={barData.length > 0 ? barData : [{ label: 'Plan', pct: 60 }]}
          />
        </motion.div>

        {/* Card 3: Avg Time Remaining + Curved Dot Line */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.1, ease: EASE_SMOOTH }}
          className="finnova-card flex flex-col justify-between rounded-[24px] p-5"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Average cycle remaining</div>
              <div className="mt-1 font-display text-2xl font-bold text-[#14132A]">
                {avgDaysLeft} <span className="text-sm font-semibold text-slate-500">days</span>
              </div>
              <div className="mt-1 text-[11px] font-semibold text-emerald-600">
                9 AM Cron reminder active
              </div>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600">
              <Clock className="h-3.5 w-3.5" />
            </div>
          </div>
          <MiniDotSparkline points={sparkPoints} />
        </motion.div>

        {/* Card 4: Payment Gateway / Instant Recharge (3-Card Strip + Dark Pill Button) */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.15, ease: EASE_SMOOTH }}
          className="finnova-card flex flex-col justify-between rounded-[24px] p-5"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Collected via Razorpay</div>
              <div className="mt-1 font-display text-2xl font-bold text-[#14132A]">
                <AnimatedCounter value={capturedTotal} prefix="₹" />
              </div>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-3.5 w-3.5" />
            </div>
          </div>

          <div className="mt-3 flex items-end gap-1.5">
            {(['UPI', 'RAZORPAY', 'CARD'] as const).map((m) => {
              const active = payChoice === m;
              return (
                <button
                  key={m}
                  onClick={() => setPayChoice(m)}
                  className={`flex-1 rounded-xl p-2 text-left text-[10px] font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-br from-[#5B4DF7] to-[#7D72FF] text-white shadow-md shadow-[#5B4DF7]/25'
                      : 'border border-slate-200 bg-[#F8F9FD] text-slate-600 hover:border-[#5B4DF7]/50'
                  }`}
                >
                  <div>{m === 'UPI' ? '•••• UPI' : m === 'RAZORPAY' ? '•••• RZP' : '•••• Card'}</div>
                  <div className="mt-1 opacity-80">{m}</div>
                </button>
              );
            })}
            <button
              onClick={() => selectedProject && handleStartRecharge(selectedProject.id)}
              className="rounded-full bg-[#14132A] px-3 py-2 text-[11px] font-bold text-white hover:bg-[#232145] cursor-pointer shrink-0"
            >
              Pay
            </button>
          </div>
        </motion.div>
      </div>

      <AnimatePresence>
        {justCreatedProjects.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-xs shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="font-bold text-emerald-900">
                  {justCreatedProjects.length} Active Project(s) Created! Customize Your Website?
                </div>
                <div className="text-[11px] text-emerald-700">
                  Click <strong>Details</strong> on any newly created project to describe changes using text, images, and reference links.
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {justCreatedProjects.map((cp) => (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => onOpenProjectDetails(cp.id)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#5B4DF7] px-4 py-2 font-bold text-white shadow-sm hover:bg-[#4E40EB] cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  {cp.projectName} • Details →
                </button>
              ))}
              <button
                type="button"
                onClick={() => setJustCreatedProjects([])}
                title="Dismiss"
                className="rounded-full p-1.5 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter Strip Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
            <Filter className="h-3.5 w-3.5" /> Active filters
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#14132A] text-[10px] font-bold text-white">
              {(statusTab !== 'ALL' ? 1 : 0) + (searchQuery ? 1 : 0)}
            </span>
          </span>

          <select
            value={statusTab}
            onChange={(e) => setStatusTab(e.target.value as 'ALL' | 'ACTIVE' | 'EXPIRED')}
            className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700 outline-none"
          >
            <option value="ALL">All statuses ({projects.length})</option>
            <option value="ACTIVE">Active / Warning ({activeCount})</option>
            <option value="EXPIRED">Blocked / Expired ({expiredCount})</option>
          </select>
        </div>

        <div className="relative text-xs">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            placeholder="Search project or key..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="rounded-full border border-slate-200 bg-white pl-8 pr-4 py-2 text-slate-800 outline-none focus:border-[#5B4DF7]"
          />
        </div>
      </div>

      {/* SIGNATURE FINNOVA DARK MASTER-DETAIL PANEL */}
      <div className="finnova-dark-shell relative rounded-[28px] p-4 sm:p-6 pt-12 sm:pt-6 text-white">
        {/* Notched Top-Center White Pill Strip */}
        <div className="mx-auto mb-5 flex w-fit items-center gap-1 rounded-full bg-white p-1.5 shadow-lg text-xs">
          {(
            [
              ['ALL', 'All Projects', projects.length],
              ['ACTIVE', 'Active', activeCount],
              ['EXPIRED', 'Expired', expiredCount],
            ] as const
          ).map(([id, label, count]) => {
            const active = statusTab === id;
            return (
              <button
                key={id}
                onClick={() => setStatusTab(id)}
                className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-bold transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-600 hover:text-[#14132A]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="projectsNotchTab"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#5B4DF7]"
                  />
                )}
                <span className="relative z-10">{label}</span>
                <span
                  className={`relative z-10 rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Split Master List (Left) + Gradient Violet Detail Card (Right) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
          {/* Left Master List */}
          <div className="lg:col-span-5 space-y-2.5">
            <div className="flex items-center justify-between px-1 text-xs text-slate-400">
              <span className="font-semibold text-white">Plotting Projects</span>
              <span>{filteredProjects.length} total</span>
            </div>
            <div className="dark-slim-scroll space-y-2 max-h-[340px] overflow-y-auto pr-1.5">
              {filteredProjects.map((p) => {
                const isSelected = selectedProject?.id === p.id;
                const badgeLabel =
                  p.status === 'EXPIRED' ? 'Expired' : p.status === 'EXPIRING_SOON' ? 'Warning' : 'Active';
                return (
                  <motion.button
                    key={p.id}
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => setSelectedId(p.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl p-3 text-left text-xs transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#5B4DF7] text-white shadow-lg shadow-[#5B4DF7]/35'
                        : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.11]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-white/10 text-indigo-300'
                        }`}
                      >
                        <Building2 className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-bold">{p.projectName}</div>
                        <div className={`truncate font-mono text-[11px] ${isSelected ? 'text-indigo-100' : 'text-slate-400'}`}>
                          {p.licenseKey} • {p.daysRemaining < 0 ? `${Math.abs(p.daysRemaining)}d overdue` : `${p.daysRemaining}d left`}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          isSelected
                            ? 'bg-white text-[#5B4DF7]'
                            : p.status === 'EXPIRED'
                            ? 'bg-rose-500/20 text-rose-300'
                            : p.status === 'EXPIRING_SOON'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {badgeLabel}
                      </span>
                      <span className="font-display font-bold">₹{p.monthlyPriceInr}</span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Right Gradient Violet Detail Panel */}
          <div className="lg:col-span-7">
            {selectedProject ? (
              <AnimatePresence mode="wait">
                <motion.div
                  key={selectedProject.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                  className="finnova-violet-panel flex h-full flex-col justify-between rounded-[24px] p-5 sm:p-6 text-white space-y-5"
                >
                  {/* Top Metadata Row */}
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-[11px] text-indigo-100">Project license</div>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className="font-display text-xl font-bold">{selectedProject.licenseKey}</span>
                        <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
                          {selectedProject.status.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-indigo-100">Project &amp; City</div>
                      <div className="mt-0.5 font-display text-base font-bold">
                        {selectedProject.projectName}
                      </div>
                      <div className="text-[11px] text-indigo-100">
                        {selectedProject.city || 'India'} {selectedProject.reraNumber ? `• ${selectedProject.reraNumber}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-sm font-bold text-[#5B4DF7]">
                        {selectedProject.ownerName.charAt(0).toUpperCase()}
                      </div>
                      <div className="text-xs">
                        <div className="font-bold">{selectedProject.ownerName}</div>
                        <div className="text-[11px] text-indigo-100">
                          {selectedProject.companyName || 'Builder Client'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 4 Glassmorphic Sub-Cards (matching Finnova details row) */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="finnova-subglass rounded-2xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-indigo-100">
                        <span className="text-[11px]">Monthly Plan</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </div>
                      <div className="font-display text-lg font-bold">₹{selectedProject.monthlyPriceInr}</div>
                    </div>

                    <div className="finnova-subglass rounded-2xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-indigo-100">
                        <span className="text-[11px]">Time Left</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </div>
                      <div className="font-display text-lg font-bold">
                        {selectedProject.daysRemaining < 0
                          ? `${Math.abs(selectedProject.daysRemaining)}d late`
                          : `${selectedProject.daysRemaining} days`}
                      </div>
                    </div>

                    <div className="finnova-subglass rounded-2xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-indigo-100">
                        <span className="text-[11px]">Ad Leads</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </div>
                      <div className="font-display text-lg font-bold">{selectedProject.leadCount}</div>
                    </div>

                    <button
                      onClick={() => onPreviewSite(selectedProject.licenseKey)}
                      className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-white/40 bg-white/5 p-3.5 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer transition-colors"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Preview Site
                    </button>
                  </div>

                  {/* Bottom Summary + Actions */}
                  <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 border-t border-white/20 pt-4">
                    <div className="flex items-center gap-3 xl:gap-4 text-xs min-w-0">
                      <div className="whitespace-nowrap">
                        <div className="text-[10px] text-indigo-100">Plan Renewal</div>
                        <div className="font-display text-xs xl:text-sm font-bold">₹{selectedProject.monthlyPriceInr} / 30d</div>
                      </div>
                      <div className="whitespace-nowrap">
                        <div className="text-[10px] text-indigo-100">Expires</div>
                        <div className="font-display text-xs xl:text-sm font-bold">
                          {new Date(selectedProject.expiresAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="whitespace-nowrap">
                        <div className="text-[10px] text-indigo-100">Last Payment</div>
                        <div className="font-display text-xs xl:text-sm font-bold">
                          {selectedPayments[0] ? `₹${selectedPayments[0].amountInr} (${selectedPayments[0].status})` : 'No tx yet'}
                        </div>
                      </div>
                    </div>

                    <div className="ml-auto flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleCopy(selectedProject.licenseKey)}
                        title="Copy license key"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
                      >
                        {copiedKey === selectedProject.licenseKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        onClick={() => onPreviewSite(selectedProject.licenseKey)}
                        title="Open site preview"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                      </button>
                      <motion.button
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => onOpenProjectDetails(selectedProject.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-white/35 bg-white/15 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/25 cursor-pointer whitespace-nowrap"
                      >
                        <SlidersHorizontal className="h-3 w-3" />
                        Details
                        {(selectedProject.modificationCount ?? 0) > 0 && (
                          <span className="rounded-full bg-white text-[#5B4DF7] px-1.5 py-0.5 text-[10px] font-extrabold">
                            {selectedProject.modificationCount}
                          </span>
                        )}
                      </motion.button>
                      <motion.button
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => handleStartRecharge(selectedProject.id)}
                        disabled={busyProjectId === selectedProject.id}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[11px] font-bold text-[#14132A] shadow-lg hover:bg-indigo-50 cursor-pointer whitespace-nowrap"
                      >
                        <CreditCard className="h-3.5 w-3.5 text-[#5B4DF7]" />
                        {selectedProject.status === 'EXPIRED' ? 'Unlock now' : 'Recharge now'}
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-4 rounded-3xl border border-white/10 p-10 text-center text-xs text-slate-300">
                <div>
                  {projects.length === 0
                    ? 'You do not have any plotting projects yet. Pick a plan to launch your first licensed project!'
                    : 'No projects match this filter.'}
                </div>
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#5B4DF7] px-5 py-2.5 text-xs font-bold text-white shadow-lg cursor-pointer"
                >
                  <Plus className="h-4 w-4" /> Create Project &amp; View Plans
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Compact Recent Razorpay Transactions Card */}
      {payments.length > 0 && (
        <div className="finnova-card rounded-[24px] p-5">
          <div className="mb-3 flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#5B4DF7]" />
            <h3 className="font-display text-sm font-bold text-[#14132A]">Recent Razorpay Receipts</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400">
                  <th className="py-2 pr-3">Project</th>
                  <th className="py-2 pr-3">Order ID</th>
                  <th className="py-2 pr-3">Payment ID</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-[#F8F9FD]">
                    <td className="py-2.5 pr-3 font-semibold text-[#14132A]">{pay.projectName}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-500">{pay.razorpayOrderId}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-500">{pay.razorpayPaymentId || '—'}</td>
                    <td className="py-2.5 pr-3 font-bold text-[#5B4DF7]">
                      ₹{pay.amountInr}
                      {pay.couponCode && (
                        <span className="ml-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          {pay.couponCode} -{pay.discountPercent}%
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          pay.status === 'CAPTURED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : pay.status === 'FAILED'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {pay.status} {pay.demoMode ? '(Demo)' : ''}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-500">
                      {new Date(pay.paidAt || pay.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CREATE PROJECT & 3-CARD PRICING MODAL (Dark SaaS Cards UI) */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-start justify-center bg-[#0B0C16]/85 p-3 sm:p-6 backdrop-blur-md overflow-y-auto"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.95, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onSubmit={handlePayAndCreateProject}
              className="w-full max-w-5xl rounded-[28px] border border-white/12 bg-[#11121F] p-5 sm:p-7 text-white shadow-2xl space-y-6 text-xs"
            >
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold text-indigo-300">
                    <Sparkles className="h-3 w-3 text-[#5B4DF7]" /> Launch Project &amp; Pick Plan (30-Day License)
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                    Choose the plan for your plotting websites
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-full border border-white/15 bg-white/5 p-2 text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {availableCredits > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4">
                  <div>
                    <div className="font-bold text-emerald-300 text-sm">
                      You already have {availableCredits} Prepaid Bundle Project Slot(s) Available!
                    </div>
                    <div className="text-xs text-emerald-200/80">
                      Fill in Project Name below and activate your next project right away for ₹0.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={creatingPlanOrder}
                    onClick={handleUseBundleCredit}
                    className="rounded-full bg-emerald-500 px-5 py-2 font-bold text-white shadow-lg hover:bg-emerald-400 cursor-pointer"
                  >
                    Use 1 Slot (₹0 — Create Now)
                  </button>
                </div>
              )}

              {/* 3 SIDE-BY-SIDE PRICING CARDS */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                {effectivePlans.map((pl) => {
                  const isSelected = chosenPlan.code === pl.code;
                  const isFeatured = pl.projectCount > 1;
                  const perProject = Math.round(pl.priceInr / pl.projectCount);
                  const discountedPrice =
                    isSelected && appliedPlanCoupon ? appliedPlanCoupon.finalAmountInr : pl.priceInr;

                  const features =
                    pl.projectCount === 1
                      ? [
                          '1 Licensed Plotting Website',
                          'Auto-Lock Script (<head> guard.js)',
                          'Meta, OLX & 99acres Lead Capture CRM',
                          'WhatsApp & Email Expiry Warnings',
                        ]
                      : pl.projectCount === 3
                      ? [
                          '3 Active Projects Created Together',
                          `Only ₹${perProject.toLocaleString('en-IN')} / project`,
                          '3 Unique License Keys Generated Instantly',
                          'Instant Admin Live Notification + CRM',
                        ]
                      : [
                          '5 Active Projects Created Together',
                          `Lowest ₹${perProject.toLocaleString('en-IN')} / project`,
                          '5 Unique License Keys Generated Instantly',
                          'Maximum Bundle + Coupon Stack Savings',
                        ];

                  return (
                    <div
                      key={pl.code}
                      onClick={() => handleSelectPlan(pl.code)}
                      className={`relative rounded-[22px] overflow-hidden flex flex-col transition-all cursor-pointer ${
                        isSelected
                          ? 'border-2 border-[#3B82F6] bg-gradient-to-b from-[#17213D] via-[#13172B] to-[#11121F] shadow-xl shadow-[#3B82F6]/20'
                          : 'border border-white/15 bg-[#171828] hover:border-white/35'
                      }`}
                    >
                      {/* Top Blue/Violet Promo Strip matching Reference Image */}
                      {isFeatured ? (
                        <div className="bg-gradient-to-r from-[#2563EB] to-[#5B4DF7] px-4 py-1.5 text-center text-[11px] font-bold text-white">
                          {pl.badge} — Save ₹{pl.savingsInr.toLocaleString('en-IN')}
                        </div>
                      ) : (
                        <div className="bg-white/[0.04] px-4 py-1.5 text-center text-[11px] font-semibold text-slate-400">
                          {pl.badge || 'Starter'}
                        </div>
                      )}

                      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-indigo-300">
                              {pl.projectCount} Project{pl.projectCount > 1 ? 's' : ''}
                            </span>
                            {isSelected && (
                              <span className="rounded-full bg-[#2563EB] px-2.5 py-0.5 text-[10px] font-bold text-white">
                                Selected
                              </span>
                            )}
                          </div>

                          <div>
                            <h4 className="font-display text-xl font-bold text-white">{pl.name}</h4>
                            <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">{pl.description}</p>
                          </div>

                          {/* Price Display */}
                          <div className="flex items-baseline gap-2 pt-1">
                            {pl.savingsInr > 0 && (
                              <span className="text-sm font-semibold text-slate-500 line-through">
                                ₹{pl.originalPriceInr.toLocaleString('en-IN')}
                              </span>
                            )}
                            {isSelected && appliedPlanCoupon && (
                              <span className="text-sm font-semibold text-slate-500 line-through">
                                ₹{pl.priceInr.toLocaleString('en-IN')}
                              </span>
                            )}
                            <span className="font-display text-3xl font-bold text-white">
                              ₹{discountedPrice.toLocaleString('en-IN')}
                            </span>
                            <span className="text-xs text-slate-400">/ month</span>
                          </div>

                          {/* Select CTA pill */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectPlan(pl.code);
                            }}
                            className={`w-full rounded-full py-2.5 text-xs font-bold transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-gradient-to-r from-[#2563EB] to-[#5B4DF7] text-white shadow-md shadow-[#2563EB]/30'
                                : isFeatured
                                ? 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
                                : 'bg-white/5 text-slate-200 hover:bg-white/15 border border-white/15'
                            }`}
                          >
                            {isSelected ? `✓ Selected (${pl.projectCount} Project${pl.projectCount > 1 ? 's' : ''})` : `Select ${pl.projectCount} Project Plan`}
                          </button>

                          {/* Inner Translucent Breakdown Box like Reference */}
                          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 flex items-center justify-between text-[11px]">
                            <div>
                              <div className="font-semibold text-white">Per-site rate</div>
                              <div className="text-slate-400">30-day active guard</div>
                            </div>
                            <div className="text-right font-bold text-indigo-300">
                              ₹{perProject.toLocaleString('en-IN')} / site
                            </div>
                          </div>
                        </div>

                        {/* Feature Checklist */}
                        <ul className="space-y-2 pt-2 border-t border-white/10">
                          {features.map((feat) => (
                            <li key={feat} className="flex items-start gap-2 text-[11px] text-slate-300">
                              <Check className="h-3.5 w-3.5 shrink-0 text-[#60A5FA] mt-0.5" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* STEP 2: MULTI-PROJECT DETAILS (1, 3, or 5 FORMS) & COUPON + PAY BAR */}
              <div className="rounded-2xl border border-white/12 bg-[#171828] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-sm text-white">
                    Enter Details for All {chosenPlan.projectCount} Project{chosenPlan.projectCount > 1 ? 's' : ''}
                  </div>
                  <span className="rounded-full bg-[#2563EB]/20 border border-[#3B82F6]/40 px-3 py-0.5 text-[11px] font-semibold text-indigo-300">
                    All {chosenPlan.projectCount} will activate immediately after Razorpay payment
                  </span>
                </div>

                <div className="space-y-3">
                  {projectDrafts.map((draft, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-white/10 bg-[#10111D]/80 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-indigo-300">Project #{idx + 1}</span>
                        <span className="text-[11px] text-slate-400">Gets own License Key • ACTIVE 30d</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <div>
                          <label className="mb-1 block font-semibold text-slate-300">
                            Project #{idx + 1} Name *
                          </label>
                          <input
                            required
                            placeholder={`e.g. Emerald Greens ${idx + 1}`}
                            value={draft.projectName}
                            onChange={(e) => updateDraftField(idx, 'projectName', e.target.value)}
                            className="w-full rounded-xl border border-white/15 bg-[#16182A] px-3 py-2 text-white placeholder:text-slate-500 outline-none focus:border-[#3B82F6]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block font-semibold text-slate-300">City</label>
                          <input
                            placeholder="e.g. Pune"
                            value={draft.city}
                            onChange={(e) => updateDraftField(idx, 'city', e.target.value)}
                            className="w-full rounded-xl border border-white/15 bg-[#16182A] px-3 py-2 text-white placeholder:text-slate-500 outline-none focus:border-[#3B82F6]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block font-semibold text-slate-300">RERA Number</label>
                          <input
                            placeholder="Optional"
                            value={draft.reraNumber}
                            onChange={(e) => updateDraftField(idx, 'reraNumber', e.target.value)}
                            className="w-full rounded-xl border border-white/15 bg-[#16182A] px-3 py-2 text-white placeholder:text-slate-500 outline-none focus:border-[#3B82F6]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block font-semibold text-slate-300">Website URL</label>
                          <input
                            placeholder="https://yoursite.com"
                            value={draft.siteDomain}
                            onChange={(e) => updateDraftField(idx, 'siteDomain', e.target.value)}
                            className="w-full rounded-xl border border-white/15 bg-[#16182A] px-3 py-2 text-white placeholder:text-slate-500 outline-none focus:border-[#3B82F6]"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Coupon Apply Row + Pay CTA */}
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pt-2 border-t border-white/10">
                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowPlanCouponInput(!showPlanCouponInput)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 font-bold text-indigo-300 hover:bg-white/15 cursor-pointer"
                      >
                        <Tag className="h-3.5 w-3.5" />
                        {showPlanCouponInput ? 'Hide Coupon Box' : 'Use Coupon'}
                      </button>

                      {appliedPlanCoupon && (
                        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 font-bold text-emerald-300">
                          {appliedPlanCoupon.code} Applied (-{appliedPlanCoupon.discountPercent}% • Saved ₹{appliedPlanCoupon.discountInr})
                          <button
                            type="button"
                            onClick={() => {
                              setAppliedPlanCoupon(null);
                              setPlanCouponInput('');
                            }}
                            className="text-rose-300 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </span>
                      )}
                    </div>

                    {showPlanCouponInput && (
                      <div className="flex max-w-md gap-2">
                        <input
                          placeholder="Paste coupon (e.g. PLOT5, PLOT10, PLOT15, PLOT20)"
                          value={planCouponInput}
                          onChange={(e) => setPlanCouponInput(e.target.value.toUpperCase())}
                          className="flex-1 rounded-xl border border-white/15 bg-[#10111D] px-3 py-2 font-mono font-semibold text-white uppercase placeholder:text-slate-500 outline-none focus:border-[#3B82F6]"
                        />
                        <button
                          type="button"
                          onClick={handleApplyPlanCoupon}
                          className="rounded-xl bg-[#2563EB] px-4 py-2 font-bold text-white hover:bg-[#3B82F6] cursor-pointer"
                        >
                          Apply
                        </button>
                      </div>
                    )}

                    {couponError && (
                      <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-rose-200 font-medium">
                        {couponError}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4">
                    <div className="text-left lg:text-right">
                      <div className="text-[11px] text-slate-400">{chosenPlan.name}</div>
                      <div className="flex items-baseline gap-2">
                        <span className="font-display text-2xl font-bold text-white">
                          ₹{(appliedPlanCoupon ? appliedPlanCoupon.finalAmountInr : chosenPlan.priceInr).toLocaleString('en-IN')}
                        </span>
                        {appliedPlanCoupon && (
                          <span className="text-slate-400 line-through">
                            ₹{appliedPlanCoupon.originalAmountInr.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      disabled={creatingPlanOrder}
                      type="submit"
                      className="btn-sheen inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2563EB] to-[#5B4DF7] px-6 py-3 text-xs sm:text-sm font-bold text-white shadow-lg shadow-[#2563EB]/30 cursor-pointer"
                    >
                      <CreditCard className="h-4 w-4" />
                      {creatingPlanOrder
                        ? 'Preparing Order...'
                        : `Pay ₹${(appliedPlanCoupon ? appliedPlanCoupon.finalAmountInr : chosenPlan.priceInr).toLocaleString('en-IN')} via Razorpay`}
                    </button>
                  </div>
                </div>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {activeOrder && (
        <RazorpayModal
          order={activeOrder}
          onOrderUpdate={(updated) => setActiveOrder(updated)}
          onApplyCoupon={async (couponCode) => {
            if (pendingPlanContext) {
              return api.createPlanOrder({
                ...pendingPlanContext,
                couponCode: couponCode || undefined,
              });
            }
            if (activeOrder.projectId) {
              return api.createOrder(activeOrder.projectId, couponCode || undefined);
            }
            throw new Error('Cannot change coupon on this order');
          }}
          onClose={() => {
            setActiveOrder(null);
            setPendingPlanContext(null);
          }}
          onSuccess={(msg, createdList) => {
            setActiveOrder(null);
            setPendingPlanContext(null);
            setProjectDrafts([emptyDraft()]);
            setSelectedPlanCode('SINGLE_1');
            setAppliedPlanCoupon(null);
            setPlanCouponInput('');
            if (createdList && createdList.length > 0) {
              setJustCreatedProjects(createdList);
              setSelectedId(createdList[0].id);
            } else {
              setSelectedId(null);
            }
            onNotify(msg);
            onRefresh();
          }}
        />
      )}
    </div>
  );
}
