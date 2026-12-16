import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileEdit,
  Globe,
  ImagePlus,
  Link2,
  MapPin,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api';
import type {
  ModificationImage,
  ModificationStatus,
  Project,
  ProjectModification,
  User,
} from '../types';
import { AmbientBackdrop, EASE_SMOOTH } from './MotionPrimitives';

interface ProjectDetailsPageProps {
  projectId: number;
  user: User;
  syncVersion: number;
  onBack: () => void;
  onPreviewSite: (licenseKey: string) => void;
  onNotify: (msg: string) => void;
  onRefreshPortal: () => void;
}

const QUICK_PROMPTS = [
  'Change hero banner heading and photos',
  'Update plot prices and availability table',
  'Update RERA number, office address & WhatsApp contact',
  'Match reference website color theme and layout style',
];

function compressImageToDataUrl(file: File): Promise<ModificationImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src.startsWith('data:image/')) {
        reject(new Error(`${file.name} is not a valid image file`));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error(`Could not decode ${file.name}`));
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ name: file.name, dataUrl: src });
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        resolve({
          name: file.name,
          dataUrl: compressed.length < src.length || src.length > 400_000 ? compressed : src,
        });
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

function statusBadgeStyle(status: ModificationStatus): string {
  if (status === 'COMPLETED') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (status === 'IN_PROGRESS') return 'bg-indigo-50 text-[#5B4DF7] border-[#DDDDF7]';
  return 'bg-amber-50 text-amber-700 border-amber-200';
}

export function ProjectDetailsPage({
  projectId,
  user,
  syncVersion,
  onBack,
  onPreviewSite,
  onNotify,
  onRefreshPortal,
}: ProjectDetailsPageProps) {
  const [project, setProject] = useState<Project | null>(null);
  const [modifications, setModifications] = useState<ProjectModification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [instructions, setInstructions] = useState('');
  const [images, setImages] = useState<ModificationImage[]>([]);
  const [links, setLinks] = useState<string[]>(['']);
  const [processingImages, setProcessingImages] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState('');
  const [formError, setFormError] = useState('');
  const [lightboxImg, setLightboxImg] = useState<ModificationImage | null>(null);
  const [adminNotes, setAdminNotes] = useState<Record<number, string>>({});
  const [updatingModId, setUpdatingModId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [proj, mods] = await Promise.all([
        api.getProjectById(projectId),
        api.getProjectModifications(projectId),
      ]);
      setProject(proj);
      setModifications(mods);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load project details');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    setLoading(true);
    loadData();
  }, [loadData, syncVersion]);

  async function handleImagePick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setFormError('');
    if (images.length + files.length > 6) {
      setFormError('You can attach up to 6 reference images per update request.');
      return;
    }
    setProcessingImages(true);
    try {
      const processed = await Promise.all(files.map(compressImageToDataUrl));
      setImages((prev) => [...prev, ...processed].slice(0, 6));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to process selected image(s)');
    } finally {
      setProcessingImages(false);
    }
  }

  function updateLinkAt(idx: number, val: string) {
    setLinks((prev) => prev.map((item, i) => (i === idx ? val : item)));
  }

  function addLinkField() {
    if (links.length >= 10) return;
    setLinks((prev) => [...prev, '']);
  }

  function removeLinkAt(idx: number) {
    setLinks((prev) => (prev.length <= 1 ? [''] : prev.filter((_, i) => i !== idx)));
  }

  async function handleSubmitModification(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSubmitBanner('');
    if (!instructions.trim()) {
      setFormError('Please enter text describing how you want to modify this project.');
      return;
    }

    const cleanLinks = links.map((l) => l.trim()).filter(Boolean);
    setSubmitting(true);
    try {
      const created = await api.submitProjectModification(projectId, {
        instructions: instructions.trim(),
        referenceLinks: cleanLinks,
        images,
      });
      setModifications((prev) => [created, ...prev]);
      setInstructions('');
      setImages([]);
      setLinks(['']);
      setSubmitBanner('Update sent! Admin has been notified live about your modification request.');
      onNotify(`Modification update sent for ${project?.projectName || 'project'} — Admin notified!`);
      onRefreshPortal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to submit modification request');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAdminStatusUpdate(modId: number, status: ModificationStatus) {
    setUpdatingModId(modId);
    try {
      const updated = await api.updateModificationStatus(modId, {
        status,
        adminNote: adminNotes[modId],
      });
      setModifications((prev) => prev.map((m) => (m.id === modId ? updated : m)));
      onNotify(`Updated request #${modId} to ${status.replace('_', ' ')}`);
      onRefreshPortal();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setUpdatingModId(null);
    }
  }

  return (
    <div className="relative min-h-screen bg-[#F5F6FA] text-[#14132A]">
      <AmbientBackdrop />

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#EAECF4] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
          <div className="flex items-center gap-3">
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 font-bold text-[#14132A] hover:border-[#5B4DF7] hover:text-[#5B4DF7] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Projects
            </motion.button>
            <div>
              <div className="font-display text-sm font-bold text-[#14132A]">
                {project ? project.projectName : 'Project Details & Modifications'}
              </div>
              <div className="text-[11px] text-slate-400">
                Tell our team what to modify using text, images, and optional reference links
              </div>
            </div>
          </div>

          {project && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[#DDDDF7] bg-[#EEF0FF] px-3 py-1 font-mono font-bold text-[#5B4DF7]">
                {project.licenseKey}
              </span>
              <span
                className={`rounded-full px-3 py-1 font-bold ${
                  project.status === 'EXPIRED'
                    ? 'bg-rose-50 text-rose-700'
                    : project.status === 'EXPIRING_SOON'
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {project.status.replace('_', ' ')}
              </span>
              <button
                onClick={() => onPreviewSite(project.licenseKey)}
                className="inline-flex items-center gap-1 rounded-full bg-[#14132A] px-3.5 py-1.5 font-semibold text-white hover:bg-[#232145] cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Preview Site
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
        {loading ? (
          <div className="finnova-card rounded-[28px] p-12 text-center text-sm text-slate-500">
            Loading project details...
          </div>
        ) : error || !project ? (
          <div className="finnova-card rounded-[28px] p-10 text-center space-y-3">
            <div className="text-sm font-bold text-rose-600">{error || 'Project not found'}</div>
            <button
              onClick={onBack}
              className="rounded-full bg-[#5B4DF7] px-5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Return to Projects
            </button>
          </div>
        ) : (
          <>
            {/* Project Overview Banner */}
            <div className="finnova-violet-panel rounded-[28px] p-5 sm:p-6 text-white">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-white">
                    <Building2 className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-100">
                      Project Modification Workspace
                    </div>
                    <h1 className="font-display text-2xl font-bold">{project.projectName}</h1>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 text-xs">
                  <div className="finnova-subglass rounded-2xl px-4 py-2.5">
                    <div className="text-indigo-100 text-[10px]">City &amp; RERA</div>
                    <div className="font-bold flex items-center gap-1 mt-0.5">
                      <MapPin className="h-3.5 w-3.5" />
                      {project.city || 'India'} {project.reraNumber ? `• ${project.reraNumber}` : ''}
                    </div>
                  </div>
                  <div className="finnova-subglass rounded-2xl px-4 py-2.5">
                    <div className="text-indigo-100 text-[10px]">Website URL</div>
                    <div className="font-bold flex items-center gap-1 mt-0.5">
                      <Globe className="h-3.5 w-3.5" />
                      {project.siteDomain || 'Preview Portal'}
                    </div>
                  </div>
                  <div className="finnova-subglass rounded-2xl px-4 py-2.5">
                    <div className="text-indigo-100 text-[10px]">Plan Status</div>
                    <div className="font-bold flex items-center gap-1 mt-0.5">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      ₹{project.monthlyPriceInr}/mo • {project.daysRemaining}d left
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {/* Left Column: Modification Request Form */}
              <motion.form
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: EASE_SMOOTH }}
                onSubmit={handleSubmitModification}
                className="finnova-card lg:col-span-6 rounded-[28px] p-5 sm:p-6 space-y-5 text-xs"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF0FF] text-[#5B4DF7]">
                      <FileEdit className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <h2 className="font-display text-base font-bold text-[#14132A]">
                        How Do You Want to Modify This Project?
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Clicking Update sends your changes and notifies Admin immediately.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Quick Prompt Chips */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                    <Sparkles className="h-3 w-3 text-[#5B4DF7]" /> Quick Change Ideas (click to add)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PROMPTS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          setInstructions((prev) =>
                            prev.trim() ? `${prev.trim()}\n• ${chip}` : `• ${chip}`
                          )
                        }
                        className="rounded-full border border-[#DDDDF7] bg-[#F8F8FE] px-2.5 py-1 text-[11px] font-medium text-[#5B4DF7] hover:bg-[#EEF0FF] cursor-pointer"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 1. Text Instructions */}
                <div>
                  <label className="mb-1.5 block font-bold text-[#14132A]">
                    1. Modification Details (Text) *
                  </label>
                  <textarea
                    required
                    rows={5}
                    placeholder="Describe clearly what changes you want on your project website (e.g. new heading, updated plot pricing, brochure upload, colors, phone number, sections to add/remove)..."
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    className="w-full rounded-2xl border border-slate-200 bg-[#F8F9FD] px-3.5 py-3 text-[#14132A] outline-none focus:border-[#5B4DF7] focus:bg-white leading-relaxed"
                  />
                </div>

                {/* 2. Reference Images (Optional) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-[#14132A]">
                      2. Reference Images <span className="font-normal text-slate-400">(Optional, max 6)</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 rounded-full border border-[#DDDDF7] bg-[#EEF0FF] px-3.5 py-1.5 font-bold text-[#5B4DF7] hover:bg-[#5B4DF7] hover:text-white cursor-pointer transition-colors">
                      <ImagePlus className="h-3.5 w-3.5" /> Add Images
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleImagePick}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {images.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {images.map((img, idx) => (
                        <div
                          key={`${img.name}-${idx}`}
                          className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-[#F8F9FD]"
                        >
                          <img
                            src={img.dataUrl}
                            alt={img.name}
                            onClick={() => setLightboxImg(img)}
                            className="h-24 w-full object-cover cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                            title="Remove image"
                            className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#14132A]/75 text-white hover:bg-rose-600 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                          <div className="truncate px-2 py-1 text-[10px] font-medium text-slate-600">
                            {img.name}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-slate-300 bg-[#F8F9FD] px-4 py-5 text-center text-slate-500 hover:border-[#5B4DF7] cursor-pointer transition-colors">
                      <ImagePlus className="h-5 w-5 text-[#5B4DF7]" />
                      <span className="font-semibold text-[#14132A]">
                        Click to upload screenshots, banners, or layout photos
                      </span>
                      <span className="text-[11px] text-slate-400">PNG, JPG, WebP (optional)</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleImagePick}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {/* 3. Optional Reference Links */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-[#14132A]">
                      3. Reference Links <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    {links.length < 10 && (
                      <button
                        type="button"
                        onClick={addLinkField}
                        className="inline-flex items-center gap-1 font-bold text-[#5B4DF7] hover:underline cursor-pointer"
                      >
                        <Plus className="h-3 w-3" /> Add Another Link
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {links.map((linkVal, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Link2 className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="text"
                            placeholder="https://example.com or Figma / Drive / competitor design URL (optional)"
                            value={linkVal}
                            onChange={(e) => updateLinkAt(idx, e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-[#F8F9FD] pl-8 pr-3 py-2 text-[#14132A] outline-none focus:border-[#5B4DF7] focus:bg-white"
                          />
                        </div>
                        {(links.length > 1 || linkVal.trim()) && (
                          <button
                            type="button"
                            onClick={() => removeLinkAt(idx)}
                            title="Remove link"
                            className="rounded-xl border border-slate-200 p-2 text-slate-400 hover:border-rose-300 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {formError && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-700 font-semibold">
                    {formError}
                  </div>
                )}

                {submitBanner && (
                  <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-emerald-800 font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{submitBanner}</span>
                  </div>
                )}

                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.985 }}
                  disabled={submitting || processingImages}
                  type="submit"
                  className="btn-sheen flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#5B4DF7] to-[#6E61FF] py-3.5 text-sm font-bold text-white shadow-lg shadow-[#5B4DF7]/25 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  {processingImages
                    ? 'Preparing Selected Images...'
                    : submitting
                    ? 'Sending Update to Admin...'
                    : 'Update & Notify Admin'}
                </motion.button>
              </motion.form>

              {/* Right Column: Modification History */}
              <div className="finnova-card lg:col-span-6 rounded-[28px] p-5 sm:p-6 space-y-4 text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#14132A]">
                      Submitted Modification Requests ({modifications.length})
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Live history of project updates sent to the Admin team
                    </p>
                  </div>
                </div>

                {modifications.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F8F9FD] px-6 py-12 text-center text-slate-500 space-y-1.5">
                    <Clock className="mx-auto h-6 w-6 text-slate-400" />
                    <div className="font-bold text-[#14132A]">No modification requests yet</div>
                    <p className="text-[11px]">
                      Fill out the form on the left and click <strong>Update &amp; Notify Admin</strong>.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[680px] overflow-y-auto pr-1">
                    {modifications.map((mod) => (
                      <div
                        key={mod.id}
                        className="rounded-2xl border border-slate-200 bg-[#F8F9FD] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#14132A]">
                              #{mod.id} • {mod.submittedByName}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {new Date(mod.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusBadgeStyle(
                              mod.status
                            )}`}
                          >
                            {mod.status.replace('_', ' ')}
                          </span>
                        </div>

                        <p className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-3 text-slate-700 leading-relaxed">
                          {mod.instructions}
                        </p>

                        {mod.images && mod.images.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-semibold text-slate-500">
                              Attached Images ({mod.images.length})
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {mod.images.map((img, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => setLightboxImg(img)}
                                  className="overflow-hidden rounded-xl border border-slate-200 bg-white hover:border-[#5B4DF7] cursor-pointer"
                                >
                                  <img
                                    src={img.dataUrl}
                                    alt={img.name}
                                    className="h-16 w-24 object-cover"
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {mod.referenceLinks && mod.referenceLinks.length > 0 && (
                          <div className="space-y-1">
                            <div className="text-[11px] font-semibold text-slate-500">
                              Reference Links
                            </div>
                            <div className="flex flex-col gap-1">
                              {mod.referenceLinks.map((url, i) => (
                                <a
                                  key={i}
                                  href={url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 text-[#5B4DF7] font-medium hover:underline break-all"
                                >
                                  <ExternalLink className="h-3 w-3 shrink-0" /> {url}
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {mod.adminNote && (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">
                            <strong>Admin Reply:</strong> {mod.adminNote}
                          </div>
                        )}

                        {user.role === 'ADMIN' && (
                          <div className="border-t border-slate-200 pt-2.5 space-y-2">
                            <div className="flex flex-wrap gap-2">
                              <input
                                type="text"
                                placeholder="Optional admin status note for client..."
                                value={adminNotes[mod.id] ?? mod.adminNote ?? ''}
                                onChange={(e) =>
                                  setAdminNotes((prev) => ({ ...prev, [mod.id]: e.target.value }))
                                }
                                className="flex-1 min-w-[180px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[#14132A] outline-none focus:border-[#5B4DF7]"
                              />
                              <button
                                type="button"
                                disabled={updatingModId === mod.id}
                                onClick={() => handleAdminStatusUpdate(mod.id, 'IN_PROGRESS')}
                                className="rounded-full border border-[#DDDDF7] bg-[#EEF0FF] px-3 py-1.5 font-bold text-[#5B4DF7] hover:bg-[#5B4DF7] hover:text-white cursor-pointer"
                              >
                                In Progress
                              </button>
                              <button
                                type="button"
                                disabled={updatingModId === mod.id}
                                onClick={() => handleAdminStatusUpdate(mod.id, 'COMPLETED')}
                                className="rounded-full bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                Mark Completed
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>

      {/* Lightbox Modal for Reference Images */}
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

