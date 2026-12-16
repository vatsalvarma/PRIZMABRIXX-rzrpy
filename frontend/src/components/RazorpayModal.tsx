import { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, CreditCard, ShieldCheck, Smartphone, Sparkles, Tag, X } from 'lucide-react';
import type { CreateOrderResponse, Project } from '../types';
import { api } from '../api';
import { EASE_SMOOTH } from './MotionPrimitives';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

interface RazorpayModalProps {
  order: CreateOrderResponse;
  onOrderUpdate?: (updated: CreateOrderResponse) => void;
  onApplyCoupon?: (couponCode: string) => Promise<CreateOrderResponse>;
  onClose: () => void;
  onSuccess: (message: string, createdProjects?: Project[]) => void;
}

export function RazorpayModal({
  order,
  onOrderUpdate,
  onApplyCoupon,
  onClose,
  onSuccess,
}: RazorpayModalProps) {
  const [method, setMethod] = useState<'UPI' | 'CARD' | 'NETBANKING'>('UPI');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showCouponBox, setShowCouponBox] = useState(Boolean(order.couponCode));
  const [couponInput, setCouponInput] = useState(order.couponCode || '');
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  async function handleCouponSubmit(codeToApply: string) {
    if (!onApplyCoupon) return;
    setApplyingCoupon(true);
    setError('');
    try {
      const updatedOrder = await onApplyCoupon(codeToApply.trim());
      onOrderUpdate?.(updatedOrder);
      setCouponInput(updatedOrder.couponCode || '');
      if (!updatedOrder.couponCode) {
        setShowCouponBox(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply coupon');
    } finally {
      setApplyingCoupon(false);
    }
  }

  async function handleLaunchRealRazorpay() {
    if (!window.Razorpay) {
      setError('Razorpay checkout script did not load. Check internet connection.');
      return;
    }
    setLoading(true);
    setError('');

    const rzp = new window.Razorpay({
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency,
      name: 'PlotGuard SaaS Platform',
      description: `Monthly Recharge — ${order.projectName}`,
      order_id: order.orderId,
      prefill: {
        name: order.customerName,
        email: order.customerEmail,
        contact: order.customerPhone || '',
      },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const verified = await api.verifyPayment({
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
          const created = verified.createdProjects ?? (verified.createdProject ? [verified.createdProject] : undefined);
          onSuccess(verified.message, created);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Verification failed');
        } finally {
          setLoading(false);
        }
      },
      modal: {
        ondismiss: () => setLoading(false),
      },
    });
    rzp.open();
  }

  async function handleSimulateDemoPayment() {
    setLoading(true);
    setError('');
    try {
      const rand = Math.random().toString(36).slice(2, 10);
      const verified = await api.verifyPayment({
        razorpayOrderId: order.orderId,
        razorpayPaymentId: `pay_demo_${rand}`,
        razorpaySignature: `demo_sig_${rand}`,
      });
      const created = verified.createdProjects ?? (verified.createdProject ? [verified.createdProject] : undefined);
      onSuccess(verified.message, created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo verification failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14132A]/45 p-4 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE_SMOOTH }}
        className="w-full max-w-md rounded-[28px] border border-[#EBEDF5] bg-white shadow-2xl overflow-hidden"
      >
        <div className="finnova-violet-panel flex items-center justify-between px-5 py-4 text-white">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-100">
              <Sparkles className="h-3 w-3" />
              Razorpay Checkout {order.demoMode ? '(Demo Sandbox)' : '(Test / Live Gateway)'}
            </div>
            <div className="font-display text-lg font-bold">{order.projectName}</div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full bg-white/15 p-1.5 hover:bg-white/25 transition-colors cursor-pointer"
            aria-label="Close payment modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-[#E8EAF6] bg-[#F7F8FD] p-4">
            <div>
              <div className="text-xs text-slate-500">
                {order.planCode ? 'Plan Purchase (+30 Days)' : 'Monthly Plan Renewal (+30 Days)'}
              </div>
              <div className="flex items-baseline gap-2">
                <div className="font-display text-2xl font-bold text-[#14132A]">
                  ₹{order.amountInr.toLocaleString('en-IN')}
                </div>
                {(order.discountInr ?? 0) > 0 && order.originalAmountInr && (
                  <span className="text-xs font-semibold text-slate-400 line-through">
                    ₹{order.originalAmountInr.toLocaleString('en-IN')}
                  </span>
                )}
              </div>
              {order.couponCode && (
                <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                  <Tag className="h-3 w-3" /> {order.couponCode} (-{order.discountPercent}% • Saved ₹{order.discountInr})
                </div>
              )}
            </div>
            <div className="text-right text-xs text-slate-500">
              <div>Order ID</div>
              <div className="font-mono font-semibold text-[#5B4DF7]">{order.orderId}</div>
            </div>
          </div>

          {onApplyCoupon && (
            <div className="rounded-2xl border border-slate-200 bg-[#F8F9FD] p-3 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                  <Tag className="h-3.5 w-3.5 text-[#5B4DF7]" />
                  {order.couponCode ? `Applied: ${order.couponCode}` : 'Have a discount coupon?'}
                </span>
                <div className="flex items-center gap-2">
                  {order.couponCode && (
                    <button
                      type="button"
                      disabled={applyingCoupon}
                      onClick={() => handleCouponSubmit('')}
                      className="font-semibold text-rose-600 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowCouponBox(!showCouponBox)}
                    className="rounded-full border border-[#DDDDF7] bg-white px-3 py-1 font-bold text-[#5B4DF7] hover:bg-[#EEF0FF] cursor-pointer"
                  >
                    {showCouponBox ? 'Hide' : 'Use Coupon'}
                  </button>
                </div>
              </div>

              {showCouponBox && (
                <div className="flex gap-2 pt-1">
                  <input
                    placeholder="Enter coupon (e.g. PLOT10)"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono font-semibold text-[#14132A] uppercase outline-none focus:border-[#5B4DF7]"
                  />
                  <button
                    type="button"
                    disabled={applyingCoupon || !couponInput.trim()}
                    onClick={() => handleCouponSubmit(couponInput)}
                    className="rounded-xl bg-[#5B4DF7] px-3.5 py-1.5 font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {applyingCoupon ? '...' : 'Apply'}
                  </button>
                </div>
              )}
            </div>
          )}

          {order.demoMode ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Using built-in Sandbox Simulator — payments verify against your backend and unlock the project in MySQL immediately.
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {(['UPI', 'CARD', 'NETBANKING'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMethod(m)}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-3 font-semibold cursor-pointer transition-all ${
                      method === m
                        ? 'border-[#5B4DF7] bg-[#EEF0FF] text-[#5B4DF7]'
                        : 'border-slate-200 bg-[#F8F9FD] text-slate-500 hover:border-[#5B4DF7]/40'
                    }`}
                  >
                    {m === 'UPI' ? <Smartphone className="h-4 w-4" /> : <CreditCard className="h-4 w-4" />}
                    {m}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-slate-600">
              Connected to your Razorpay API keys (<code className="font-mono font-semibold text-[#5B4DF7]">{order.keyId}</code>). Click below to launch the official Razorpay Checkout popup.
            </p>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 font-medium">
              {error}
            </div>
          )}

          <motion.button
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.98 }}
            disabled={loading}
            onClick={order.demoMode ? handleSimulateDemoPayment : handleLaunchRealRazorpay}
            className="btn-sheen flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#5B4DF7] to-[#7367FF] px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#5B4DF7]/25 disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            {loading
              ? 'Verifying & Unlocking...'
              : order.demoMode
              ? `Simulate ${method} Pay ₹${order.amountInr}`
              : `Pay ₹${order.amountInr} with Razorpay`}
          </motion.button>

          <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-[#5B4DF7]" />
            Secured by HMAC-SHA256 Backend Verification
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
