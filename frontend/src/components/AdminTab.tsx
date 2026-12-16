import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BellRing,
  Building2,
  Check,
  Code2,
  Copy,
  CreditCard,
  Edit3,
  ExternalLink,
  FileEdit,
  IndianRupee,
  Lock,
  Megaphone,
  MessageCircle,
  Play,
  PlusCircle,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AdCampaign,
  AdminOverview,
  Coupon,
  Lead,
  LeadStatus,
  ModificationImage,
  ModificationStatus,
  Payment,
  Project,
  ProjectModification,
  ReminderLog,
  User,
  WhatsappWarningPayload,
} from '../types';
import { api, getPublicBackendUrl } from '../api';
import { AnimatedCounter, EASE_SMOOTH } from './MotionPrimitives';

type AdminSection = 'projects' | 'clients' | 'payments' | 'leads' | 'coupons' | 'reminders' | 'modifications';

interface AdminTabProps {
  overview: AdminOverview | null;
  clients: User[];
  projects: Project[];
  payments: Payment[];
  leads: Lead[];
  campaigns: AdCampaign[];
  reminders: ReminderLog[];
  coupons: Coupon[];
  modifications: ProjectModification[];
  onRefresh: () => void;
  onPreviewSite: (licenseKey: string) => void;
  onOpenProjectDetails: (projectId: number) => void;
  onNotify: (msg: string) => void;
}

export function AdminTab({
  overview,
  clients,
  projects,
  payments,
  leads,
  campaigns,
  reminders,
  coupons,
  modifications,
  onRefresh,
  onPreviewSite,
  onOpenProjectDetails,
  onNotify,
}: AdminTabProps) {
  const [section, setSection] = useState<AdminSection>('projects');
  const [search, setSearch] = useState('');
  const [payFilter, setPayFilter] = useState<'ALL' | 'CAPTURED' | 'CREATED' | 'FAILED'>('ALL');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [showNewClient, setShowNewClient] = useState(false);
  const [clientForm, setClientForm] = useState({
    username: '',
    password: '',
    fullName: '',
    companyName: '',
    email: '',
    phone: '',
  });

  const [showNewProject, setShowNewProject] = useState(false);
  const [assignMode, setAssignMode] = useState<'existing' | 'new'>('existing');
  const [inlineNewClient, setInlineNewClient] = useState({
    username: '',
    password: '',
    fullName: '',
    companyName: '',
    email: '',
    phone: '',
  });
  const [projectForm, setProjectForm] = useState({
    ownerId: clients[0]?.id || 0,
    projectName: '',
    city: '',
    reraNumber: '',
    siteDomain: '',
    monthlyPriceInr: 2999,
    initialValidDays: 30,
  });

  const [handoverModal, setHandoverModal] = useState<{
    project: Project;
    credentials?: { username: string; password: string };
  } | null>(null);

  const [whatsappModal, setWhatsappModal] = useState<{
    projectName: string;
    licenseKey: string;
    warning: WhatsappWarningPayload;
  } | null>(null);
  const [modNotes, setModNotes] = useState<Record<number, string>>({});
  const [lightboxImg, setLightboxImg] = useState<ModificationImage | null>(null);

  const [showNewCoupon, setShowNewCoupon] = useState(false);
  const [couponForm, setCouponForm] = useState({
    code: '',
    discountPercent: 10,
    title: '',
    description: '',
  });

  const [editingClient, setEditingClient] = useState<{
    id: number;
    fullName: string;
    companyName: string;
    email: string;
    phone: string;
    newPassword: string;
  } | null>(null);

  const [editingProject, setEditingProject] = useState<{
    id: number;
    ownerId: number;
    projectName: string;
    city: string;
    reraNumber: string;
    siteDomain: string;
    monthlyPriceInr: number;
    plotsJson: string;
  } | null>(null);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.projectName.toLowerCase().includes(q) ||
        p.licenseKey.toLowerCase().includes(q) ||
        p.ownerName.toLowerCase().includes(q) ||
        (p.city || '').toLowerCase().includes(q)
    );
  }, [projects, search]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.username.toLowerCase().includes(q) ||
        c.fullName.toLowerCase().includes(q) ||
        (c.companyName || '').toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [clients, search]);

  const filteredPayments = useMemo(
    () => payments.filter((p) => (payFilter === 'ALL' ? true : p.status === payFilter)),
    [payments, payFilter]
  );

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter(
      (l) =>
        l.buyerName.toLowerCase().includes(q) ||
        l.buyerPhone.includes(q) ||
        l.projectName.toLowerCase().includes(q) ||
        l.source.toLowerCase().includes(q)
    );
  }, [leads, search]);

  function copyText(val: string) {
    navigator.clipboard.writeText(val);
    setCopiedKey(val);
    setTimeout(() => setCopiedKey(null), 1500);
  }

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.createClient(clientForm);
      setClientForm({ username: '', password: '', fullName: '', companyName: '', email: '', phone: '' });
      setShowNewClient(false);
      onNotify('New builder client created!');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create client');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEditClient(e: React.FormEvent) {
    e.preventDefault();
    if (!editingClient) return;
    setBusy(true);
    try {
      await api.updateClient(editingClient.id, {
        fullName: editingClient.fullName,
        companyName: editingClient.companyName,
        email: editingClient.email,
        phone: editingClient.phone,
        newPassword: editingClient.newPassword || undefined,
      });
      setEditingClient(null);
      onNotify('Client account updated!');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update client');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteClient(c: User) {
    if (!window.confirm(`Delete client "${c.fullName}" and ALL their projects/leads?`)) return;
    try {
      await api.deleteClient(c.id);
      onNotify(`Deleted client ${c.username}`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete client');
    }
  }

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      let created: Project;
      let creds: { username: string; password: string } | undefined;
      if (assignMode === 'new') {
        created = await api.createProject({
          newClient: inlineNewClient,
          projectName: projectForm.projectName,
          city: projectForm.city,
          reraNumber: projectForm.reraNumber,
          siteDomain: projectForm.siteDomain,
          monthlyPriceInr: projectForm.monthlyPriceInr,
          initialValidDays: projectForm.initialValidDays,
        });
        creds = { username: inlineNewClient.username, password: inlineNewClient.password };
        setInlineNewClient({ username: '', password: '', fullName: '', companyName: '', email: '', phone: '' });
      } else {
        const ownerId = projectForm.ownerId || clients[0]?.id;
        if (!ownerId) {
          onNotify('Please select an existing client or switch to New Client');
          setBusy(false);
          return;
        }
        created = await api.createProject({ ...projectForm, ownerId });
      }
      setProjectForm({ ...projectForm, projectName: '', city: '', reraNumber: '', siteDomain: '' });
      setShowNewProject(false);
      setHandoverModal({ project: created, credentials: creds });
      onNotify(`Project created with License Key: ${created.licenseKey}`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create project');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEditProject(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProject) return;
    setBusy(true);
    try {
      await api.updateProject(editingProject.id, {
        ownerId: editingProject.ownerId,
        projectName: editingProject.projectName,
        city: editingProject.city,
        reraNumber: editingProject.reraNumber,
        siteDomain: editingProject.siteDomain,
        monthlyPriceInr: editingProject.monthlyPriceInr,
        plotsJson: editingProject.plotsJson,
      });
      setEditingProject(null);
      onNotify('Project details & plot inventory updated!');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update project');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteProject(p: Project) {
    if (!window.confirm(`Delete project "${p.projectName}" (${p.licenseKey})?`)) return;
    try {
      await api.deleteProject(p.id);
      onNotify(`Deleted project ${p.projectName}`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete project');
    }
  }

  async function handleSubAction(projectId: number, action: 'EXTEND' | 'WARN_SOON' | 'EXPIRE') {
    try {
      const proj = projects.find((x) => x.id === projectId);
      const res = await api.updateProjectSubscription(projectId, {
        action,
        days: action === 'EXTEND' ? 30 : undefined,
      });
      if (action === 'WARN_SOON' && res.whatsappWarning) {
        setWhatsappModal({
          projectName: proj?.projectName || res.projectName,
          licenseKey: proj?.licenseKey || res.licenseKey,
          warning: res.whatsappWarning,
        });
      }
      onNotify(
        action === 'EXTEND'
          ? 'Unlocked & extended +30 days!'
          : action === 'WARN_SOON'
          ? 'WhatsApp warning logged & ready to send!'
          : 'Project blocked (402 Lock Screen active)!'
      );
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed');
    }
  }

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await api.createAdminCoupon(couponForm);
      setCouponForm({ code: '', discountPercent: 10, title: '', description: '' });
      setShowNewCoupon(false);
      onNotify(`Created coupon ${created.code} (${created.discountPercent}% OFF)`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create coupon');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleCoupon(c: Coupon) {
    try {
      await api.toggleAdminCoupon(c.id);
      onNotify(`Coupon ${c.code} ${c.active ? 'paused' : 'activated'}`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update coupon');
    }
  }

  async function handleDeleteCoupon(c: Coupon) {
    if (!window.confirm(`Delete coupon "${c.code}"?`)) return;
    try {
      await api.deleteAdminCoupon(c.id);
      onNotify(`Deleted coupon ${c.code}`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete coupon');
    }
  }

  async function handleRunReminders() {
    try {
      const res = await api.runRemindersNow();
      onNotify(`Checked ${res.checkedSubscriptions} plans • Dispatched ${res.remindersDispatched} reminders!`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to run reminders');
    }
  }

  async function handleLeadStatus(leadId: number, status: LeadStatus) {
    try {
      await api.updateLeadStatus(leadId, status);
      onNotify('Lead status updated');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update lead');
    }
  }

  async function handleModStatus(id: number, status: ModificationStatus) {
    try {
      await api.updateModificationStatus(id, { status, adminNote: modNotes[id] });
      onNotify(`Modification request #${id} marked ${status.replace('_', ' ')}`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update modification status');
    }
  }

  const subTabs = [
    ['projects', `Projects & Licenses (${projects.length})`, Building2],
    ['modifications', `Change Requests (${modifications.length})`, FileEdit],
    ['clients', `Builder Clients (${clients.length})`, Users],
    ['payments', `Payments (${payments.length})`, CreditCard],
    ['leads', `All Leads & Ads (${leads.length})`, Megaphone],
    ['coupons', `Coupons (${coupons.length})`, Tag],
    ['reminders', `Reminder Logs (${reminders.length})`, BellRing],
  ] as const;

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      {overview && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {[
            {
              label: 'Total Revenue',
              value: <AnimatedCounter value={overview.totalRevenueInr} prefix="₹" />,
              sub: `Razorpay: ${overview.razorpayLiveConfigured ? 'Keys Active' : 'Demo Mode'}`,
              accent: 'text-[#14132A]',
              icon: <IndianRupee className="h-4 w-4 text-[#5B4DF7]" />,
            },
            {
              label: 'Builder Clients',
              value: <AnimatedCounter value={overview.totalClients} />,
              sub: `${overview.totalProjects} total projects`,
              accent: 'text-[#14132A]',
            },
            {
              label: 'Active / Expiring',
              value: (
                <>
                  <AnimatedCounter value={overview.activeProjects} />{' '}
                  <span className="text-sm text-amber-600">/ {overview.expiringSoonProjects} warn</span>
                </>
              ),
              sub: 'Live plotting sites',
              accent: 'text-[#5B4DF7]',
            },
            {
              label: 'Blocked (Unpaid)',
              value: <AnimatedCounter value={overview.blockedProjects} />,
              sub: 'Showing 402 Lock Screen',
              accent: 'text-rose-600',
            },
          ].map((kpi, idx) => (
            <motion.div
              key={kpi.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: idx * 0.05, ease: EASE_SMOOTH }}
              whileHover={{ y: -2 }}
              className="finnova-card rounded-[24px] p-4"
            >
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>{kpi.label}</span>
                {kpi.icon}
              </div>
              <div className={`mt-1 font-display text-2xl font-bold ${kpi.accent}`}>{kpi.value}</div>
              <div className="mt-0.5 text-xs text-slate-400">{kpi.sub}</div>
            </motion.div>
          ))}

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.2, ease: EASE_SMOOTH }}
            className="finnova-card rounded-[24px] p-4 flex flex-col justify-between"
          >
            <div>
              <div className="text-xs font-medium text-slate-500">Leads &amp; Cron</div>
              <div className="mt-1 font-display text-2xl font-bold text-[#14132A]">
                <AnimatedCounter value={overview.totalLeads} /> leads
              </div>
            </div>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleRunReminders}
              className="btn-sheen mt-2 inline-flex items-center justify-center gap-1 rounded-full bg-[#14132A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#24224a] cursor-pointer"
            >
              <Play className="h-3 w-3" /> Run 9 AM Cron
            </motion.button>
          </motion.div>
        </div>
      )}

      {/* Dark Pill Sub-Navigation + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-full bg-[#14132A] p-1.5 text-xs shadow-md">
          {subTabs.map(([id, label, Icon]) => {
            const active = section === id;
            return (
              <button
                key={id}
                onClick={() => setSection(id)}
                className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="adminSubTabPill"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#5B4DF7]"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>

        {(section === 'projects' || section === 'clients' || section === 'leads') && (
          <div className="relative text-xs">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-full border border-slate-200 bg-white pl-8 pr-4 py-2 text-[#14132A] outline-none focus:border-[#5B4DF7]"
            />
          </div>
        )}
      </div>

      {/* SECTION CONTENT */}
      <AnimatePresence mode="wait">
        <motion.div
          key={section}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: EASE_SMOOTH }}
        >
          {section === 'projects' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#14132A]">
                  All Delivered Projects &amp; License Control
                </h3>
                <button
                  onClick={() => setShowNewProject(!showNewProject)}
                  className="btn-sheen inline-flex items-center gap-1.5 rounded-full bg-[#5B4DF7] px-4 py-2 text-xs font-bold text-white shadow-md shadow-[#5B4DF7]/25 cursor-pointer"
                >
                  <PlusCircle className="h-3.5 w-3.5" /> {showNewProject ? 'Close Form' : 'New Project + Key'}
                </button>
              </div>

              <AnimatePresence>
                {showNewProject && (
                  <motion.form
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    onSubmit={handleCreateProject}
                    className="finnova-card rounded-[24px] p-5 space-y-4 text-xs overflow-hidden"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <span className="font-display text-sm font-bold text-[#14132A]">
                        Assign Project &amp; Generate License Key
                      </span>
                      <div className="flex rounded-full bg-[#F5F6FA] p-1">
                        <button
                          type="button"
                          onClick={() => setAssignMode('existing')}
                          className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                            assignMode === 'existing' ? 'bg-[#5B4DF7] text-white' : 'text-slate-600'
                          }`}
                        >
                          Existing Client
                        </button>
                        <button
                          type="button"
                          onClick={() => setAssignMode('new')}
                          className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                            assignMode === 'new' ? 'bg-[#5B4DF7] text-white' : 'text-slate-600'
                          }`}
                        >
                          + New Client Credentials
                        </button>
                      </div>
                    </div>

                    {assignMode === 'existing' ? (
                      <div>
                        <label className="mb-1 block font-semibold text-slate-600">Select Builder Client *</label>
                        <select
                          value={projectForm.ownerId || clients[0]?.id || ''}
                          onChange={(e) => setProjectForm({ ...projectForm, ownerId: Number(e.target.value) })}
                          className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]"
                        >
                          {clients.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.fullName} ({c.companyName || c.username})
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-2xl border border-[#DDDDF7] bg-[#F8F8FE] p-3">
                        <input required placeholder="Client Username *" value={inlineNewClient.username}
                          onChange={(e) => setInlineNewClient({ ...inlineNewClient, username: e.target.value })}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[#14132A]" />
                        <input required type="password" placeholder="Client Password *" value={inlineNewClient.password}
                          onChange={(e) => setInlineNewClient({ ...inlineNewClient, password: e.target.value })}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[#14132A]" />
                        <input required placeholder="Client Full Name *" value={inlineNewClient.fullName}
                          onChange={(e) => setInlineNewClient({ ...inlineNewClient, fullName: e.target.value })}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[#14132A]" />
                        <input placeholder="Company Name" value={inlineNewClient.companyName}
                          onChange={(e) => setInlineNewClient({ ...inlineNewClient, companyName: e.target.value })}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[#14132A]" />
                        <input required type="email" placeholder="Client Email *" value={inlineNewClient.email}
                          onChange={(e) => setInlineNewClient({ ...inlineNewClient, email: e.target.value })}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[#14132A]" />
                        <input placeholder="WhatsApp Phone (+91...)" value={inlineNewClient.phone}
                          onChange={(e) => setInlineNewClient({ ...inlineNewClient, phone: e.target.value })}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[#14132A]" />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input required placeholder="Project Name *" value={projectForm.projectName}
                        onChange={(e) => setProjectForm({ ...projectForm, projectName: e.target.value })}
                        className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                      <input placeholder="City" value={projectForm.city}
                        onChange={(e) => setProjectForm({ ...projectForm, city: e.target.value })}
                        className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                      <input placeholder="RERA Number" value={projectForm.reraNumber}
                        onChange={(e) => setProjectForm({ ...projectForm, reraNumber: e.target.value })}
                        className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                      <input placeholder="Delivered Site URL (optional)" value={projectForm.siteDomain}
                        onChange={(e) => setProjectForm({ ...projectForm, siteDomain: e.target.value })}
                        className="sm:col-span-2 rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                      <div className="flex gap-2">
                        <input type="number" placeholder="INR/mo" value={projectForm.monthlyPriceInr}
                          onChange={(e) => setProjectForm({ ...projectForm, monthlyPriceInr: Number(e.target.value) })}
                          className="w-1/2 rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                        <input type="number" placeholder="Valid days" value={projectForm.initialValidDays}
                          onChange={(e) => setProjectForm({ ...projectForm, initialValidDays: Number(e.target.value) })}
                          className="w-1/2 rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button disabled={busy} className="rounded-full bg-[#5B4DF7] px-5 py-2.5 font-bold text-white shadow-md shadow-[#5B4DF7]/25 cursor-pointer">
                        {assignMode === 'new'
                          ? 'Create Client + Project + License Key'
                          : 'Create Project & Generate License Key'}
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>

              <div className="finnova-card overflow-x-auto rounded-[24px] p-5">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-400">
                      <th className="py-2 pr-3">Project &amp; Owner</th>
                      <th className="py-2 pr-3">License Key</th>
                      <th className="py-2 pr-3">Price</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Subscription Controls</th>
                      <th className="py-2">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProjects.map((p) => (
                      <tr key={p.id} className="transition-colors hover:bg-[#F8F9FD] text-slate-700">
                        <td className="py-3 pr-3">
                          <div className="font-bold text-[#14132A]">{p.projectName}</div>
                          <div className="text-slate-400">
                            {p.ownerName} {p.ownerPhone ? `• ${p.ownerPhone}` : ''} • {p.city || 'India'} • {p.leadCount} leads
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <button
                            onClick={() => copyText(p.licenseKey)}
                            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-[#F8F9FD] px-2.5 py-1 font-mono font-semibold text-[#5B4DF7] hover:border-[#5B4DF7] cursor-pointer"
                          >
                            {p.licenseKey}
                            {copiedKey === p.licenseKey ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                          </button>
                        </td>
                        <td className="py-3 pr-3 font-bold text-[#14132A]">₹{p.monthlyPriceInr}/mo</td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                              p.status === 'EXPIRED'
                                ? 'bg-rose-50 text-rose-700'
                                : p.status === 'EXPIRING_SOON'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {p.status === 'EXPIRED' ? <Lock className="h-3 w-3" /> : p.status === 'EXPIRING_SOON' ? <AlertTriangle className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
                            {p.status.replace('_', ' ')} ({p.daysRemaining}d)
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              onClick={() => handleSubAction(p.id, 'EXTEND')}
                              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              <Unlock className="h-3 w-3" /> +30d
                            </button>
                            <button
                              onClick={() => handleSubAction(p.id, 'WARN_SOON')}
                              title="Set warning status & send WhatsApp alert"
                              className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 font-semibold text-amber-700 hover:bg-amber-100 cursor-pointer"
                            >
                              <MessageCircle className="h-3 w-3" /> Warn
                            </button>
                            <button
                              onClick={() => handleSubAction(p.id, 'EXPIRE')}
                              className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              <Lock className="h-3 w-3" /> Block
                            </button>
                          </div>
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => setHandoverModal({ project: p })}
                              title="Get <head> License Script"
                              className="rounded-full border border-[#DDDDF7] bg-[#EEF0FF] p-1.5 text-[#5B4DF7] hover:bg-[#5B4DF7] hover:text-white cursor-pointer"
                            >
                              <Code2 className="h-3.5 w-3.5" />
                            </button>
                            <button onClick={() => onPreviewSite(p.licenseKey)} title="Preview site"
                              className="rounded-full border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-[#5B4DF7] hover:text-[#5B4DF7] cursor-pointer">
                              <ExternalLink className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => onOpenProjectDetails(p.id)}
                              title="View project details & modification requests"
                              className="rounded-full border border-[#DDDDF7] bg-[#F8F8FE] p-1.5 text-[#5B4DF7] hover:bg-[#5B4DF7] hover:text-white cursor-pointer"
                            >
                              <FileEdit className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() =>
                                setEditingProject({
                                  id: p.id,
                                  ownerId: p.ownerId,
                                  projectName: p.projectName,
                                  city: p.city || '',
                                  reraNumber: p.reraNumber || '',
                                  siteDomain: p.siteDomain || '',
                                  monthlyPriceInr: p.monthlyPriceInr,
                                  plotsJson: p.plotsJson || '[]',
                                })
                              }
                              title="Edit project"
                              className="rounded-full border border-slate-200 bg-white p-1.5 text-[#5B4DF7] hover:border-[#5B4DF7] cursor-pointer">
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button onClick={() => handleDeleteProject(p)} title="Delete project"
                              className="rounded-full border border-slate-200 bg-white p-1.5 text-rose-600 hover:border-rose-400 cursor-pointer">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'clients' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#14132A]">Manage Builder Client Accounts</h3>
                <button
                  onClick={() => setShowNewClient(!showNewClient)}
                  className="btn-sheen inline-flex items-center gap-1.5 rounded-full bg-[#5B4DF7] px-4 py-2 text-xs font-bold text-white shadow-md shadow-[#5B4DF7]/25 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" /> {showNewClient ? 'Close Form' : 'New Builder Login'}
                </button>
              </div>

              <AnimatePresence>
                {showNewClient && (
                  <motion.form
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    onSubmit={handleCreateClient}
                    className="finnova-card rounded-[24px] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs overflow-hidden"
                  >
                    <input required placeholder="Username *" value={clientForm.username}
                      onChange={(e) => setClientForm({ ...clientForm, username: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                    <input required type="password" placeholder="Password *" value={clientForm.password}
                      onChange={(e) => setClientForm({ ...clientForm, password: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                    <input required placeholder="Full Name *" value={clientForm.fullName}
                      onChange={(e) => setClientForm({ ...clientForm, fullName: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                    <input placeholder="Company Name" value={clientForm.companyName}
                      onChange={(e) => setClientForm({ ...clientForm, companyName: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                    <input required type="email" placeholder="Email *" value={clientForm.email}
                      onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                    <input placeholder="WhatsApp Phone (+91...)" value={clientForm.phone}
                      onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                    <div className="sm:col-span-3 flex justify-end">
                      <button disabled={busy} className="rounded-full bg-[#5B4DF7] px-5 py-2 font-bold text-white cursor-pointer">
                        Create Builder Account
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>

              <div className="finnova-card overflow-x-auto rounded-[24px] p-5">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-400">
                      <th className="py-2 pr-3">Builder &amp; Company</th>
                      <th className="py-2 pr-3">Login Username</th>
                      <th className="py-2 pr-3">Email &amp; WhatsApp</th>
                      <th className="py-2 pr-3">Projects</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredClients.map((c) => (
                      <tr key={c.id} className="transition-colors hover:bg-[#F8F9FD] text-slate-700">
                        <td className="py-3 pr-3">
                          <div className="font-bold text-[#14132A]">{c.fullName}</div>
                          <div className="text-slate-400">{c.companyName || '—'}</div>
                        </td>
                        <td className="py-3 pr-3 font-mono font-semibold text-[#5B4DF7]">{c.username}</td>
                        <td className="py-3 pr-3">
                          <div>{c.email}</div>
                          <div className="text-slate-400">{c.phone || '—'}</div>
                        </td>
                        <td className="py-3 pr-3 font-bold text-[#14132A]">{c.projectCount ?? 0}</td>
                        <td className="py-3">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() =>
                                setEditingClient({
                                  id: c.id,
                                  fullName: c.fullName,
                                  companyName: c.companyName || '',
                                  email: c.email,
                                  phone: c.phone || '',
                                  newPassword: '',
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-[#5B4DF7] hover:border-[#5B4DF7] cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" /> Edit / Reset Pass
                            </button>
                            <button onClick={() => handleDeleteClient(c)}
                              className="rounded-full border border-slate-200 bg-white p-1.5 text-rose-600 hover:border-rose-400 cursor-pointer">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'payments' && (
            <div className="finnova-card rounded-[24px] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#14132A]">All Razorpay Transactions</h3>
                <div className="flex gap-1.5 text-xs">
                  {(['ALL', 'CAPTURED', 'CREATED', 'FAILED'] as const).map((st) => (
                    <button
                      key={st}
                      onClick={() => setPayFilter(st)}
                      className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                        payFilter === st ? 'bg-[#5B4DF7] text-white' : 'bg-[#F8F9FD] text-slate-600 border border-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              {filteredPayments.length === 0 ? (
                <p className="text-xs text-slate-500">No payments matching filter.</p>
              ) : (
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
                      {filteredPayments.map((pay) => (
                        <tr key={pay.id} className="hover:bg-[#F8F9FD] text-slate-700">
                          <td className="py-2.5 pr-3 font-bold text-[#14132A]">{pay.projectName}</td>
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
                          <td className="py-2.5 text-slate-500">{new Date(pay.paidAt || pay.createdAt).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {section === 'leads' && (
            <div className="space-y-4">
              <div className="finnova-card overflow-x-auto rounded-[24px] p-5 space-y-2">
                <h3 className="font-display text-sm font-bold text-[#14132A]">
                  Master Leads Across All Clients ({filteredLeads.length})
                </h3>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-400">
                      <th className="py-2 pr-3">Buyer</th>
                      <th className="py-2 pr-3">Project</th>
                      <th className="py-2 pr-3">Source</th>
                      <th className="py-2 pr-3">Plot</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLeads.map((l) => (
                      <tr key={l.id} className="hover:bg-[#F8F9FD] text-slate-700">
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-[#14132A]">{l.buyerName}</div>
                          <div className="font-mono text-slate-500">{l.buyerPhone}</div>
                        </td>
                        <td className="py-2.5 pr-3">{l.projectName}</td>
                        <td className="py-2.5 pr-3">
                          <span className="rounded-full bg-[#EEF0FF] px-2.5 py-0.5 font-semibold text-[#5B4DF7]">
                            {l.source}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">{l.plotInterest || '—'}</td>
                        <td className="py-2.5 pr-3">
                          <select
                            value={l.status}
                            onChange={(e) => handleLeadStatus(l.id, e.target.value as LeadStatus)}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-[#14132A]"
                          >
                            <option value="NEW">NEW</option>
                            <option value="CONTACTED">CONTACTED</option>
                            <option value="SITE_VISIT">SITE VISIT</option>
                            <option value="CONVERTED">CONVERTED</option>
                          </select>
                        </td>
                        <td className="py-2.5 text-slate-500 max-w-xs truncate">{l.notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="finnova-card rounded-[24px] p-5 space-y-2">
                <h3 className="font-display text-sm font-bold text-[#14132A]">
                  Active Ad Campaigns ({campaigns.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  {campaigns.map((c) => (
                    <div key={c.id} className="rounded-2xl border border-slate-200 bg-[#F8F9FD] p-3 space-y-1">
                      <div className="flex justify-between font-bold text-[#14132A]">
                        <span>{c.platform} — {c.campaignName}</span>
                        <span className="text-slate-400 font-normal">{c.projectName}</span>
                      </div>
                      <div className="truncate font-mono text-[#5B4DF7]">{c.trackedUrl}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === 'coupons' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#14132A]">
                    Discount Coupons (Copy-Paste Format for Clients)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Share any active coupon code below with clients — they can paste it under "Use Coupon" during Razorpay checkout.
                  </p>
                </div>
                <button
                  onClick={() => setShowNewCoupon(!showNewCoupon)}
                  className="btn-sheen inline-flex items-center gap-1.5 rounded-full bg-[#5B4DF7] px-4 py-2 text-xs font-bold text-white shadow-md shadow-[#5B4DF7]/25 cursor-pointer"
                >
                  <PlusCircle className="h-3.5 w-3.5" /> {showNewCoupon ? 'Close Form' : 'New Coupon'}
                </button>
              </div>

              <AnimatePresence>
                {showNewCoupon && (
                  <motion.form
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    onSubmit={handleCreateCoupon}
                    className="finnova-card rounded-[24px] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs overflow-hidden"
                  >
                    <input
                      required
                      placeholder="Code (e.g. PLOT25) *"
                      value={couponForm.code}
                      onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
                      className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 font-mono uppercase text-[#14132A]"
                    />
                    <input
                      required
                      type="number"
                      min={1}
                      max={90}
                      placeholder="Discount % *"
                      value={couponForm.discountPercent}
                      onChange={(e) => setCouponForm({ ...couponForm, discountPercent: Number(e.target.value) })}
                      className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]"
                    />
                    <input
                      placeholder="Title (e.g. Festive Offer)"
                      value={couponForm.title}
                      onChange={(e) => setCouponForm({ ...couponForm, title: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]"
                    />
                    <input
                      placeholder="Description"
                      value={couponForm.description}
                      onChange={(e) => setCouponForm({ ...couponForm, description: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]"
                    />
                    <div className="sm:col-span-4 flex justify-end">
                      <button disabled={busy} className="rounded-full bg-[#5B4DF7] px-5 py-2 font-bold text-white cursor-pointer">
                        Create Coupon
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {coupons.map((c) => {
                  const promoText = `Use PlotGuard coupon code ${c.code} for ${c.discountPercent}% OFF your project plan or Razorpay renewal!`;
                  return (
                    <div
                      key={c.id}
                      className="finnova-card rounded-[24px] p-5 flex flex-col justify-between gap-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded-full bg-[#5B4DF7] px-3 py-1 font-display text-sm font-bold text-white">
                              {c.discountPercent}% OFF
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 font-semibold ${
                                c.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {c.active ? 'ACTIVE' : 'PAUSED'}
                            </span>
                            <span className="text-slate-400">Used {c.usageCount}x</span>
                          </div>
                          <h4 className="mt-2 font-display text-base font-bold text-[#14132A]">
                            {c.title || `${c.discountPercent}% Off Coupon`}
                          </h4>
                          <p className="text-slate-500">{c.description || 'Apply during Razorpay checkout.'}</p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleToggleCoupon(c)}
                            className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-700 hover:border-[#5B4DF7] cursor-pointer"
                          >
                            {c.active ? 'Pause' : 'Enable'}
                          </button>
                          <button
                            onClick={() => handleDeleteCoupon(c)}
                            title="Delete coupon"
                            className="rounded-full border border-slate-200 bg-white p-1.5 text-rose-600 hover:border-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Copy-paste format bar */}
                      <div className="rounded-2xl border border-[#DDDDF7] bg-[#F8F8FE] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-base font-bold tracking-wider text-[#5B4DF7]">
                            {c.code}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                copyText(c.code);
                                onNotify(`Copied code ${c.code}!`);
                              }}
                              className="inline-flex items-center gap-1 rounded-full bg-[#5B4DF7] px-3 py-1 font-bold text-white cursor-pointer"
                            >
                              {copiedKey === c.code ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                              Copy Code
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                copyText(promoText);
                                onNotify(`Copied share message for ${c.code}!`);
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-[#14132A] hover:border-[#5B4DF7] cursor-pointer"
                            >
                              {copiedKey === promoText ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                              Copy Share Text
                            </button>
                          </div>
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 truncate">{promoText}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {section === 'reminders' && (
            <div className="finnova-card rounded-[24px] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#14132A]">
                  Automated Email / WhatsApp Reminder Dispatch Logs
                </h3>
                <button
                  onClick={handleRunReminders}
                  className="btn-sheen inline-flex items-center gap-1 rounded-full bg-[#5B4DF7] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  <Play className="h-3 w-3" /> Run Reminder Sweep Now
                </button>
              </div>
              <div className="space-y-2 text-xs">
                {reminders.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-slate-200 bg-[#F8F9FD] p-3 space-y-1">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-bold text-[#5B4DF7]">
                        {r.channel} • {r.reminderType} ({r.projectName})
                      </span>
                      <span className="text-slate-400">
                        To: {r.recipient} • {new Date(r.sentAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-slate-700">{r.messagePreview}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'modifications' && (
            <div className="finnova-card rounded-[24px] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#14132A]">
                    Client Project Modification Requests
                  </h3>
                  <p className="text-xs text-slate-500">
                    Review client modification instructions, attached reference images, and links submitted from Project Details.
                  </p>
                </div>
              </div>
              {modifications.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F8F9FD] p-8 text-center text-xs text-slate-500">
                  No project modification requests submitted yet.
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  {modifications.map((mod) => (
                    <div key={mod.id} className="rounded-2xl border border-slate-200 bg-[#F8F9FD] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#14132A]">{mod.projectName}</span>
                          <span className="rounded-full bg-[#EEF0FF] px-2.5 py-0.5 font-mono font-semibold text-[#5B4DF7]">
                            {mod.licenseKey}
                          </span>
                          <span className="text-slate-500">
                            by <strong>{mod.submittedByName}</strong> • {new Date(mod.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              mod.status === 'COMPLETED'
                                ? 'bg-emerald-50 text-emerald-700'
                                : mod.status === 'IN_PROGRESS'
                                ? 'bg-indigo-50 text-[#5B4DF7]'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {mod.status.replace('_', ' ')}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenProjectDetails(mod.projectId)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#DDDDF7] bg-white px-3 py-1 font-bold text-[#5B4DF7] hover:bg-[#EEF0FF] cursor-pointer"
                          >
                            <ExternalLink className="h-3 w-3" /> Open Details Page
                          </button>
                        </div>
                      </div>

                      <p className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-3 text-slate-700">
                        {mod.instructions}
                      </p>

                      {mod.images && mod.images.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {mod.images.map((img, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setLightboxImg(img)}
                              className="overflow-hidden rounded-xl border border-slate-200 bg-white hover:border-[#5B4DF7] cursor-pointer"
                            >
                              <img src={img.dataUrl} alt={img.name} className="h-16 w-24 object-cover" />
                            </button>
                          ))}
                        </div>
                      )}

                      {mod.referenceLinks && mod.referenceLinks.length > 0 && (
                        <div className="flex flex-wrap gap-3">
                          {mod.referenceLinks.map((url, i) => (
                            <a
                              key={i}
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-[#5B4DF7] hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" /> {url}
                            </a>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          placeholder="Optional note to builder..."
                          value={modNotes[mod.id] ?? mod.adminNote ?? ''}
                          onChange={(e) => setModNotes((prev) => ({ ...prev, [mod.id]: e.target.value }))}
                          className="flex-1 min-w-[200px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[#14132A] outline-none focus:border-[#5B4DF7]"
                        />
                        <button
                          type="button"
                          onClick={() => handleModStatus(mod.id, 'IN_PROGRESS')}
                          className="rounded-full border border-[#DDDDF7] bg-[#EEF0FF] px-3 py-1.5 font-bold text-[#5B4DF7] hover:bg-[#5B4DF7] hover:text-white cursor-pointer"
                        >
                          In Progress
                        </button>
                        <button
                          type="button"
                          onClick={() => handleModStatus(mod.id, 'COMPLETED')}
                          className="rounded-full bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          Mark Completed
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* EDIT CLIENT MODAL */}
      <AnimatePresence>
        {editingClient && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#14132A]/45 p-4 backdrop-blur-sm"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94 }}
              onSubmit={handleSaveEditClient}
              className="finnova-card w-full max-w-md rounded-[28px] p-5 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#14132A]">
                  Edit Builder Client &amp; Reset Password
                </h3>
                <button type="button" onClick={() => setEditingClient(null)} className="text-slate-400 hover:text-[#14132A] cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input required placeholder="Full Name" value={editingClient.fullName}
                onChange={(e) => setEditingClient({ ...editingClient, fullName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
              <input placeholder="Company Name" value={editingClient.companyName}
                onChange={(e) => setEditingClient({ ...editingClient, companyName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
              <input required type="email" placeholder="Email" value={editingClient.email}
                onChange={(e) => setEditingClient({ ...editingClient, email: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
              <input placeholder="WhatsApp Phone" value={editingClient.phone}
                onChange={(e) => setEditingClient({ ...editingClient, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
              <input type="password" placeholder="New Password (leave blank to keep)" value={editingClient.newPassword}
                onChange={(e) => setEditingClient({ ...editingClient, newPassword: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingClient(null)} className="rounded-full border border-slate-200 px-4 py-2 text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button disabled={busy} className="rounded-full bg-[#5B4DF7] px-5 py-2 font-bold text-white cursor-pointer">
                  Save Changes
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* EDIT PROJECT MODAL */}
      <AnimatePresence>
        {editingProject && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#14132A]/45 p-4 backdrop-blur-sm"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94 }}
              onSubmit={handleSaveEditProject}
              className="finnova-card w-full max-w-lg rounded-[28px] p-5 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#14132A]">Edit Project &amp; Plot Inventory</h3>
                <button type="button" onClick={() => setEditingProject(null)} className="text-slate-400 hover:text-[#14132A] cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <select value={editingProject.ownerId}
                  onChange={(e) => setEditingProject({ ...editingProject, ownerId: Number(e.target.value) })}
                  className="col-span-2 rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]">
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.companyName || c.username})
                    </option>
                  ))}
                </select>
                <input required placeholder="Project Name" value={editingProject.projectName}
                  onChange={(e) => setEditingProject({ ...editingProject, projectName: e.target.value })}
                  className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                <input placeholder="City" value={editingProject.city}
                  onChange={(e) => setEditingProject({ ...editingProject, city: e.target.value })}
                  className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                <input placeholder="RERA ID" value={editingProject.reraNumber}
                  onChange={(e) => setEditingProject({ ...editingProject, reraNumber: e.target.value })}
                  className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                <input type="number" required placeholder="Price INR/mo" value={editingProject.monthlyPriceInr}
                  onChange={(e) => setEditingProject({ ...editingProject, monthlyPriceInr: Number(e.target.value) })}
                  className="rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                <input placeholder="Site Domain / URL" value={editingProject.siteDomain}
                  onChange={(e) => setEditingProject({ ...editingProject, siteDomain: e.target.value })}
                  className="col-span-2 rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 text-[#14132A]" />
                <textarea rows={5} placeholder="Plots JSON" value={editingProject.plotsJson}
                  onChange={(e) => setEditingProject({ ...editingProject, plotsJson: e.target.value })}
                  className="col-span-2 rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2 font-mono text-slate-800" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingProject(null)} className="rounded-full border border-slate-200 px-4 py-2 text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button disabled={busy} className="rounded-full bg-[#5B4DF7] px-5 py-2 font-bold text-white cursor-pointer">
                  Save Project
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
      {/* HEAD SNIPPET & HANDOVER MODAL */}
      <AnimatePresence>
        {handoverModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#14132A]/45 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94 }}
              className="finnova-card w-full max-w-lg rounded-[28px] p-6 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-[#14132A]">
                    &lt;head&gt; License Code &amp; Client Handover
                  </h3>
                  <p className="text-slate-500">
                    {handoverModal.project.projectName} • Assigned to {handoverModal.project.ownerName}
                  </p>
                </div>
                <button type="button" onClick={() => setHandoverModal(null)} className="text-slate-400 hover:text-[#14132A] cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-2xl border border-[#DDDDF7] bg-[#F8F8FE] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">1. Paste this inside &lt;head&gt; of the delivered project&apos;s index.html</span>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        `<meta name="plotguard-license" content="${handoverModal.project.licenseKey}" />\n<script src="${getPublicBackendUrl()}/api/license/guard.js?key=${handoverModal.project.licenseKey}"></script>`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-[#5B4DF7] px-3 py-1 font-bold text-white cursor-pointer"
                  >
                    <Copy className="h-3 w-3" /> Copy &lt;head&gt; Code
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-3 font-mono text-[11px] text-[#5B4DF7]">
{`<meta name="plotguard-license" content="${handoverModal.project.licenseKey}" />
<script src="${getPublicBackendUrl()}/api/license/guard.js?key=${handoverModal.project.licenseKey}"></script>`}
                </pre>
              </div>

              {handoverModal.credentials && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-1.5">
                  <div className="font-bold text-emerald-900">2. New Client Portal Login Credentials</div>
                  <div className="font-mono text-emerald-800">
                    Portal URL: {typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'} | Username: <strong>{handoverModal.credentials.username}</strong> | Password: <strong>{handoverModal.credentials.password}</strong>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const key = handoverModal.project.licenseKey;
                    setHandoverModal(null);
                    onPreviewSite(key);
                  }}
                  className="rounded-full border border-slate-200 px-4 py-2 font-semibold text-[#14132A] hover:border-[#5B4DF7] cursor-pointer"
                >
                  Test Site Preview
                </button>
                <button
                  type="button"
                  onClick={() => setHandoverModal(null)}
                  className="rounded-full bg-[#14132A] px-5 py-2 font-bold text-white cursor-pointer"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* WHATSAPP WARNING MODAL */}
      <AnimatePresence>
        {whatsappModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#14132A]/45 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94 }}
              className="finnova-card w-full max-w-lg rounded-[28px] p-6 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200">
                    <MessageCircle className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-[#14132A]">
                      WhatsApp Warning Dispatched
                    </h3>
                    <p className="text-slate-500">
                      {whatsappModal.projectName} ({whatsappModal.licenseKey})
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setWhatsappModal(null)}
                  className="text-slate-400 hover:text-[#14132A] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-1">
                <div className="flex items-center justify-between font-bold text-emerald-900">
                  <span>Recipient: {whatsappModal.warning.recipientName}</span>
                  <span className="font-mono">
                    {whatsappModal.warning.phone || 'No mobile number saved'}
                  </span>
                </div>
                <div className="text-[11px] text-emerald-700">
                  Subscription marked EXPIRING_SOON and WhatsApp warning saved to Reminder Logs.
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-[#F8F9FD] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">WhatsApp Warning Message</span>
                  <button
                    type="button"
                    onClick={() => {
                      copyText(whatsappModal.warning.message);
                      onNotify('Warning message copied!');
                    }}
                    className="inline-flex items-center gap-1 font-bold text-[#5B4DF7] cursor-pointer"
                  >
                    <Copy className="h-3 w-3" /> Copy Message
                  </button>
                </div>
                <p className="rounded-xl border border-slate-200 bg-white p-3 text-slate-800 leading-relaxed">
                  {whatsappModal.warning.message}
                </p>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWhatsappModal(null)}
                  className="rounded-full border border-slate-200 px-4 py-2 font-semibold text-slate-600 cursor-pointer"
                >
                  Close
                </button>
                {whatsappModal.warning.waMeUrl ? (
                  <a
                    href={whatsappModal.warning.waMeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2 font-bold text-white shadow-md hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" /> Open WhatsApp &amp; Send Now →
                  </a>
                ) : (
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-4 py-2 font-semibold text-amber-700">
                    Client has no phone number — add phone in Builder Clients tab
                  </span>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {lightboxImg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxImg(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#14132A]/75 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl rounded-3xl bg-white p-3 shadow-2xl space-y-2"
            >
              <div className="flex items-center justify-between px-2 text-xs">
                <span className="font-bold text-[#14132A]">{lightboxImg.name}</span>
                <button
                  onClick={() => setLightboxImg(null)}
                  className="rounded-full bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <img
                src={lightboxImg.dataUrl}
                alt={lightboxImg.name}
                className="max-h-[75vh] w-auto rounded-2xl object-contain"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
