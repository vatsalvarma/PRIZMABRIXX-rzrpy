import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Code2,
  Copy,
  Lock,
  MapPin,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api, getPublicBackendUrl } from '../api';
import { getWebSocketUrl } from '../notifications';
import type { SiteDataResponse } from '../types';
import { AmbientBackdrop, EASE_SMOOTH } from './MotionPrimitives';

interface DeliveredSitePreviewProps {
  licenseKey: string;
  onChangeLicense: (key: string) => void;
  onBackToPortal: () => void;
}

export function DeliveredSitePreview({
  licenseKey,
  onChangeLicense,
  onBackToPortal,
}: DeliveredSitePreviewProps) {
  const [site, setSite] = useState<SiteDataResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showSnippet, setShowSnippet] = useState(false);
  const [copied, setCopied] = useState(false);

  const hashQuery = window.location.hash.includes('?') ? window.location.hash.split('?')[1] : '';
  const params = new URLSearchParams(hashQuery || window.location.search);
  const utmSource = params.get('utm_source') || 'DIRECT';
  const utmCampaign = params.get('utm_campaign') || '';

  const [leadForm, setLeadForm] = useState({
    buyerName: '',
    buyerPhone: '',
    buyerEmail: '',
    plotInterest: 'Plot 101',
    notes: '',
  });
  const [leadResult, setLeadResult] = useState('');

  const fetchSite = useCallback(async () => {
    setError('');
    try {
      const res = await api.getSiteProjectData(licenseKey);
      setSite(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach license server');
    } finally {
      setLoading(false);
    }
  }, [licenseKey]);

  useEffect(() => {
    setLoading(true);
    fetchSite();

    let cancelled = false;
    const ws = new WebSocket(getWebSocketUrl({ licenseKey }));
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'LICENSE_CHANGED' && !cancelled) {
          fetchSite();
        }
      } catch {
        // Ignore parse errors
      }
    };
    return () => {
      cancelled = true;
      ws.close();
    };
  }, [licenseKey, fetchSite]);

  async function handleSubmitLead(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.captureSiteLead({
        licenseKey,
        buyerName: leadForm.buyerName,
        buyerPhone: leadForm.buyerPhone,
        buyerEmail: leadForm.buyerEmail,
        source: utmSource.toUpperCase(),
        utmCampaign,
        plotInterest: leadForm.plotInterest,
        notes: leadForm.notes,
      });
      setLeadResult(res.message);
      setLeadForm({ buyerName: '', buyerPhone: '', buyerEmail: '', plotInterest: 'Plot 101', notes: '' });
    } catch (err) {
      setLeadResult(err instanceof Error ? err.message : 'Failed to submit inquiry');
    }
  }

  const headSnippet = `<meta name="plotguard-license" content="${licenseKey}" />\n<script src="${getPublicBackendUrl()}/api/license/guard.js?key=${licenseKey}"></script>`;

  return (
    <div className="relative min-h-screen bg-[#F5F6FA] text-[#14132A]">
      <AmbientBackdrop />

      <div className="sticky top-0 z-30 border-b border-[#EAECF4] bg-white/90 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={onBackToPortal}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 font-semibold text-slate-700 hover:border-[#5B4DF7] hover:text-[#5B4DF7] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Portal
            </motion.button>
            <span className="text-slate-500">
              Delivered Site Preview • Key: <strong className="font-mono text-[#5B4DF7]">{licenseKey}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 rounded-full bg-[#14132A] p-1">
              {['PRJ-SUNRISE-101', 'PRJ-GREEN-102', 'PRJ-ROYAL-103'].map((k) => (
                <button
                  key={k}
                  onClick={() => onChangeLicense(k)}
                  className={`rounded-full px-3 py-1 font-mono font-semibold cursor-pointer transition-all ${
                    licenseKey === k ? 'bg-[#5B4DF7] text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowSnippet(!showSnippet)}
              className="inline-flex items-center gap-1 rounded-full border border-[#DDDDF7] bg-[#EEF0FF] px-3 py-1.5 font-semibold text-[#5B4DF7] cursor-pointer"
            >
              <Code2 className="h-3.5 w-3.5" /> &lt;head&gt; Snippet
            </button>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showSnippet && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="relative z-10 mx-auto max-w-6xl px-4 pt-4 overflow-hidden"
          >
            <div className="finnova-card rounded-[24px] p-4 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#14132A]">Paste inside &lt;head&gt; of any delivered frontend site</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(headSnippet);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[#5B4DF7] cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy Code'}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-[#F8F9FD] p-3 font-mono text-slate-800">{headSnippet}</pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative z-10 mx-auto max-w-6xl p-6">
        {loading && (
          <div className="flex flex-col items-center justify-center py-24 gap-3 text-sm text-slate-500">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#5B4DF7] border-t-transparent" />
            Verifying license with PlotGuard central server...
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
            {error}
          </div>
        )}

        {!loading && site && !site.active && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_SMOOTH }}
            className="finnova-card mx-auto my-12 max-w-lg rounded-[28px] border-rose-200 p-8 text-center shadow-xl space-y-5"
          >
            <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
              <span className="absolute inset-0 rounded-full bg-rose-200/70 animate-ping" />
              <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-600">
                <Lock className="h-8 w-8" />
              </div>
            </div>
            <h1 className="font-display text-2xl font-bold text-[#14132A]">Service Paused — Plan Expired</h1>
            <p className="text-sm leading-relaxed text-slate-600">
              The monthly plotting subscription for <strong>{site.projectName}</strong> (<code className="font-mono font-semibold text-rose-600">{site.licenseKey}</code>) has expired. Plot data is locked by the server until recharged.
            </p>
            <div className="rounded-2xl border border-slate-200 bg-[#F8F9FD] p-4 text-xs text-slate-600">
              Monthly Plan: <strong className="text-[#14132A]">₹{site.monthlyPriceInr}/month</strong> • Instant auto-unlock via Razorpay
            </div>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={onBackToPortal}
              className="btn-sheen w-full rounded-full bg-[#5B4DF7] px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#5B4DF7]/25 cursor-pointer"
            >
              Go to Client Portal &amp; Recharge via Razorpay →
            </motion.button>
          </motion.div>
        )}

        {!loading && site && site.active && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE_SMOOTH }}
            className="space-y-6"
          >
            {site.warningMessage && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-amber-600 animate-pulse" />
                  {site.warningMessage}
                </div>
                <button
                  onClick={onBackToPortal}
                  className="rounded-full bg-amber-500 px-3.5 py-1.5 font-bold text-white cursor-pointer"
                >
                  Recharge Now
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="finnova-card lg:col-span-2 rounded-[28px] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs text-[#5B4DF7] font-bold">
                      <ShieldCheck className="h-4 w-4" /> Licensed Active Project
                    </div>
                    <h1 className="font-display text-2xl font-bold text-[#14132A]">{site.projectName}</h1>
                    <p className="flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5" /> {site.city} • RERA: {site.reraNumber}
                    </p>
                  </div>
                  <div className="rounded-full border border-[#DDDDF7] bg-[#EEF0FF] px-3.5 py-1.5 text-xs font-semibold text-[#5B4DF7]">
                    Ad Source: {utmSource.toUpperCase()}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {(site.plots || []).map((plot, idx) => {
                    const selected = leadForm.plotInterest === plot.plotNo;
                    const color =
                      plot.status === 'AVAILABLE'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : plot.status === 'BOOKED'
                        ? 'border-amber-200 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-slate-100 text-slate-500';
                    return (
                      <motion.button
                        key={plot.plotNo}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: idx * 0.04, ease: EASE_SMOOTH }}
                        whileHover={{ y: -3, scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        type="button"
                        onClick={() => setLeadForm({ ...leadForm, plotInterest: plot.plotNo })}
                        className={`rounded-2xl border p-4 text-left cursor-pointer transition-all ${color} ${
                          selected ? 'ring-2 ring-[#5B4DF7]' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display font-bold">{plot.plotNo}</span>
                          <span className="text-[11px] font-bold">{plot.status}</span>
                        </div>
                        <div className="mt-2 text-xs">{plot.sizeSqFt} sq.ft • {plot.facing}</div>
                        <div className="mt-1 text-xs font-bold">
                          ₹{(plot.priceInr / 100000).toFixed(1)} Lakhs
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <form
                onSubmit={handleSubmitLead}
                className="finnova-dark-shell rounded-[28px] p-6 space-y-3 text-xs text-white"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-300" />
                  <h3 className="font-display text-base font-bold">Book Site Visit / Price</h3>
                </div>
                <p className="text-slate-300">
                  Simulates an ad buyer clicking an OLX/Meta link and submitting their interest directly into your CRM.
                </p>
                <input required placeholder="Your Full Name" value={leadForm.buyerName}
                  onChange={(e) => setLeadForm({ ...leadForm, buyerName: e.target.value })}
                  className="w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-white placeholder:text-slate-400 outline-none focus:border-[#5B4DF7]" />
                <input required placeholder="Phone Number (+91...)" value={leadForm.buyerPhone}
                  onChange={(e) => setLeadForm({ ...leadForm, buyerPhone: e.target.value })}
                  className="w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-white placeholder:text-slate-400 outline-none focus:border-[#5B4DF7]" />
                <input type="email" placeholder="Email (optional)" value={leadForm.buyerEmail}
                  onChange={(e) => setLeadForm({ ...leadForm, buyerEmail: e.target.value })}
                  className="w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-white placeholder:text-slate-400 outline-none focus:border-[#5B4DF7]" />
                <input placeholder="Interested Plot" value={leadForm.plotInterest}
                  onChange={(e) => setLeadForm({ ...leadForm, plotInterest: e.target.value })}
                  className="w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-white placeholder:text-slate-400 outline-none focus:border-[#5B4DF7]" />
                <textarea rows={2} placeholder="Message (e.g., Sunday site visit)" value={leadForm.notes}
                  onChange={(e) => setLeadForm({ ...leadForm, notes: e.target.value })}
                  className="w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-white placeholder:text-slate-400 outline-none focus:border-[#5B4DF7]" />
                <motion.button
                  whileHover={{ scale: 1.015 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  className="btn-sheen flex w-full items-center justify-center gap-1.5 rounded-full bg-[#5B4DF7] px-4 py-3 font-bold text-white shadow-lg shadow-[#5B4DF7]/30 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" /> Submit Inquiry
                </motion.button>
                {leadResult && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl border border-emerald-400/40 bg-emerald-500/20 p-2.5 text-emerald-200 font-semibold"
                  >
                    {leadResult}
                  </motion.div>
                )}
              </form>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
