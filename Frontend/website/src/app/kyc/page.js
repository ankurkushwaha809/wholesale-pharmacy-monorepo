'use client';

import React, { useState, Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ShieldCheck, ShieldAlert, CheckCircle2, Clock, XCircle, Info, Upload, Image as ImageIcon, FileText, Landmark, User, LogOut } from 'lucide-react';
import { useAppContext } from '@/context/context';
import * as api from '@/api';
import { showToast } from '@/utils/toast';

const GST_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCOUNT_NUMBER_REGEX = /^[0-9]{9,18}$/;
const IMAGE_COMPRESS_THRESHOLD_BYTES = 700 * 1024;
const IMAGE_MAX_DIMENSION = 1600;
const IMAGE_COMPRESS_QUALITY = 0.8;
const KYC_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const KYC_ALLOWED_FILE_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);

function formatMegabytes(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

function getMaxFileSizeLabel() {
  return `${Math.round(KYC_MAX_FILE_SIZE_BYTES / (1024 * 1024))}MB`;
}

function validateKycFile(file, fieldLabel) {
  if (!file) return '';
  const mime = String(file.type || '').toLowerCase();
  if (mime && !KYC_ALLOWED_FILE_TYPES.has(mime)) {
    return `${fieldLabel}: only PDF, JPG, or PNG is allowed`;
  }
  if (Number(file.size || 0) > KYC_MAX_FILE_SIZE_BYTES) {
    return `${fieldLabel}: file is too large (${formatMegabytes(file.size)}). Please upload a file less than ${getMaxFileSizeLabel()}.`;
  }
  return '';
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = dataUrl;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

async function maybeCompressImageFile(file) {
  if (!file || !String(file.type || '').startsWith('image/')) return file;
  if (file.size <= IMAGE_COMPRESS_THRESHOLD_BYTES) return file;

  try {
    const dataUrl = await readFileAsDataURL(file);
    const image = await loadImage(dataUrl);

    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) return file;

    const scale = Math.min(1, IMAGE_MAX_DIMENSION / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(image, 0, 0, targetWidth, targetHeight);

    const blob = await canvasToBlob(canvas, 'image/jpeg', IMAGE_COMPRESS_QUALITY);
    if (!blob || blob.size >= file.size) return file;

    const baseName = String(file.name || 'upload').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}

export default function KycPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-gray-500">Loading KYC...</div>}>
      <KycPageInner />
    </Suspense>
  );
}

function KycPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get('redirect');
  const { user, token, refreshUser, logout } = useAppContext();

  const [loading, setLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [backendUser, setBackendUser] = useState(null);
  const [errors, setErrors] = useState({});

  // Identity
  const [aadharNumber, setAadharNumber] = useState('');
  const [aadharFrontFile, setAadharFrontFile] = useState(null);
  const [aadharBackFile, setAadharBackFile] = useState(null);
  const [panNumber, setPanNumber] = useState('');
  const [panFile, setPanFile] = useState(null);

  // Business
  const [shopName, setShopName] = useState('');
  const [drugLicenseNumber, setDrugLicenseNumber] = useState('');
  const [drugLicenseFile, setDrugLicenseFile] = useState(null);
  const [gstNumber, setGstNumber] = useState('');
  const [gstFile, setGstFile] = useState(null);
  const [shopPhotoFile, setShopPhotoFile] = useState(null);

  // Bank
  const [bankName, setBankName] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [cancelChequeFile, setCancelChequeFile] = useState(null);

  useEffect(() => {
    const loadData = async () => {
      if (!token) return;
      try {
        const fresh = await api.getMe();
        setBackendUser(fresh);
      } catch (err) {
        console.error("Failed to load latest profile:", err);
        setBackendUser(user);
      } finally {
        setProfileLoading(false);
      }
    };
    loadData();
  }, [token, user]);

  const latestUser = backendUser ?? user;
  const kycStatus = latestUser?.kyc || 'BLANK';
  const rejectionReason = (latestUser?.kycRejectionReason || latestUser?.agentProfile?.kycRejectionReason || '').trim();

  // Pre-fill form when rejected or starting
  useEffect(() => {
    if (latestUser && (kycStatus === 'REJECTED' || kycStatus === 'BLANK')) {
      const profile = latestUser.agentProfile;
      if (profile) {
        if (profile.aadharNumber && !aadharNumber) setAadharNumber(profile.aadharNumber);
        if (profile.panNumber && !panNumber) setPanNumber(profile.panNumber);
        if (profile.bankName && !bankName) setBankName(profile.bankName);
        if (profile.accountHolderName && !accountHolderName) setAccountHolderName(profile.accountHolderName);
        if (profile.accountNumber && !accountNumber) setAccountNumber(profile.accountNumber);
        if (profile.ifscCode && !ifscCode) setIfscCode(profile.ifscCode);
        if (profile.drugLicenseNumber && !drugLicenseNumber) setDrugLicenseNumber(profile.drugLicenseNumber);
        if (profile.gstNumber && !gstNumber) setGstNumber(profile.gstNumber);
        if (profile.shopName && !shopName) setShopName(profile.shopName);
      }
    }
  }, [latestUser, kycStatus]);

  if (!token || !user) {
    return (
      <div className="min-h-screen bg-[#f0f9ff] flex items-center justify-center px-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl border border-blue-100 max-w-sm w-full text-center">
          <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-4">
            <User className="w-8 h-8 text-blue-600" />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Login Required</h2>
          <p className="text-gray-500 mb-6">Please login as a Business Partner to access the KYC portal.</p>
          <Link href="/login" className="block w-full bg-teal-700 text-white py-3 rounded-2xl font-bold hover:bg-teal-800 transition-colors">
            Login Now
          </Link>
        </div>
      </div>
    );
  }

  if (profileLoading) {
    return (
      <div className="min-h-screen bg-[#f0f9ff] flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-700 mx-auto mb-4"></div>
          <p className="text-gray-600 font-medium">Checking your verification status...</p>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setLoading(true);
    const err = {};
    
    // Validation
    if (!aadharNumber.trim() || aadharNumber.length !== 12) err.aadharNumber = 'Valid 12-digit Aadhar is required';
    if (!panNumber.trim() || panNumber.length !== 10) err.panNumber = 'Valid 10-digit PAN is required';
    if (!shopName.trim()) err.shopName = 'Business name is required';
    if (!drugLicenseNumber.trim()) err.drugLicenseNumber = 'Drug license number is required';
    if (!bankName.trim()) err.bankName = 'Bank name is required';
    if (!accountHolderName.trim()) err.accountHolderName = 'Account holder name is required';
    if (!accountNumber.trim()) err.accountNumber = 'Account number is required';
    if (!ifscCode.trim()) err.ifscCode = 'IFSC code is required';

    if (Object.keys(err).length) {
      setErrors(err);
      setLoading(false);
      showToast('Please fill all required fields correctly', 'error');
      return;
    }

    try {
      const formData = new FormData();
      
      // Compress images
      const files = await Promise.all([
        maybeCompressImageFile(aadharFrontFile),
        maybeCompressImageFile(aadharBackFile),
        maybeCompressImageFile(panFile),
        maybeCompressImageFile(drugLicenseFile),
        maybeCompressImageFile(gstFile),
        maybeCompressImageFile(shopPhotoFile),
        maybeCompressImageFile(cancelChequeFile),
      ]);

      formData.append('aadharNumber', aadharNumber.trim());
      formData.append('panNumber', panNumber.trim().toUpperCase());
      formData.append('shopName', shopName.trim());
      formData.append('drugLicenseNumber', drugLicenseNumber.trim().toUpperCase());
      formData.append('gstNumber', gstNumber.trim().toUpperCase());
      formData.append('bankName', bankName.trim());
      formData.append('accountHolderName', accountHolderName.trim());
      formData.append('accountNumber', accountNumber.trim());
      formData.append('ifscCode', ifscCode.trim().toUpperCase());

      if (files[0]) formData.append('aadharDoc', files[0]);
      if (files[1]) formData.append('aadharBackDoc', files[1]);
      if (files[2]) formData.append('panDoc', files[2]);
      if (files[3]) formData.append('drugLicenseDoc', files[3]);
      if (files[4]) formData.append('gstDoc', files[4]);
      if (files[5]) formData.append('shopImage', files[5]);
      if (files[6]) formData.append('cancelChequeDoc', files[6]);

      await api.submitKyc(formData);
      await refreshUser();
      const fresh = await api.getMe();
      setBackendUser(fresh);
      showToast('KYC submitted successfully!', 'success');
    } catch (err) {
      console.error(err);
      showToast(err?.response?.data?.message || 'Failed to submit KYC', 'error');
    } finally {
      setLoading(false);
    }
  };

  const renderDataRow = (label, val1, val2) => (
    <div className="flex justify-between items-center py-4 border-b border-blue-50/50 last:border-0 hover:bg-blue-50/30 px-2 rounded-xl transition-colors group">
      <span className="text-[13px] font-bold text-gray-500 uppercase tracking-tight group-hover:text-blue-600 transition-colors">{label}</span>
      <span className="text-sm font-black text-gray-900 group-hover:scale-[1.02] transition-transform origin-right">{val1 || val2 || '—'}</span>
    </div>
  );

  const renderImagePreview = (label, url1, url2) => {
    const url = url1 || url2;
    return (
      <div className="flex flex-col gap-3 group">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-black text-gray-400 uppercase tracking-[0.15em]">{label}</span>
          {url && <span className="text-[9px] font-bold text-blue-500 bg-blue-50 px-2 py-0.5 rounded-full">VERIFIED SOURCE</span>}
        </div>
        {url ? (
          <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-white shadow-lg shadow-blue-100/50 border border-blue-100 group-hover:shadow-xl group-hover:shadow-blue-200/60 transition-all duration-500 group-hover:-translate-y-1">
            <img 
              src={url} 
              alt={label} 
              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 ease-in-out" 
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="absolute bottom-3 right-3 bg-white/90 backdrop-blur px-3 py-1.5 rounded-xl shadow-sm opacity-0 group-hover:opacity-100 transition-all translate-y-2 group-hover:translate-y-0">
               <span className="text-[10px] font-black text-blue-600">VIEW FULL</span>
            </div>
          </div>
        ) : (
          <div className="aspect-[4/3] w-full rounded-2xl bg-gray-50/50 border-2 border-dashed border-gray-100 flex flex-col items-center justify-center text-gray-300 group-hover:border-blue-200 group-hover:bg-blue-50/30 transition-all">
            <ImageIcon className="w-10 h-10 mb-3 opacity-20 group-hover:opacity-40 group-hover:scale-110 transition-all" />
            <span className="text-[10px] font-black tracking-widest opacity-60">PENDING UPLOAD</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#f0f9ff]">
      {/* Premium KYC View - Force Deployment Trigger */}
      {/* Header */}
      <div className="sticky top-0 bg-white/80 backdrop-blur-md border-b border-blue-100 z-30">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-700">
              <ArrowLeft className="w-6 h-6" />
            </button>
            <h1 className="text-xl font-extrabold text-gray-900 tracking-tight">Business Verification</h1>
          </div>
          <button onClick={() => logout()} className="flex items-center gap-2 text-red-600 font-bold text-sm hover:bg-red-50 px-4 py-2 rounded-xl transition-all">
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-8 pb-20">
        <div className="mb-8 text-center">
          <p className="text-gray-600 max-w-md mx-auto">Verify your business documents to start ordering bulk medicines on KureMedi.</p>
        </div>

        {/* Status Banners */}
        {kycStatus === 'APPROVED' && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-6 mb-8 flex items-center gap-6 shadow-sm shadow-emerald-100">
            <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-10 h-10 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-emerald-900">KYC Verified</h2>
              <p className="text-emerald-700 font-medium">Your identity and business details are confirmed. You are ready to go!</p>
            </div>
          </div>
        )}

        {kycStatus === 'PENDING' && (
          <div className="bg-blue-50 border border-blue-200 rounded-3xl p-6 mb-8 flex items-center gap-6 shadow-sm shadow-blue-100">
            <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center shrink-0">
              <Clock className="w-10 h-10 text-blue-600" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-blue-900">Under Review</h2>
              <p className="text-blue-700 font-medium">Our team is verifying your documents. This usually takes 24-48 hours.</p>
            </div>
          </div>
        )}

        {kycStatus === 'REJECTED' && (
          <div className="bg-red-50 border border-red-200 rounded-3xl p-6 mb-8 flex items-center gap-6 shadow-sm shadow-red-100">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center shrink-0">
              <XCircle className="w-10 h-10 text-red-600" />
            </div>
            <div className="flex-1">
              <h2 className="text-xl font-extrabold text-red-900">Correction Required</h2>
              <p className="text-red-800 font-bold mt-1">Reason: {rejectionReason || 'Please review and resubmit your details.'}</p>
            </div>
          </div>
        )}

        {/* View Details Mode (Approved or Pending) */}
        {(kycStatus === 'APPROVED' || kycStatus === 'PENDING') && (
          <div className="space-y-8">
            {/* Identity Details Card */}
            <div className="bg-white rounded-[2.5rem] p-8 shadow-xl shadow-blue-100/40 border border-blue-50 relative overflow-hidden group">
              <div className="absolute -top-12 -right-12 w-48 h-48 bg-blue-50/50 rounded-full blur-3xl group-hover:bg-blue-100/50 transition-colors duration-700" />
              
              <div className="flex items-center gap-4 mb-10 relative">
                <div className="w-12 h-12 bg-gradient-to-br from-teal-500 to-teal-600 rounded-2xl flex items-center justify-center shadow-lg shadow-teal-100 rotate-3 group-hover:rotate-6 transition-transform">
                  <User className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-gray-900 tracking-tight">Identity Details</h3>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-0.5">Primary Verification Documents</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 relative">
                <div className="lg:col-span-5 space-y-2">
                  <div className="bg-gray-50/50 rounded-2xl p-4 border border-gray-100/50">
                    {renderDataRow('Aadhar Number', latestUser?.aadharNumber, latestUser?.agentProfile?.aadharNumber)}
                    {renderDataRow('PAN Number', latestUser?.panNumber, latestUser?.agentProfile?.panNumber)}
                  </div>
                </div>
                <div className="lg:col-span-7">
                  <div className="grid grid-cols-2 gap-6">
                    {renderImagePreview('Aadhar Front', latestUser?.aadharDoc, latestUser?.agentProfile?.aadharDoc)}
                    {renderImagePreview('Aadhar Back', latestUser?.aadharBackDoc, latestUser?.agentProfile?.aadharBackDoc)}
                  </div>
                </div>
              </div>

              <div className="mt-12 pt-10 border-t border-gray-50">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
                   <div className="lg:col-span-5 flex flex-col justify-center">
                      <h4 className="text-lg font-black text-gray-900 mb-2">Income Tax ID</h4>
                      <p className="text-sm text-gray-500 font-medium leading-relaxed">Verified PAN card document used for tax compliance and legal business operations.</p>
                   </div>
                   <div className="lg:col-span-7">
                      <div className="max-w-md ml-auto">
                        {renderImagePreview('Permanent Account Number (PAN)', latestUser?.panDoc, latestUser?.agentProfile?.panDoc)}
                      </div>
                   </div>
                </div>
              </div>
            </div>

            {/* Business Details Card */}
            <div className="bg-white rounded-[2.5rem] p-8 shadow-xl shadow-blue-100/40 border border-blue-50 relative overflow-hidden group">
              <div className="absolute -top-12 -right-12 w-48 h-48 bg-teal-50/50 rounded-full blur-3xl group-hover:bg-teal-100/50 transition-colors duration-700" />
              
              <div className="flex items-center gap-4 mb-10 relative">
                <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-100 -rotate-3 group-hover:-rotate-6 transition-transform">
                  <FileText className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-gray-900 tracking-tight">Business Details</h3>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-0.5">Trade & License Information</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 relative">
                <div className="lg:col-span-5 space-y-2">
                  <div className="bg-gray-50/50 rounded-2xl p-4 border border-gray-100/50">
                    {renderDataRow('Shop Name', latestUser?.shopName, latestUser?.agentProfile?.shopName)}
                    {renderDataRow('Drug License', latestUser?.drugLicenseNumber, latestUser?.agentProfile?.drugLicenseNumber)}
                    {renderDataRow('GST Number', latestUser?.gstNumber, latestUser?.agentProfile?.gstNumber)}
                  </div>
                </div>
                <div className="lg:col-span-7">
                  <div className="grid grid-cols-3 gap-6">
                    {renderImagePreview('Drug License', latestUser?.drugLicenseDoc, latestUser?.agentProfile?.drugLicenseDoc)}
                    {renderImagePreview('GST Cert.', latestUser?.gstDoc, latestUser?.agentProfile?.gstDoc)}
                    {renderImagePreview('Shop Front', latestUser?.shopImage, latestUser?.agentProfile?.shopImage)}
                  </div>
                </div>
              </div>
            </div>

            {/* Bank Payout Card */}
            <div className="bg-white rounded-[2.5rem] p-8 shadow-xl shadow-blue-100/40 border border-blue-50 relative overflow-hidden group">
              <div className="absolute -top-12 -right-12 w-48 h-48 bg-emerald-50/50 rounded-full blur-3xl group-hover:bg-emerald-100/50 transition-colors duration-700" />
              
              <div className="flex items-center gap-4 mb-10 relative">
                <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-100 rotate-2 group-hover:rotate-4 transition-transform">
                  <Landmark className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-gray-900 tracking-tight">Payout Details</h3>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-0.5">Banking & Settlement Information</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 relative">
                <div className="lg:col-span-5 space-y-2">
                  <div className="bg-gray-50/50 rounded-2xl p-4 border border-gray-100/50">
                    {renderDataRow('Bank Name', latestUser?.bankName, latestUser?.agentProfile?.bankName)}
                    {renderDataRow('Holder Name', latestUser?.accountHolderName, latestUser?.agentProfile?.accountHolderName)}
                    {renderDataRow('Account No.', latestUser?.accountNumber, latestUser?.agentProfile?.accountNumber)}
                    {renderDataRow('IFSC Code', latestUser?.ifscCode, latestUser?.agentProfile?.ifscCode)}
                  </div>
                </div>
                <div className="lg:col-span-7">
                  <div className="max-w-md ml-auto">
                    {renderImagePreview('Cancel Cheque / Passbook', latestUser?.cancelChequeDoc, latestUser?.agentProfile?.cancelChequeDoc)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Edit/Submit Mode (Rejected or Blank) */}
        {(kycStatus === 'REJECTED' || kycStatus === 'BLANK') && (
          <form onSubmit={handleSubmit} className="space-y-8">
            <div className="bg-blue-100/50 border border-blue-200 rounded-2xl p-4 flex items-start gap-3 mb-4">
              <Info className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
              <p className="text-sm text-blue-800 leading-relaxed font-medium">Please upload clear, original documents. Blurry or manipulated photos will be rejected immediately. Max file size: 5MB.</p>
            </div>

            {/* Identity Form */}
            <div className="bg-white rounded-[2.5rem] p-8 shadow-2xl shadow-blue-100 border border-blue-50 overflow-hidden relative">
              <div className="absolute top-0 right-0 w-32 h-32 bg-teal-50 rounded-bl-[5rem] -mr-16 -mt-16 opacity-50 z-0"></div>
              <h3 className="text-xl font-black text-gray-900 mb-8 flex items-center gap-3 relative z-10">
                <div className="w-10 h-10 bg-teal-600 rounded-2xl flex items-center justify-center shadow-lg shadow-teal-100">
                  <User className="w-5 h-5 text-white" />
                </div>
                Identity Verification
              </h3>
              <div className="space-y-6 relative z-10">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700 ml-1">Aadhar Number (12 Digits)</label>
                    <input
                      type="text"
                      maxLength={12}
                      placeholder="XXXX XXXX XXXX"
                      value={aadharNumber}
                      onChange={(e) => {setAadharNumber(e.target.value.replace(/\D/g, '')); setErrors({...errors, aadharNumber: ''});}}
                      className={`w-full bg-gray-50 border-2 rounded-2xl px-5 py-4 outline-none transition-all font-mono text-lg tracking-widest focus:bg-white ${errors.aadharNumber ? 'border-red-500' : 'border-gray-100 focus:border-teal-600'}`}
                    />
                    {errors.aadharNumber && <p className="text-red-500 text-xs font-bold mt-1 ml-1">{errors.aadharNumber}</p>}
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700 ml-1">PAN Number (10 Digits)</label>
                    <input
                      type="text"
                      maxLength={10}
                      placeholder="ABCDE1234F"
                      value={panNumber}
                      onChange={(e) => {setPanNumber(e.target.value.toUpperCase()); setErrors({...errors, panNumber: ''});}}
                      className={`w-full bg-gray-50 border-2 rounded-2xl px-5 py-4 outline-none transition-all font-mono text-lg tracking-widest focus:bg-white ${errors.panNumber ? 'border-red-500' : 'border-gray-100 focus:border-teal-600'}`}
                    />
                    {errors.panNumber && <p className="text-red-500 text-xs font-bold mt-1 ml-1">{errors.panNumber}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 pt-4">
                  <div className="space-y-2">
                    <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Aadhar Front</label>
                    <label className="cursor-pointer group">
                      <div className={`aspect-video rounded-2xl border-2 border-dashed flex flex-col items-center justify-center transition-all bg-gray-50 group-hover:bg-teal-50 group-hover:border-teal-300 ${aadharFrontFile ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200'}`}>
                        {aadharFrontFile ? <CheckCircle2 className="w-8 h-8 text-emerald-500" /> : <Upload className="w-8 h-8 text-gray-300 group-hover:text-teal-500" />}
                        <span className="text-[10px] font-bold mt-2 text-gray-500 group-hover:text-teal-700">{aadharFrontFile ? 'UPLOADED' : 'TAP TO UPLOAD'}</span>
                      </div>
                      <input type="file" className="hidden" accept="image/*,.pdf" onChange={(e) => setAadharFrontFile(e.target.files[0])} />
                    </label>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Aadhar Back</label>
                    <label className="cursor-pointer group">
                      <div className={`aspect-video rounded-2xl border-2 border-dashed flex flex-col items-center justify-center transition-all bg-gray-50 group-hover:bg-teal-50 group-hover:border-teal-300 ${aadharBackFile ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200'}`}>
                        {aadharBackFile ? <CheckCircle2 className="w-8 h-8 text-emerald-500" /> : <Upload className="w-8 h-8 text-gray-300 group-hover:text-teal-500" />}
                        <span className="text-[10px] font-bold mt-2 text-gray-500 group-hover:text-teal-700">{aadharBackFile ? 'UPLOADED' : 'TAP TO UPLOAD'}</span>
                      </div>
                      <input type="file" className="hidden" accept="image/*,.pdf" onChange={(e) => setAadharBackFile(e.target.files[0])} />
                    </label>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-gray-400 uppercase tracking-widest">PAN Card Photo</label>
                    <label className="cursor-pointer group">
                      <div className={`aspect-video rounded-2xl border-2 border-dashed flex flex-col items-center justify-center transition-all bg-gray-50 group-hover:bg-teal-50 group-hover:border-teal-300 ${panFile ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200'}`}>
                        {panFile ? <CheckCircle2 className="w-8 h-8 text-emerald-500" /> : <Upload className="w-8 h-8 text-gray-300 group-hover:text-teal-500" />}
                        <span className="text-[10px] font-bold mt-2 text-gray-500 group-hover:text-teal-700">{panFile ? 'UPLOADED' : 'TAP TO UPLOAD'}</span>
                      </div>
                      <input type="file" className="hidden" accept="image/*,.pdf" onChange={(e) => setPanFile(e.target.files[0])} />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Business Form */}
            <div className="bg-white rounded-[2.5rem] p-8 shadow-2xl shadow-blue-100 border border-blue-50 overflow-hidden relative">
              <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 rounded-bl-[5rem] -mr-16 -mt-16 opacity-50 z-0"></div>
              <h3 className="text-xl font-black text-gray-900 mb-8 flex items-center gap-3 relative z-10">
                <div className="w-10 h-10 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-100">
                  <FileText className="w-5 h-5 text-white" />
                </div>
                Business Details
              </h3>
              <div className="space-y-6 relative z-10">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-gray-700 ml-1">Shop / Business Name</label>
                  <input
                    type="text"
                    placeholder="Enter your business name"
                    value={shopName}
                    onChange={(e) => {setShopName(e.target.value); setErrors({...errors, shopName: ''});}}
                    className={`w-full bg-gray-50 border-2 rounded-2xl px-5 py-4 outline-none transition-all focus:bg-white font-bold ${errors.shopName ? 'border-red-500' : 'border-gray-100 focus:border-blue-600'}`}
                  />
                  {errors.shopName && <p className="text-red-500 text-xs font-bold mt-1 ml-1">{errors.shopName}</p>}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700 ml-1">Drug License Number</label>
                    <input
                      type="text"
                      placeholder="DL Number"
                      value={drugLicenseNumber}
                      onChange={(e) => {setDrugLicenseNumber(e.target.value.toUpperCase()); setErrors({...errors, drugLicenseNumber: ''});}}
                      className={`w-full bg-gray-50 border-2 rounded-2xl px-5 py-4 outline-none transition-all focus:bg-white font-bold ${errors.drugLicenseNumber ? 'border-red-500' : 'border-gray-100 focus:border-blue-600'}`}
                    />
                    {errors.drugLicenseNumber && <p className="text-red-500 text-xs font-bold mt-1 ml-1">{errors.drugLicenseNumber}</p>}
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700 ml-1">GST Number (Optional)</label>
                    <input
                      type="text"
                      placeholder="GSTIN"
                      value={gstNumber}
                      onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                      className="w-full bg-gray-50 border-2 border-gray-100 rounded-2xl px-5 py-4 outline-none transition-all focus:bg-white focus:border-blue-600 font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4">
                  <div className="space-y-2">
                    <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Drug License Doc</label>
                    <label className="cursor-pointer group">
                      <div className={`aspect-video rounded-2xl border-2 border-dashed flex flex-col items-center justify-center transition-all bg-gray-50 group-hover:bg-blue-50 group-hover:border-blue-300 ${drugLicenseFile ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200'}`}>
                        {drugLicenseFile ? <CheckCircle2 className="w-8 h-8 text-emerald-500" /> : <Upload className="w-8 h-8 text-gray-300 group-hover:text-blue-500" />}
                        <span className="text-[10px] font-bold mt-2 uppercase">{drugLicenseFile ? 'UPLOADED' : 'UPLOAD DL'}</span>
                      </div>
                      <input type="file" className="hidden" accept="image/*,.pdf" onChange={(e) => setDrugLicenseFile(e.target.files[0])} />
                    </label>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-gray-400 uppercase tracking-widest">GST Certificate</label>
                    <label className="cursor-pointer group">
                      <div className={`aspect-video rounded-2xl border-2 border-dashed flex flex-col items-center justify-center transition-all bg-gray-50 group-hover:bg-blue-50 group-hover:border-blue-300 ${gstFile ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200'}`}>
                        {gstFile ? <CheckCircle2 className="w-8 h-8 text-emerald-500" /> : <Upload className="w-8 h-8 text-gray-300 group-hover:text-blue-500" />}
                        <span className="text-[10px] font-bold mt-2 uppercase">{gstFile ? 'UPLOADED' : 'UPLOAD GST'}</span>
                      </div>
                      <input type="file" className="hidden" accept="image/*,.pdf" onChange={(e) => setGstFile(e.target.files[0])} />
                    </label>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Shop Image</label>
                    <label className="cursor-pointer group">
                      <div className={`aspect-video rounded-2xl border-2 border-dashed flex flex-col items-center justify-center transition-all bg-gray-50 group-hover:bg-blue-50 group-hover:border-blue-300 ${shopPhotoFile ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200'}`}>
                        {shopPhotoFile ? <CheckCircle2 className="w-8 h-8 text-emerald-500" /> : <Upload className="w-8 h-8 text-gray-300 group-hover:text-blue-500" />}
                        <span className="text-[10px] font-bold mt-2 uppercase">{shopPhotoFile ? 'UPLOADED' : 'UPLOAD SHOP'}</span>
                      </div>
                      <input type="file" className="hidden" accept="image/*" onChange={(e) => setShopPhotoFile(e.target.files[0])} />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Bank Form */}
            <div className="bg-white rounded-[2.5rem] p-8 shadow-2xl shadow-blue-100 border border-blue-50 overflow-hidden relative">
              <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-50 rounded-bl-[5rem] -mr-16 -mt-16 opacity-50 z-0"></div>
              <h3 className="text-xl font-black text-gray-900 mb-8 flex items-center gap-3 relative z-10">
                <div className="w-10 h-10 bg-emerald-600 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-100">
                  <Landmark className="w-5 h-5 text-white" />
                </div>
                Payout Details
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 relative z-10">
                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700 ml-1">Bank Name</label>
                    <input
                      type="text"
                      placeholder="e.g. HDFC Bank"
                      value={bankName}
                      onChange={(e) => {setBankName(e.target.value); setErrors({...errors, bankName: ''});}}
                      className={`w-full bg-gray-50 border-2 rounded-2xl px-5 py-4 outline-none transition-all focus:bg-white font-bold ${errors.bankName ? 'border-red-500' : 'border-gray-100 focus:border-emerald-600'}`}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700 ml-1">Account Holder Name</label>
                    <input
                      type="text"
                      placeholder="Full name as per bank"
                      value={accountHolderName}
                      onChange={(e) => {setAccountHolderName(e.target.value); setErrors({...errors, accountHolderName: ''});}}
                      className={`w-full bg-gray-50 border-2 rounded-2xl px-5 py-4 outline-none transition-all focus:bg-white font-bold ${errors.accountHolderName ? 'border-red-500' : 'border-gray-100 focus:border-emerald-600'}`}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700 ml-1">Account Number</label>
                    <input
                      type="text"
                      placeholder="XXXX XXXX XXXX"
                      value={accountNumber}
                      onChange={(e) => {setAccountNumber(e.target.value); setErrors({...errors, accountNumber: ''});}}
                      className={`w-full bg-gray-50 border-2 rounded-2xl px-5 py-4 outline-none transition-all focus:bg-white font-bold ${errors.accountNumber ? 'border-red-500' : 'border-gray-100 focus:border-emerald-600'}`}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700 ml-1">IFSC Code</label>
                    <input
                      type="text"
                      placeholder="HDFC0001234"
                      value={ifscCode}
                      onChange={(e) => {setIfscCode(e.target.value.toUpperCase()); setErrors({...errors, ifscCode: ''});}}
                      className={`w-full bg-gray-50 border-2 rounded-2xl px-5 py-4 outline-none transition-all focus:bg-white font-bold ${errors.ifscCode ? 'border-red-500' : 'border-gray-100 focus:border-emerald-600'}`}
                    />
                  </div>
                </div>
                <div className="space-y-4">
                  <label className="text-sm font-bold text-gray-700 ml-1">Cancel Cheque / Passbook Copy</label>
                  <label className="cursor-pointer group block h-[calc(100%-2rem)]">
                    <div className={`h-full min-h-[200px] rounded-3xl border-2 border-dashed flex flex-col items-center justify-center transition-all bg-gray-50 group-hover:bg-emerald-50 group-hover:border-emerald-300 ${cancelChequeFile ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200'}`}>
                      {cancelChequeFile ? <CheckCircle2 className="w-12 h-12 text-emerald-500" /> : <Landmark className="w-12 h-12 text-gray-300 group-hover:text-emerald-500" />}
                      <span className="text-xs font-black mt-4 uppercase text-gray-400 group-hover:text-emerald-700">{cancelChequeFile ? 'CHEQUE UPLOADED' : 'UPLOAD BANK PROOF'}</span>
                    </div>
                    <input type="file" className="hidden" accept="image/*,.pdf" onChange={(e) => setCancelChequeFile(e.target.files[0])} />
                  </label>
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <div className="pt-8">
              <button
                type="submit"
                disabled={loading}
                className={`w-full py-6 rounded-[2rem] text-white text-xl font-black shadow-2xl transition-all active:scale-[0.98] ${loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-gradient-to-r from-teal-600 to-blue-700 hover:from-teal-700 hover:to-blue-800 shadow-blue-200'}`}
              >
                {loading ? (
                  <span className="flex items-center justify-center gap-3">
                    <div className="w-5 h-5 border-4 border-white/30 border-t-white rounded-full animate-spin"></div>
                    SUBMITTING...
                  </span>
                ) : (
                  kycStatus === 'REJECTED' ? 'UPDATE & RESUBMIT KYC' : 'SUBMIT KYC FOR APPROVAL'
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
