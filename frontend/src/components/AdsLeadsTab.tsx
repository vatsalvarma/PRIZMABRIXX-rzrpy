import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Filter,
  Link2,
  Megaphone,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import type { AdCampaign, Lead, LeadStatus, Project } from '../types';
import { api } from '../api';
import { AnimatedCounter, EASE_SMOOTH, MiniDotSparkline, MiniGradientBars } from './MotionPrimitives';

interface AdsLeadsTabProps {
  projects: Project[];
  campaigns: AdCampaign[];
  leads: Lead[];
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}

const AD_PLATFORMS = [
  'OLX India',
  'Meta (FB/Insta)',
  '99acres',
  'MagicBricks',
  'Housing.com',
  'Google Ads',
];

export function AdsLeadsTab({
  projects,
  campaigns,
  leads,
  onRefresh,
  onNotify,
}: AdsLeadsTabProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<number>(projects[0]?.id || 0);
  const [platform, setPlatform] = useState(AD_PLATFORMS[0]);
  const [campaignName, setCampaignName] = useState('');
  const [savingCampaign, setSavingCampaign] = useState(false);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [generatedCampaign, setGeneratedCampaign] = useState<AdCampaign | null>(null);

  const [statusTab, setStatusTab] = useState<'ALL' | 'NEW' | 'SITE_VISIT' | 'CONVERTED'>('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<number | null>(leads[0]?.id ?? null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredLeads = useMemo(() => {
    return leads.filter((l) => {
      if (statusTab !== 'ALL' && l.status !== statusTab) return false;
      if (sourceFilter !== 'ALL' && l.source !== sourceFilter) return false;
      if (searchText.trim()) {
        const q = searchText.toLowerCase();
        return (
          l.buyerName.toLowerCase().includes(q) ||
          l.buyerPhone.includes(q) ||
          l.projectName.toLowerCase().includes(q) ||
          (l.plotInterest || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [leads, statusTab, sourceFilter, searchText]);

  const selectedLead =
    filteredLeads.find((l) => l.id === selectedLeadId) || filteredLeads[0] || leads[0] || null;

  const uniqueSources = useMemo(
    () => ['ALL', ...Array.from(new Set(leads.map((l) => l.source)))],
    [leads]
  );

  const newCount = leads.filter((l) => l.status === 'NEW').length;
  const visitCount = leads.filter((l) => l.status === 'SITE_VISIT').length;
  const convertedCount = leads.filter((l) => l.status === 'CONVERTED').length;

  const channelBars = useMemo(() => {
    const counts: Record<string, number> = {};
    leads.forEach((l) => {
      const k = l.source.split('_')[0].slice(0, 5);
      counts[k] = (counts[k] || 0) + 1;
    });
    const entries = Object.entries(counts);
    if (entries.length === 0) {
      return [
        { label: 'OLX', pct: 55 },
        { label: 'META', pct: 80 },
        { label: '99AC', pct: 45 },
      ];
    }
    const max = Math.max(...entries.map(([, v]) => v), 1);
    return entries.slice(0, 5).map(([label, v]) => ({
      label,
      pct: Math.round((v / max) * 100),
    }));
  }, [leads]);

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    const targetProjectId = selectedProjectId || projects[0]?.id;
    if (!targetProjectId || !campaignName.trim()) return;
    setSavingCampaign(true);
    try {
      const created = await api.createCampaign({
        projectId: targetProjectId,
        platform,
        campaignName: campaignName.trim(),
      });
      setCampaignName('');
      setGeneratedCampaign(created);
      onNotify('Tracked ad link generated for ' + platform);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create ad link');
    } finally {
      setSavingCampaign(false);
    }
  }

  async function handleStatusChange(leadId: number, status: LeadStatus) {
    try {
      await api.updateLeadStatus(leadId, status);
      onNotify(`Lead moved to ${status.replace('_', ' ')}`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update lead');
    }
  }

  function handleCopy(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    onNotify('Copied to clipboard');
    setTimeout(() => setCopiedId(null), 1500);
  }

  function handleExportCsv() {
    const header = ['ID', 'Project', 'Buyer Name', 'Phone', 'Email', 'Source', 'Campaign', 'Plot', 'Status', 'Date'];
    const rows = filteredLeads.map((l) => [
      l.id,
      l.projectName,
      l.buyerName,
      l.buyerPhone,
      l.buyerEmail || '',
      l.source,
      l.utmCampaign || '',
      l.plotInterest || '',
      l.status,
      l.createdAt,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plotguard-leads.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Page Title Row (Finnova Style) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowLinkModal(true)}
            title="New tracked ad link"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:border-[#5B4DF7] hover:text-[#5B4DF7] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#14132A]">
              Meta Ads &amp; Leads
            </h1>
            <p className="text-xs text-slate-500">
              Generate OLX, Meta &amp; 99acres ad links and convert captured real-estate leads in one place.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              onRefresh();
              onNotify('Leads synced from server');
            }}
            title="Refresh leads now"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:border-[#5B4DF7] hover:text-[#5B4DF7] cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            onClick={handleExportCsv}
            title="Export leads CSV"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:border-[#5B4DF7] cursor-pointer"
          >
            <Download className="h-4 w-4" />
          </button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => setShowLinkModal(true)}
            className="btn-sheen inline-flex items-center gap-2 rounded-full bg-[#5B4DF7] px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-[#5B4DF7]/25 hover:bg-[#4E40EB] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Create an ad link
          </motion.button>
        </div>
      </div>

      {/* 4-Card Bento KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Total Leads */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE_SMOOTH }}
          className="finnova-card flex flex-col justify-between rounded-[24px] p-5"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Total Captured Leads</div>
              <div className="mt-1 font-display text-2xl font-bold text-[#14132A]">
                <AnimatedCounter value={leads.length} />
              </div>
              <div className="mt-1 text-[11px] font-semibold text-emerald-600">
                {newCount} fresh inquiry awaiting call
              </div>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-indigo-200 bg-indigo-50 text-[#5B4DF7]">
              <Users className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#F5F6FA] px-3 py-2.5 text-xs">
            <span className="font-medium text-slate-600">Duplicate phone filter</span>
            <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-emerald-600 shadow-2xs">
              Active
            </span>
          </div>
        </motion.div>

        {/* Card 2: Leads by Channel Gradient Bars */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05, ease: EASE_SMOOTH }}
          className="finnova-card flex flex-col justify-between rounded-[24px] p-5"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Active Ad Campaigns</div>
              <div className="mt-1 font-display text-2xl font-bold text-[#14132A]">
                <AnimatedCounter value={campaigns.length} />
              </div>
              <div className="mt-1 text-[11px] font-semibold text-[#5B4DF7]">
                OLX • Meta • 99acres
              </div>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-indigo-200 bg-indigo-50 text-[#5B4DF7]">
              <Megaphone className="h-3.5 w-3.5" />
            </div>
          </div>
          <MiniGradientBars values={channelBars} />
        </motion.div>

        {/* Card 3: Site Visits & Pipeline Sparkline */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.1, ease: EASE_SMOOTH }}
          className="finnova-card flex flex-col justify-between rounded-[24px] p-5"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Site Visits &amp; Converted</div>
              <div className="mt-1 font-display text-2xl font-bold text-[#14132A]">
                {visitCount + convertedCount}{' '}
                <span className="text-sm font-semibold text-slate-500">qualified</span>
              </div>
              <div className="mt-1 text-[11px] font-semibold text-emerald-600">
                {convertedCount} plot booking(s)
              </div>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600">
              <TrendingUp className="h-3.5 w-3.5" />
            </div>
          </div>
          <MiniDotSparkline points={[2, 5, 4, 7, 6, Math.max(8, leads.length + 3)]} />
        </motion.div>

        {/* Card 4: Quick Ad Channel Switcher (3-Card Strip + Dark Button) */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.15, ease: EASE_SMOOTH }}
          className="finnova-card flex flex-col justify-between rounded-[24px] p-5"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Quick Ad Link Builder</div>
              <div className="mt-1 font-display text-lg font-bold text-[#14132A]">
                {platform}
              </div>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-indigo-200 bg-indigo-50 text-[#5B4DF7]">
              <Link2 className="h-3.5 w-3.5" />
            </div>
          </div>

          <div className="mt-3 flex items-end gap-1.5">
            {(['OLX India', 'Meta (FB/Insta)', '99acres'] as const).map((plat) => {
              const active = platform === plat;
              const shortLabel = plat.startsWith('Meta') ? 'Meta' : plat.split(' ')[0];
              return (
                <button
                  key={plat}
                  onClick={() => setPlatform(plat)}
                  className={`flex-1 rounded-xl p-2 text-left text-[10px] font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-br from-[#5B4DF7] to-[#7D72FF] text-white shadow-md shadow-[#5B4DF7]/25'
                      : 'border border-slate-200 bg-[#F8F9FD] text-slate-600 hover:border-[#5B4DF7]/50'
                  }`}
                >
                  <div>UTM</div>
                  <div className="mt-1">{shortLabel}</div>
                </button>
              );
            })}
            <button
              onClick={() => setShowLinkModal(true)}
              className="rounded-full bg-[#14132A] px-3 py-2 text-[11px] font-bold text-white hover:bg-[#232145] cursor-pointer shrink-0"
            >
              Link
            </button>
          </div>
        </motion.div>
      </div>

      {/* Filter Strip Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
            <Filter className="h-3.5 w-3.5" /> Active filters
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#14132A] text-[10px] font-bold text-white">
              {(sourceFilter !== 'ALL' ? 1 : 0) + (statusTab !== 'ALL' ? 1 : 0)}
            </span>
          </span>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700 outline-none"
          >
            {uniqueSources.map((src) => (
              <option key={src} value={src}>
                Source: {src}
              </option>
            ))}
          </select>
        </div>

        <div className="relative text-xs">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            placeholder="Search buyer, phone, plot..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="rounded-full border border-slate-200 bg-white pl-8 pr-4 py-2 text-slate-800 outline-none focus:border-[#5B4DF7]"
          />
        </div>
      </div>

      {/* SIGNATURE FINNOVA DARK BOTTOM LEADS MASTER-DETAIL PANEL */}
      <div className="finnova-dark-shell relative rounded-[28px] p-4 sm:p-6 text-white">
        {/* Notched White Top-Center Pill Tabs */}
        <div className="mx-auto mb-5 flex w-fit flex-wrap items-center gap-1 rounded-full bg-white p-1.5 shadow-lg text-xs">
          {(
            [
              ['ALL', 'All Leads', leads.length],
              ['NEW', 'New', newCount],
              ['SITE_VISIT', 'Site Visit', visitCount],
              ['CONVERTED', 'Converted', convertedCount],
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
                    layoutId="leadsNotchTab"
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

        {/* Split Lead List (Left) + Gradient Violet Lead Detail Card (Right) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
          {/* Left Lead List */}
          <div className="lg:col-span-5 space-y-2.5">
            <div className="flex items-center justify-between px-1 text-xs text-slate-400">
              <span className="font-semibold text-white">Captured Leads</span>
              <span>{filteredLeads.length} showing</span>
            </div>

            <div className="dark-slim-scroll space-y-2 max-h-[360px] overflow-y-auto pr-1.5">
              {filteredLeads.map((lead) => {
                const isSelected = selectedLead?.id === lead.id;
                return (
                  <motion.button
                    key={lead.id}
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => setSelectedLeadId(lead.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl p-3 text-left text-xs transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#5B4DF7] text-white shadow-lg shadow-[#5B4DF7]/35'
                        : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.11]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold ${
                          isSelected ? 'bg-white text-[#5B4DF7]' : 'bg-white/10 text-indigo-200'
                        }`}
                      >
                        {lead.buyerName.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-bold">{lead.buyerName}</div>
                        <div className={`truncate font-mono text-[11px] ${isSelected ? 'text-indigo-100' : 'text-slate-400'}`}>
                          {lead.buyerPhone} • {lead.projectName.split(' ')[0]}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          isSelected
                            ? 'bg-white text-[#5B4DF7]'
                            : 'bg-white/10 text-indigo-200'
                        }`}
                      >
                        {lead.status.replace('_', ' ')}
                      </span>
                      <span className="font-semibold text-[11px]">
                        {lead.plotInterest || 'Plot'}
                      </span>
                    </div>
                  </motion.button>
                );
              })}

              {filteredLeads.length === 0 && (
                <div className="rounded-2xl bg-white/[0.05] p-6 text-center text-xs text-slate-400">
                  No leads matching your current filters.
                </div>
              )}
            </div>
          </div>

          {/* Right Gradient Violet Lead Details Card */}
          <div className="lg:col-span-7">
            {selectedLead ? (
              <AnimatePresence mode="wait">
                <motion.div
                  key={selectedLead.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                  className="finnova-violet-panel flex h-full flex-col justify-between rounded-[24px] p-5 sm:p-6 text-white space-y-5"
                >
                  {/* Header Row */}
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-[11px] text-indigo-100">Lead details</div>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className="font-display text-xl font-bold">#LD-{selectedLead.id}</span>
                        <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
                          {selectedLead.status.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-indigo-100">Project</div>
                      <div className="mt-0.5 font-display text-base font-bold">
                        {selectedLead.projectName}
                      </div>
                      <div className="text-[11px] font-mono text-indigo-100">
                        {selectedLead.licenseKey}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-sm font-bold text-[#5B4DF7]">
                        {selectedLead.buyerName.charAt(0).toUpperCase()}
                      </div>
                      <div className="text-xs">
                        <div className="font-bold">{selectedLead.buyerName}</div>
                        <div className="text-[11px] text-indigo-100">
                          {selectedLead.buyerEmail || 'Buyer Inquiry'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 4 Glassmorphic Mini Cards */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <button
                      onClick={() => handleCopy(selectedLead.buyerPhone, `ph-${selectedLead.id}`)}
                      className="finnova-subglass rounded-2xl p-3.5 text-left space-y-2 hover:bg-white/20 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between text-indigo-100">
                        <span className="text-[11px]">Phone</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </div>
                      <div className="truncate font-mono text-xs font-bold">{selectedLead.buyerPhone}</div>
                    </button>

                    <div className="finnova-subglass rounded-2xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-indigo-100">
                        <span className="text-[11px]">Plot Interest</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </div>
                      <div className="font-display text-base font-bold">
                        {selectedLead.plotInterest || 'General'}
                      </div>
                    </div>

                    <div className="finnova-subglass rounded-2xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-indigo-100">
                        <span className="text-[11px]">Ad Source</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </div>
                      <div className="truncate font-display text-sm font-bold">{selectedLead.source}</div>
                    </div>

                    <div className="flex flex-col justify-between rounded-2xl border border-dashed border-white/40 bg-white/5 p-3">
                      <span className="text-[11px] text-indigo-100">Update Stage</span>
                      <select
                        value={selectedLead.status}
                        onChange={(e) => handleStatusChange(selectedLead.id, e.target.value as LeadStatus)}
                        className="mt-1 w-full rounded-lg bg-white/20 px-2 py-1 text-xs font-bold text-white outline-none"
                      >
                        <option value="NEW" className="text-slate-900">NEW</option>
                        <option value="CONTACTED" className="text-slate-900">CONTACTED</option>
                        <option value="SITE_VISIT" className="text-slate-900">SITE VISIT</option>
                        <option value="CONVERTED" className="text-slate-900">CONVERTED</option>
                      </select>
                    </div>
                  </div>

                  {/* Bottom Summary + CTA */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/20 pt-4">
                    <div className="flex flex-wrap gap-5 text-xs">
                      <div>
                        <div className="text-indigo-100">Campaign</div>
                        <div className="font-semibold">{selectedLead.utmCampaign || 'Direct Visit'}</div>
                      </div>
                      <div>
                        <div className="text-indigo-100">Captured On</div>
                        <div className="font-semibold">{new Date(selectedLead.createdAt).toLocaleDateString()}</div>
                      </div>
                      <div className="max-w-[200px]">
                        <div className="text-indigo-100">Notes</div>
                        <div className="truncate font-semibold">{selectedLead.notes || 'Ready for follow-up'}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleCopy(selectedLead.buyerPhone, `ph2-${selectedLead.id}`)}
                        title="Copy buyer phone"
                        className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
                      >
                        {copiedId === `ph2-${selectedLead.id}` ? <Check className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
                      </button>
                      <button
                        onClick={handleExportCsv}
                        title="Export leads CSV"
                        className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      <motion.button
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() =>
                          handleStatusChange(
                            selectedLead.id,
                            selectedLead.status === 'CONVERTED' ? 'SITE_VISIT' : 'CONVERTED'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#14132A] shadow-lg hover:bg-indigo-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#5B4DF7]" />
                        {selectedLead.status === 'CONVERTED' ? 'Converted ✓' : 'Mark Converted'}
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            ) : (
              <div className="flex h-full items-center justify-center rounded-3xl border border-white/10 p-10 text-xs text-slate-400">
                Select a lead on the left to view full campaign &amp; contact details.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tracked Ad Links Strip */}
      <div className="finnova-card rounded-[24px] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#5B4DF7]" />
            <h3 className="font-display text-sm font-bold text-[#14132A]">
              Your Tracked Ad Links ({campaigns.length})
            </h3>
          </div>
          <span className="rounded-full bg-[#EEF0FF] px-3 py-1 font-mono text-[11px] font-semibold text-[#5B4DF7]">
            Webhook: POST /api/webhooks/leads/olx
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {[...campaigns]
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#F8F9FD] px-3.5 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <div className="font-bold text-[#14132A]">
                  {c.platform} — {c.campaignName}
                </div>
                <div className="truncate font-mono text-[11px] text-[#5B4DF7]">{c.trackedUrl}</div>
              </div>
              <button
                onClick={() => handleCopy(c.trackedUrl, `c-${c.id}`)}
                className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:border-[#5B4DF7] hover:text-[#5B4DF7] cursor-pointer"
              >
                {copiedId === `c-${c.id}` ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                Copy
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Create Ad Link Modal */}
      <AnimatePresence>
        {showLinkModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#14132A]/45 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94 }}
              className="finnova-card w-full max-w-md rounded-[28px] p-6 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-[#14132A]">Create Tracked Ad Link</h3>
                  <p className="text-slate-500">Paste into OLX, Meta, 99acres or Google Ads</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowLinkModal(false);
                    setGeneratedCampaign(null);
                  }}
                  className="text-slate-400 hover:text-[#14132A] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {generatedCampaign ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-800 font-semibold flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    Link ready for {generatedCampaign.platform} ({generatedCampaign.campaignName})!
                  </div>

                  <div className="rounded-2xl border border-[#DDDDF7] bg-[#F8F8FE] p-3.5 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-500">Your Tracked Ad URL</div>
                    <div className="break-all rounded-xl border border-slate-200 bg-white p-2.5 font-mono text-[11px] text-[#5B4DF7]">
                      {generatedCampaign.trackedUrl}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(generatedCampaign.trackedUrl, 'modal-copy')}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#5B4DF7] py-2.5 font-bold text-white shadow-md shadow-[#5B4DF7]/25 cursor-pointer"
                    >
                      {copiedId === 'modal-copy' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedId === 'modal-copy' ? 'Copied!' : 'Copy Link'}
                    </button>
                    <a
                      href={generatedCampaign.trackedUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white py-2.5 font-bold text-[#14132A] hover:border-[#5B4DF7]"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5 text-[#5B4DF7]" />
                      Open &amp; Test
                    </a>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => setGeneratedCampaign(null)}
                      className="font-semibold text-[#5B4DF7] hover:underline cursor-pointer"
                    >
                      + Generate Another Link
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowLinkModal(false);
                        setGeneratedCampaign(null);
                      }}
                      className="rounded-full border border-slate-200 px-4 py-1.5 font-semibold text-slate-600 cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCreateCampaign} className="space-y-4">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Plotting Project</label>
                    <select
                      value={selectedProjectId || projects[0]?.id || ''}
                      onChange={(e) => setSelectedProjectId(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2.5 text-[#14132A]"
                    >
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.projectName} ({p.licenseKey})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Ad Platform</label>
                    <select
                      value={platform}
                      onChange={(e) => setPlatform(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2.5 text-[#14132A]"
                    >
                      {AD_PLATFORMS.map((plat) => (
                        <option key={plat} value={plat}>
                          {plat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Campaign Name</label>
                    <input
                      required
                      placeholder="e.g., Weekend Plot Promo"
                      value={campaignName}
                      onChange={(e) => setCampaignName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2.5 text-[#14132A]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingCampaign || projects.length === 0}
                    className="btn-sheen flex w-full items-center justify-center gap-1.5 rounded-full bg-[#5B4DF7] py-3 font-bold text-white shadow-md shadow-[#5B4DF7]/25 cursor-pointer"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {savingCampaign ? 'Generating...' : 'Generate Tracked Link'}
                  </button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
