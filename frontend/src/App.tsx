import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Bell,
  Building2,
  CheckCircle2,
  ExternalLink,
  Layers,
  Lock,
  LogOut,
  Megaphone,
  ShieldCheck,
  Sparkles,
  UserCog,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api';
import {
  getWebPushPermission,
  getWebSocketUrl,
  registerPushWorker,
  requestWebPushPermission,
  showWebPushNotification,
} from './notifications';
import type {
  AdCampaign,
  AdminOverview,
  AppNotification,
  Coupon,
  Lead,
  Payment,
  Project,
  ProjectModification,
  ReminderLog,
  SubscriptionPlan,
  User,
} from './types';
import { AmbientBackdrop, EASE_SMOOTH } from './components/MotionPrimitives';
import { ProjectsTab } from './components/ProjectsTab';
import { AdsLeadsTab } from './components/AdsLeadsTab';
import { AdminTab } from './components/AdminTab';
import { DeliveredSitePreview } from './components/DeliveredSitePreview';
import { ProjectDetailsPage } from './components/ProjectDetailsPage';

type Tab = 'projects' | 'ads' | 'admin';

function parseSiteHash(): string | null {
  const hash = window.location.hash;
  if (!hash.startsWith('#/site/')) return null;
  const raw = hash.slice('#/site/'.length).split('?')[0];
  return raw || null;
}

function parseProjectDetailsHash(): number | null {
  const hash = window.location.hash;
  if (!hash.startsWith('#/project-details/')) return null;
  const raw = Number(hash.slice('#/project-details/'.length).split('?')[0]);
  return Number.isFinite(raw) && raw > 0 ? raw : null;
}

function parseRechargeParam(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get('recharge');
}

export default function App() {
  const [siteKey, setSiteKey] = useState<string | null>(() => parseSiteHash());
  const [detailsProjectId, setDetailsProjectId] = useState<number | null>(() => parseProjectDetailsHash());
  const [rechargeKey] = useState<string | null>(() => parseRechargeParam());
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [username, setUsername] = useState('sunrise_builder');
  const [password, setPassword] = useState('Builder@123');
  const [signupForm, setSignupForm] = useState({
    username: '',
    password: '',
    fullName: '',
    phone: '',
    email: '',
    companyName: '',
  });
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<Tab>('projects');
  const [projects, setProjects] = useState<Project[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [reminders, setReminders] = useState<ReminderLog[]>([]);
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null);
  const [clients, setClients] = useState<User[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [modifications, setModifications] = useState<ProjectModification[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifDrawer, setShowNotifDrawer] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [syncVersion, setSyncVersion] = useState(0);
  const [pushPerm, setPushPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getWebPushPermission()
  );
  const [toast, setToast] = useState('');
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const onHash = () => {
      setSiteKey(parseSiteHash());
      setDetailsProjectId(parseProjectDetailsHash());
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  }, []);

  const loadPortalData = useCallback(async (loggedUser: User) => {
    const [freshUser, projList, planList, leadList, campList, payList, remList, notifRes] = await Promise.all([
      api.me(),
      api.getProjects(),
      api.getPlans().catch(() => []),
      api.getLeads(),
      api.getCampaigns(),
      api.getPayments(),
      api.getReminders(),
      api.getNotifications().catch(() => ({ items: [], unreadCount: 0 })),
    ]);
    setUser(freshUser);
    setProjects(projList);
    setPlans(planList);
    setLeads(leadList);
    setCampaigns(campList);
    setPayments(payList);
    setReminders(remList);
    setNotifications(notifRes.items);
    setUnreadCount(notifRes.unreadCount);

    if (loggedUser.role === 'ADMIN') {
      const [ov, cl, coupList, modList] = await Promise.all([
        api.getAdminOverview(),
        api.getClients(),
        api.getAdminCoupons().catch(() => []),
        api.getAdminModifications().catch(() => []),
      ]);
      setAdminOverview(ov);
      setClients(cl);
      setCoupons(coupList);
      setModifications(modList);
    }
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthChecked(true);
      return;
    }
    api
      .me()
      .then(async (u) => {
        setUser(u);
        setTab(rechargeKey ? 'projects' : u.role === 'ADMIN' ? 'admin' : 'projects');
        await loadPortalData(u);
      })
      .catch(() => setStoredToken(null))
      .finally(() => setAuthChecked(true));
  }, [loadPortalData]);

  // Register service worker & maintain real-time WebSocket connection across entire app
  useEffect(() => {
    if (!user) {
      setWsConnected(false);
      return;
    }
    registerPushWorker();
    const token = getStoredToken();
    if (!token) return;

    let cancelled = false;
    let reconnectTimer: number | undefined;
    let pingTimer: number | undefined;

    const connectWs = () => {
      if (cancelled) return;
      const ws = new WebSocket(getWebSocketUrl({ token }));
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setWsConnected(true);
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'PING' }));
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'NOTIFICATION' && msg.notification) {
            const notif = msg.notification as AppNotification;
            setNotifications((prev) => [notif, ...prev.filter((x) => x.id !== notif.id)].slice(0, 30));
            setUnreadCount((c) => c + 1);
            setSyncVersion((v) => v + 1);
            notify(`${notif.title}`);
            showWebPushNotification(notif.title, notif.message, `pg-${notif.id}`);
            loadPortalData(user).catch(() => {});
          } else if (msg.type === 'DATA_SYNC') {
            setSyncVersion((v) => v + 1);
            loadPortalData(user).catch(() => {});
          }
        } catch {
          // Ignore malformed keepalive frames
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (pingTimer) window.clearInterval(pingTimer);
        if (!cancelled) {
          reconnectTimer = window.setTimeout(connectWs, 2000);
        }
      };
    };

    connectWs();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadPortalData(user).catch(() => {});
      }
    };
    window.addEventListener('focus', onVisibility);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pingTimer) window.clearInterval(pingTimer);
      window.removeEventListener('focus', onVisibility);
      document.removeEventListener('visibilitychange', onVisibility);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [user, loadPortalData, notify]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const res = await api.login(username, password);
      setStoredToken(res.token);
      setUser(res.user);
      setTab(rechargeKey ? 'projects' : res.user.role === 'ADMIN' ? 'admin' : 'projects');
      await loadPortalData(res.user);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const res = await api.signup(signupForm);
      setStoredToken(res.token);
      setUser(res.user);
      setTab('projects');
      await loadPortalData(res.user);
      notify(`Welcome ${res.user.fullName}! Create your first licensed project below.`);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    wsRef.current?.close();
    wsRef.current = null;
    setWsConnected(false);
    setStoredToken(null);
    setUser(null);
    setProjects([]);
    setPlans([]);
    setCoupons([]);
    setClients([]);
    setModifications([]);
    setDetailsProjectId(null);
    setNotifications([]);
    setUnreadCount(0);
    setShowNotifDrawer(false);
    setAdminOverview(null);
  }

  async function handleEnablePush() {
    const res = await requestWebPushPermission();
    setPushPerm(res);
    if (res === 'granted') {
      await showWebPushNotification(
        'PlotGuard Web Push Enabled',
        'You will now receive live browser alerts for payments, projects, and leads.',
        'pg-enabled'
      );
      notify('Desktop Web Push notifications enabled!');
    } else if (res === 'denied') {
      notify('Browser blocked notifications — enable Notifications in site settings.');
    }
  }

  function openSitePreview(key: string) {
    window.location.hash = `#/site/${key}`;
    setSiteKey(key);
    setDetailsProjectId(null);
  }

  function closeSitePreview() {
    window.location.hash = '';
    setSiteKey(null);
    if (user) loadPortalData(user);
  }

  function openProjectDetails(projectId: number) {
    window.location.hash = `#/project-details/${projectId}`;
    setDetailsProjectId(projectId);
    setSiteKey(null);
  }

  function closeProjectDetails() {
    window.location.hash = '';
    setDetailsProjectId(null);
    if (user) loadPortalData(user);
  }

  if (siteKey) {
    return (
      <DeliveredSitePreview
        licenseKey={siteKey}
        onChangeLicense={openSitePreview}
        onBackToPortal={closeSitePreview}
      />
    );
  }

  if (!authChecked) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-[#F5F6FA]">
        <AmbientBackdrop />
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative z-10 flex flex-col items-center gap-3"
        >
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#5B4DF7] border-t-transparent" />
          <span className="text-xs font-semibold text-slate-500">Loading PlotGuard...</span>
        </motion.div>
      </div>
    );
  }

  if (user && detailsProjectId) {
    return (
      <ProjectDetailsPage
        projectId={detailsProjectId}
        user={user}
        syncVersion={syncVersion}
        onBack={closeProjectDetails}
        onPreviewSite={openSitePreview}
        onNotify={notify}
        onRefreshPortal={() => loadPortalData(user)}
      />
    );
  }

  if (!user) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-[#F5F6FA] p-4 sm:p-8">
        <AmbientBackdrop />

        <div className="relative z-10 grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* Left Finnova-style Showcase */}
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, ease: EASE_SMOOTH }}
            className="hidden lg:col-span-7 lg:block space-y-6 pr-4"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#DDDDF7] bg-white px-3.5 py-1.5 text-xs font-bold text-[#5B4DF7] shadow-xs">
              <span className="h-2 w-2 rounded-full bg-[#5B4DF7] animate-ping" />
              Smart PropTech • Razorpay Billing • Meta &amp; OLX Leads
            </div>

            <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-[#14132A]">
              Manage plotting sites,{' '}
              <span className="bg-gradient-to-r from-[#5B4DF7] to-[#8C82FF] bg-clip-text text-transparent">
                automate billing
              </span>{' '}
              &amp; convert real estate leads.
            </h1>

            <p className="max-w-lg text-sm leading-relaxed text-slate-500">
              Your unified client command hub: license-protected plotting projects, Razorpay monthly renewals, daily automated reminders, and instant OLX &amp; Meta lead capture.
            </p>

            {/* Dark Obsidian + Violet Gradient Preview Card */}
            <div className="finnova-dark-shell rounded-[26px] p-5 text-white space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">Live Project &amp; Lead Command</span>
                <span className="rounded-full bg-[#5B4DF7] px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                  200 OK / 402 LOCK
                </span>
              </div>
              <div className="grid grid-cols-12 gap-3 text-xs">
                <div className="col-span-5 space-y-2">
                  <div className="rounded-2xl bg-[#5B4DF7] p-3 font-semibold shadow-md">
                    <div className="flex items-center justify-between">
                      <span>#PRJ-101</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#5B4DF7]">
                        Active
                      </span>
                    </div>
                    <div className="mt-1 text-indigo-100">Sunrise Valley • ₹2,999</div>
                  </div>
                  <div className="rounded-2xl bg-white/5 p-3 text-slate-300">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1"><Lock className="h-3 w-3 text-rose-400" /> #PRJ-102</span>
                      <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] text-rose-300">Expired</span>
                    </div>
                  </div>
                </div>
                <div className="col-span-7 finnova-violet-panel rounded-2xl p-3.5 space-y-2">
                  <div className="font-display text-sm font-bold">OLX + Meta Leads Synced</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="finnova-subglass rounded-xl p-2">
                      <div className="text-[11px] text-indigo-100">Captured</div>
                      <div className="font-bold text-white">Auto CRM</div>
                    </div>
                    <div className="finnova-subglass rounded-xl p-2">
                      <div className="text-[11px] text-indigo-100">Billing</div>
                      <div className="font-bold text-white">Razorpay</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Right White Login Card */}
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, ease: EASE_SMOOTH }}
            className="lg:col-span-5 finnova-card rounded-[28px] p-7 space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B4DF7] to-[#7D72FF] text-white shadow-md shadow-[#5B4DF7]/25">
                  <Layers className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-[#14132A]">PLOTGUARD</h2>
                  <p className="text-xs text-slate-500">Smart PropTech. Better Billing.</p>
                </div>
              </div>

              <div className="flex rounded-full bg-[#F2F3FA] p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setLoginError('');
                  }}
                  className={`rounded-full px-3.5 py-1.5 cursor-pointer transition-all ${
                    authMode === 'login' ? 'bg-[#5B4DF7] text-white shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setLoginError('');
                  }}
                  className={`rounded-full px-3.5 py-1.5 cursor-pointer transition-all ${
                    authMode === 'signup' ? 'bg-[#5B4DF7] text-white shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Create Account
                </button>
              </div>
            </div>

            {authMode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-3.5 text-xs">
                <div>
                  <label className="mb-1.5 block font-semibold text-slate-700">Username</label>
                  <input
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3.5 py-2.5 text-sm text-[#14132A] outline-none transition-all focus:border-[#5B4DF7] focus:bg-white focus:ring-2 focus:ring-[#5B4DF7]/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block font-semibold text-slate-700">Password</label>
                  <input
                    required
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3.5 py-2.5 text-sm text-[#14132A] outline-none transition-all focus:border-[#5B4DF7] focus:bg-white focus:ring-2 focus:ring-[#5B4DF7]/20"
                  />
                </div>

                <AnimatePresence>
                  {loginError && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 font-medium"
                    >
                      {loginError}
                    </motion.div>
                  )}
                </AnimatePresence>

                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.985 }}
                  disabled={loggingIn}
                  type="submit"
                  className="btn-sheen flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#5B4DF7] to-[#6E61FF] py-3 text-sm font-bold text-white shadow-lg shadow-[#5B4DF7]/25 cursor-pointer"
                >
                  {loggingIn ? 'Signing in...' : 'Sign In to Dashboard'}
                  <ArrowRight className="h-4 w-4" />
                </motion.button>
              </form>
            ) : (
              <form onSubmit={handleSignup} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Username *</label>
                    <input
                      required
                      minLength={3}
                      placeholder="e.g. sky_builders"
                      value={signupForm.username}
                      onChange={(e) => setSignupForm({ ...signupForm, username: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A] outline-none focus:border-[#5B4DF7] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Password *</label>
                    <input
                      required
                      minLength={6}
                      type="password"
                      placeholder="Min 6 characters"
                      value={signupForm.password}
                      onChange={(e) => setSignupForm({ ...signupForm, password: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A] outline-none focus:border-[#5B4DF7] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Full Name *</label>
                    <input
                      required
                      placeholder="Your name"
                      value={signupForm.fullName}
                      onChange={(e) => setSignupForm({ ...signupForm, fullName: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A] outline-none focus:border-[#5B4DF7] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      WhatsApp Mobile Number *
                    </label>
                    <input
                      required
                      placeholder="+91 9876543210"
                      value={signupForm.phone}
                      onChange={(e) => setSignupForm({ ...signupForm, phone: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A] outline-none focus:border-[#5B4DF7] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Email *</label>
                    <input
                      required
                      type="email"
                      placeholder="you@company.com"
                      value={signupForm.email}
                      onChange={(e) => setSignupForm({ ...signupForm, email: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A] outline-none focus:border-[#5B4DF7] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Company Name</label>
                    <input
                      placeholder="Optional"
                      value={signupForm.companyName}
                      onChange={(e) => setSignupForm({ ...signupForm, companyName: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A] outline-none focus:border-[#5B4DF7] focus:bg-white"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  Your WhatsApp number receives instant plan expiry warnings &amp; license recharge links.
                </p>

                <AnimatePresence>
                  {loginError && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 font-medium"
                    >
                      {loginError}
                    </motion.div>
                  )}
                </AnimatePresence>

                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.985 }}
                  disabled={loggingIn}
                  type="submit"
                  className="btn-sheen flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#5B4DF7] to-[#6E61FF] py-3 text-sm font-bold text-white shadow-lg shadow-[#5B4DF7]/25 cursor-pointer"
                >
                  {loggingIn ? 'Creating Account...' : 'Create Builder Account & Enter'}
                  <ArrowRight className="h-4 w-4" />
                </motion.button>
              </form>
            )}

            <div className="rounded-2xl border border-[#E8EAF6] bg-[#F8F8FE] p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-[#14132A]">
                <Sparkles className="h-3.5 w-3.5 text-[#5B4DF7]" /> One-Click Demo Accounts
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUsername('sunrise_builder');
                    setPassword('Builder@123');
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-[#5B4DF7] cursor-pointer"
                >
                  <div className="font-bold text-[#5B4DF7]">Builder Client</div>
                  <div className="font-mono text-[11px] text-slate-500">sunrise_builder</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUsername('manager');
                    setPassword('Manager@123');
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-[#14132A] cursor-pointer"
                >
                  <div className="font-bold text-[#14132A]">Manager Admin</div>
                  <div className="font-mono text-[11px] text-slate-500">manager</div>
                </button>
              </div>
              <button
                type="button"
                onClick={() => openSitePreview('PRJ-GREEN-102')}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white py-2 font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Preview Expired Plotting Site Lock Screen
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: Tab; label: string; icon: typeof Building2; adminOnly?: boolean }> = [
    { id: 'projects', label: 'Projects & Billing', icon: Building2 },
    { id: 'ads', label: 'Meta Ads & Leads', icon: Megaphone },
    { id: 'admin', label: 'Manager Admin', icon: UserCog, adminOnly: true },
  ];

  return (
    <div className="relative min-h-screen bg-[#F5F6FA] text-[#14132A]">
      <AmbientBackdrop />

      {/* FINNOVA Top Header Bar */}
      <header className="sticky top-0 z-30 border-b border-[#EAECF4] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          {/* Left Logo */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#5B4DF7] to-[#7F75FF] text-white shadow-sm shadow-[#5B4DF7]/25">
              <Layers className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="font-display text-sm font-bold tracking-tight text-[#14132A]">PLOTGUARD</div>
              <div className="text-[11px] text-slate-400">Smart PropTech. Better Billing.</div>
            </div>
          </div>

          {/* Center Dark Pill Switcher */}
          <div className="flex items-center gap-1 rounded-full bg-[#14132A] p-1.5 shadow-lg shadow-[#14132A]/15 text-xs">
            {navItems
              .filter((item) => !item.adminOnly || user.role === 'ADMIN')
              .map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setTab(item.id);
                      loadPortalData(user).catch(() => {});
                    }}
                    className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-semibold transition-colors cursor-pointer ${
                      active ? 'text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="activeFinnovaNav"
                        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[#5B4DF7] shadow-md shadow-[#5B4DF7]/40"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
          </div>

          {/* Right Utility Circular Actions + User */}
          <div className="flex items-center gap-2 text-xs">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => openSitePreview(projects[0]?.licenseKey || 'PRJ-SUNRISE-101')}
              title="Open Site Preview"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 font-semibold text-slate-700 hover:border-[#5B4DF7] hover:text-[#5B4DF7] cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Site
            </motion.button>
            <div className="hidden sm:flex items-center gap-2 rounded-full border border-slate-200 bg-white pl-2 pr-3 py-1">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EEF0FF] font-bold text-[#5B4DF7]">
                {user.fullName.charAt(0).toUpperCase()}
              </div>
              <div className="leading-tight">
                <div className="font-semibold text-[#14132A]">{user.fullName.split(' ')[0]}</div>
                <div className="text-[10px] text-slate-400">{user.role}</div>
              </div>
            </div>
            <div className="hidden md:flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold">
              <span
                className={`h-2 w-2 rounded-full ${
                  wsConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span className="text-slate-600">{wsConnected ? 'Live WS' : 'Reconnecting'}</span>
            </div>

            <div className="relative">
              <button
                onClick={() => setShowNotifDrawer(!showNotifDrawer)}
                title="Live Notifications & Web Push"
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:border-[#5B4DF7] cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {showNotifDrawer && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    className="fixed right-4 top-16 z-50 w-80 sm:w-96 rounded-[24px] border border-[#EBEDF5] bg-white p-4 shadow-2xl space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <div>
                        <div className="font-display text-sm font-bold text-[#14132A]">
                          Live Notifications ({unreadCount} unread)
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Instant WebSocket + Web Push stream
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.markAllNotificationsRead().catch(() => {});
                          setUnreadCount(0);
                          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                        }}
                        className="font-semibold text-[#5B4DF7] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-[#DDDDF7] bg-[#F8F8FE] px-3 py-2">
                      <span className="font-semibold text-slate-700">
                        Desktop Web Push:{' '}
                        <strong className={pushPerm === 'granted' ? 'text-emerald-600' : 'text-amber-600'}>
                          {pushPerm === 'granted' ? 'Active' : pushPerm === 'denied' ? 'Blocked' : 'Off'}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={handleEnablePush}
                        className="rounded-full bg-[#5B4DF7] px-3 py-1 font-bold text-white cursor-pointer"
                      >
                        {pushPerm === 'granted' ? 'Test Push' : 'Enable Push'}
                      </button>
                    </div>

                    <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                      {notifications.length === 0 ? (
                        <div className="py-6 text-center text-slate-400">
                          No live alerts yet. Payments, created projects &amp; leads appear here instantly!
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            onClick={async () => {
                              if (!n.read) {
                                await api.markNotificationRead(n.id).catch(() => {});
                                setUnreadCount((c) => Math.max(0, c - 1));
                                setNotifications((prev) =>
                                  prev.map((x) => (x.id === n.id ? { ...x, read: true } : x))
                                );
                              }
                              if (
                                n.projectId &&
                                (n.eventType === 'PROJECT_MODIFICATION_REQUESTED' ||
                                  n.eventType === 'PROJECT_MODIFICATION_UPDATED')
                              ) {
                                setShowNotifDrawer(false);
                                openProjectDetails(n.projectId);
                              }
                            }}
                            className={`rounded-xl border p-2.5 cursor-pointer transition-colors ${
                              n.read
                                ? 'border-slate-100 bg-[#F8F9FD] text-slate-600'
                                : 'border-[#DDDDF7] bg-[#EEF0FF]/70 text-[#14132A]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold">{n.title}</span>
                              {!n.read && <span className="h-2 w-2 rounded-full bg-[#5B4DF7] shrink-0" />}
                            </div>
                            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{n.message}</p>
                            <div className="mt-1 text-[10px] text-slate-400">
                              {new Date(n.createdAt).toLocaleString()}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleLogout}
              title="Log out"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 hover:border-rose-300 hover:text-rose-600 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </motion.button>
          </div>
        </div>
      </header>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full border border-[#5B4DF7]/30 bg-[#14132A] px-4 py-2.5 text-xs font-semibold text-white shadow-xl"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      <main className="relative z-10 mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: EASE_SMOOTH }}
          >
            {tab === 'projects' && (
              <ProjectsTab
                user={user}
                projects={projects}
                plans={plans}
                payments={payments}
                initialLicenseKey={rechargeKey}
                onRefresh={() => loadPortalData(user)}
                onPreviewSite={openSitePreview}
                onOpenProjectDetails={openProjectDetails}
                onNotify={notify}
              />
            )}
            {tab === 'ads' && (
              <AdsLeadsTab
                projects={projects}
                campaigns={campaigns}
                leads={leads}
                onRefresh={() => loadPortalData(user)}
                onNotify={notify}
              />
            )}
            {tab === 'admin' && user.role === 'ADMIN' && (
              <AdminTab
                overview={adminOverview}
                clients={clients}
                projects={projects}
                payments={payments}
                leads={leads}
                campaigns={campaigns}
                reminders={reminders}
                coupons={coupons}
                modifications={modifications}
                onRefresh={() => loadPortalData(user)}
                onPreviewSite={openSitePreview}
                onOpenProjectDetails={openProjectDetails}
                onNotify={notify}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
