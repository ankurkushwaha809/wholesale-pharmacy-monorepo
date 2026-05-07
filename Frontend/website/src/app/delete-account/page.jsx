'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  AlertTriangle, 
  Trash2, 
  ArrowLeft, 
  ShieldAlert, 
  Info,
  Clock,
  CheckCircle2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAppContext } from '@/context/context';
import * as api from '@/api';

export default function DeleteAccountPage() {
  const router = useRouter();
  const { user, token, authLoading } = useAppContext();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasRequested, setHasRequested] = useState(false);
  const [confirmText, setConfirmText] = useState('');

  useEffect(() => {
    if (!authLoading && !token) {
      router.replace('/login');
    }
    if (user?.deletionRequested) {
      setHasRequested(true);
    }
  }, [authLoading, token, router, user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (confirmText !== 'DELETE') {
      toast.error('Please type DELETE to confirm');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.requestDeletion();
      setHasRequested(true);
      toast.success('Your account has been deleted permanently');
      
      // Logout after 3 seconds
      setTimeout(() => {
        logout();
        router.replace('/');
      }, 3000);
    } catch (error) {
      toast.error(error?.message || 'Failed to submit request');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (authLoading || !token) return null;

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_right,#fff1f2_0%,#ffffff_40%,#f1fbff_100%)] px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <button 
          onClick={() => router.back()}
          className="mb-8 flex items-center gap-2 text-sm font-bold text-slate-500 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Profile
        </button>

        <div className="overflow-hidden rounded-[32px] border-2 border-rose-100 bg-white shadow-2xl shadow-rose-100/50">
          <div className="bg-rose-50 px-8 py-10 text-center">
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-rose-100 text-rose-600 shadow-inner">
              <Trash2 className="h-10 w-10" />
            </div>
            <h1 className="text-3xl font-black text-slate-900">Account Deletion</h1>
            <p className="mt-2 text-slate-500 font-medium">We're sorry to see you go</p>
          </div>

          <div className="p-8 md:p-10">
            {hasRequested ? (
              <div className="rounded-3xl bg-emerald-50 p-8 text-center border border-emerald-100">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h2 className="text-xl font-bold text-emerald-900">Account Deleted</h2>
                <p className="mt-3 text-sm text-emerald-700 leading-relaxed font-medium">
                  Your account **{user?.phone}** has been permanently deleted from our system. 
                  You will be logged out shortly.
                </p>
                <div className="mt-6 flex items-center justify-center gap-2 text-xs font-bold text-emerald-600 uppercase tracking-widest">
                  <Clock className="h-4 w-4" />
                  Logging out...
                </div>
              </div>
            ) : (
              <>
                <div className="mb-8 rounded-3xl border border-amber-200 bg-amber-50/50 p-6">
                  <div className="flex gap-4">
                    <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                      <AlertTriangle className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="font-black text-amber-900">What happens when you delete your account?</h3>
                      <ul className="mt-4 space-y-3">
                        <li className="flex gap-3 text-sm font-medium text-amber-800">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                          Your profile, address book, and order history will be permanently hidden.
                        </li>
                        <li className="flex gap-3 text-sm font-medium text-amber-800">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                          Any unused **Wallet Balance** will be forfeited.
                        </li>
                        <li className="flex gap-3 text-sm font-medium text-amber-800">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                          Active orders must be completed or cancelled before deletion.
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="mb-8 space-y-4">
                  <div className="flex gap-4 rounded-2xl bg-slate-50 p-5 border border-slate-100">
                    <ShieldAlert className="h-5 w-5 text-slate-400" />
                    <p className="text-xs font-medium leading-relaxed text-slate-500">
                      **Regulatory Compliance:** As per Indian Pharmaceutical and GST laws, your KYC documents and transaction logs will be retained securely for a period of **7 years** for statutory audit purposes.
                    </p>
                  </div>
                  <div className="flex gap-4 rounded-2xl bg-slate-50 p-5 border border-slate-100">
                    <Info className="h-5 w-5 text-slate-400" />
                    <p className="text-xs font-medium leading-relaxed text-slate-500">
                      Deletion is a manual process. After you submit this request, an admin will review your account for any pending liabilities or active orders.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                  <div>
                    <label className="mb-2 block text-sm font-bold text-slate-700">
                      Type <span className="text-rose-600">DELETE</span> to confirm
                    </label>
                    <input 
                      type="text" 
                      value={confirmText}
                      onChange={(e) => setConfirmText(e.target.value.toUpperCase())}
                      placeholder="Type DELETE here..."
                      className="w-full rounded-2xl border-2 border-slate-100 bg-slate-50 px-5 py-4 font-bold text-slate-900 outline-hidden transition-all focus:border-rose-300 focus:bg-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || confirmText !== 'DELETE'}
                    className="w-full rounded-2xl bg-rose-600 py-5 text-lg font-black text-white shadow-xl shadow-rose-200 transition-all hover:bg-rose-700 active:scale-95 disabled:opacity-50 disabled:active:scale-100"
                  >
                    {isSubmitting ? 'Submitting Request...' : 'Submit Deletion Request'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>

        <p className="mt-8 text-center text-xs font-medium text-slate-400">
          If you have questions, please contact us at <a href="mailto:support@kuremedi.com" className="font-bold text-teal-600">support@kuremedi.com</a>
        </p>
      </div>
    </div>
  );
}
