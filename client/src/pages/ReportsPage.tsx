import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText, Camera, Upload, CheckCircle2, AlertTriangle, User,
  Shield, Clock, ArrowRight, Eye, Download, Trash2, RefreshCw,
  Search, Stethoscope, ChevronRight, X, Sparkles, Check, FileCheck,
  Ban, AlertCircle, HelpCircle, Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { getDoctors, shareMedicalReport, getPatientReports, analyzeReportFile, downloadReportFile, fetchReportBlobUrl } from '../lib/api';
import type { Doctor, MedicalReport, ReportAISummary } from '../types';
import { useAuthStore } from '../store/authStore';
import { useLanguageStore } from '../store/languageStore';

export default function ReportsPage() {
  const { user } = useAuthStore();
  const { t } = useLanguageStore();
  const currentPatientId = user?.patientId || 'DEMO_PATIENT';
  const currentPatientName = user?.name || 'Rahul Sharma';

  // Pre-defined verified demo medical reports
  const DEMO_SAMPLES = [
    {
      label: 'Complete Blood Count (CBC)',
      fileName: 'CBC_Report_Rahul_Sharma.pdf',
      fileType: 'application/pdf',
      fileSize: '412 KB',
      sampleType: 'blood_test',
      previewUrl: 'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=800&q=80',
      description: 'Hematology lab investigation with WBC, Hemoglobin, Platelets, and ESR.'
    },
    {
      label: 'Knee Joint MRI Scan',
      fileName: 'Left_Knee_MRI_Study.jpg',
      fileType: 'image/jpeg',
      fileSize: '1.4 MB',
      sampleType: 'mri',
      previewUrl: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=800&q=80',
      description: 'Radiological imaging of left knee showing meniscus and cruciate ligament evaluation.'
    },
    {
      label: 'Fasting Lipid Profile',
      fileName: 'Lipid_Panel_NovaCare.pdf',
      fileType: 'application/pdf',
      fileSize: '280 KB',
      sampleType: 'lipid',
      previewUrl: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=800&q=80',
      description: 'Total Cholesterol, Triglycerides, HDL, LDL, and cardiac risk ratio.'
    }
  ];

  const [activeTab, setActiveTab] = useState<'share' | 'my-reports'>('share');
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [myReports, setMyReports] = useState<MedicalReport[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const [doctorSearch, setDoctorSearch] = useState('');

  // Upload state
  const [file, setFile] = useState<{
    name: string;
    type: string;
    size: string;
    dataUrl: string;
    isPdf: boolean;
    sampleType?: string;
  } | null>(null);

  // Validation & AI state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [validationStage, setValidationStage] = useState<string>('Validating document...');
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<ReportAISummary | null>(null);

  // Sharing state
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [sharedSuccess, setSharedSuccess] = useState<MedicalReport | null>(null);
  const [viewingReport, setViewingReport] = useState<MedicalReport | null>(null);
  const [viewingPreviewUrl, setViewingPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdBlobUrl: string | null = null;
    if (viewingReport) {
      fetchReportBlobUrl(viewingReport.id, viewingReport.fileDataUrl)
        .then(url => {
          if (!active) {
            if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
            return;
          }
          createdBlobUrl = url;
          setViewingPreviewUrl(url);
        })
        .catch(() => {
          if (active) setViewingPreviewUrl(null);
        });
    } else {
      setViewingPreviewUrl(null);
    }
    return () => {
      active = false;
      if (createdBlobUrl?.startsWith('blob:')) URL.revokeObjectURL(createdBlobUrl);
    };
  }, [viewingReport]);

  // Camera capture state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getDoctors().then(res => setDoctors(res.doctors)).catch(() => {});
    loadMyReports();
  }, [currentPatientId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (viewingReport) setViewingReport(null);
        if (showConsentModal) setShowConsentModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewingReport, showConsentModal]);

  const loadMyReports = () => {
    setLoadingReports(true);
    getPatientReports(currentPatientId)
      .then(res => setMyReports(res.reports))
      .catch(() => {})
      .finally(() => setLoadingReports(false));
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    if (selected.size > 10 * 1024 * 1024) {
      toast.error('File size exceeds 10MB limit.');
      return;
    }

    const isPdf = selected.type === 'application/pdf' || selected.name.endsWith('.pdf');
    const sizeStr = (selected.size / (1024 * 1024)).toFixed(1) + ' MB';

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      const newFile = {
        name: selected.name,
        type: selected.type || (isPdf ? 'application/pdf' : 'image/jpeg'),
        size: sizeStr,
        dataUrl,
        isPdf
      };
      setFile(newFile);
      processReportAI(newFile);
    };
    reader.readAsDataURL(selected);
  };

  const handleLoadSample = (sample: typeof DEMO_SAMPLES[0]) => {
    const sampleFile = {
      name: sample.fileName,
      type: sample.fileType,
      size: sample.fileSize,
      dataUrl: sample.previewUrl,
      isPdf: sample.fileType === 'application/pdf',
      sampleType: sample.sampleType
    };
    setFile(sampleFile);
    processReportAI(sampleFile);
  };

  const startCamera = async () => {
    try {
      setIsCameraActive(true);
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      toast.error('Could not access camera device');
      setIsCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(t => t.stop());
    }
    setIsCameraActive(false);
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      stopCamera();
      const photoFile = {
        name: `Camera_Capture_${Date.now()}.jpg`,
        type: 'image/jpeg',
        size: '1.2 MB',
        dataUrl,
        isPdf: false,
        sampleType: 'blood_test'
      };
      setFile(photoFile);
      processReportAI(photoFile);
    }
  };

  const processReportAI = async (fileObj: {
    name: string;
    type: string;
    dataUrl?: string;
    sampleType?: string;
  }) => {
    setIsAnalyzing(true);
    setRejectionReason(null);
    setAiSummary(null);
    setSharedSuccess(null);

    setValidationStage('1. Inspecting file integrity & medical taxonomy...');

    try {
      const res = await analyzeReportFile({
        fileName: fileObj.name,
        fileType: fileObj.type,
        fileDataUrl: fileObj.dataUrl,
        sampleType: fileObj.sampleType
      });

      if (!res.isValid) {
        setRejectionReason(res.rejectionReason || 'Document is not recognized as a legitimate medical report.');
        toast.error('Document validation failed');
      } else {
        setAiSummary(res.summary);
        toast.success('Medical report verified successfully');
      }
    } catch {
      setRejectionReason('Unable to complete document analysis. Please verify your connection.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleResetUpload = () => {
    setFile(null);
    setAiSummary(null);
    setRejectionReason(null);
    setSelectedDoctor(null);
    setSharedSuccess(null);
    stopCamera();
  };

  const handleShareClick = () => {
    if (!selectedDoctor) {
      toast.error('Please select an attending doctor to share with.');
      return;
    }
    setShowConsentModal(true);
  };

  const handleConfirmShare = async () => {
    if (!file || !aiSummary || !selectedDoctor) return;

    setIsSharing(true);
    try {
      const res = await shareMedicalReport({
        patientId: currentPatientId,
        patientName: currentPatientName,
        doctorId: selectedDoctor.id,
        doctorName: selectedDoctor.name,
        doctorDepartment: selectedDoctor.department,
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        fileDataUrl: file.dataUrl,
        reportType: aiSummary.documentType,
        consentGiven: true,
        aiSummary: aiSummary,
        sampleType: file.sampleType
      });

      if (res.success && res.report) {
        setSharedSuccess(res.report);
        setShowConsentModal(false);
        toast.success(`Report securely shared with ${selectedDoctor.name}!`);
        loadMyReports();
      }
    } catch (err: any) {
      const errMsg = err.response?.data?.error || 'Failed to share report.';
      toast.error(errMsg);
    } finally {
      setIsSharing(false);
    }
  };

  const filteredDoctors = doctors.filter(doc =>
    doc.name.toLowerCase().includes(doctorSearch.toLowerCase()) ||
    doc.department.toLowerCase().includes(doctorSearch.toLowerCase()) ||
    doc.specialization.toLowerCase().includes(doctorSearch.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#F4F7F6] p-4 sm:p-6 lg:p-8 space-y-6 max-w-5xl mx-auto text-slate-900">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#125B50] flex items-center justify-center text-white shadow-xs">
              <FileText className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {t('records.title', 'Medical Records & Lab Sharing')}
            </h1>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {t('header.hospital_name', 'NovaCare Hospital')} · {t('header.patient_id', 'Patient ID:')} <strong className="text-slate-800">{currentPatientName}</strong> ({currentPatientId})
          </p>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl text-xs font-bold self-start sm:self-auto">
          <button
            onClick={() => setActiveTab('share')}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
              activeTab === 'share'
                ? 'bg-white text-[#125B50] shadow-sm font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('records.tab_share', 'Upload & Share')}
          </button>
          <button
            onClick={() => setActiveTab('my-reports')}
            className={`px-4 py-2 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'my-reports'
                ? 'bg-white text-[#125B50] shadow-sm font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>{t('records.tab_my_reports', 'My Records')}</span>
            {myReports.length > 0 && (
              <span className="px-1.5 py-0.2 bg-[#125B50] text-white rounded-full text-[10px]">
                {myReports.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* TAB 1: UPLOAD & SHARE */}
      {activeTab === 'share' && (
        <div className="space-y-6">
          {/* Success Banner */}
          <AnimatePresence>
            {sharedSuccess && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="bg-emerald-50 border border-emerald-200 p-5 rounded-2xl flex items-start gap-3.5 text-xs text-slate-800 shadow-xs"
              >
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-emerald-900">{t('records.transmitted_success', 'Report Successfully Transmitted').replace('{doctor}', sharedSuccess.doctorName)}</div>
                  <p className="mt-0.5 text-emerald-700">
                    Your {sharedSuccess.reportType} has been securely shared with <strong>{sharedSuccess.doctorName}</strong>.
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <button
                      onClick={() => setActiveTab('my-reports')}
                      className="btn-primary py-1.5 px-3 text-xs font-bold cursor-pointer"
                    >
                      {t('records.tab_my_reports', 'View in Shared Records')}
                    </button>
                    <button
                      onClick={handleResetUpload}
                      className="btn-secondary py-1.5 px-3 text-xs font-bold cursor-pointer"
                    >
                      {t('records.upload_btn', 'Upload Another Report')}
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Upload / Camera Dropzone */}
          {!file && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Upload File Tile */}
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="card-hover bg-white border-2 border-dashed border-slate-200 hover:border-[#125B50] p-8 rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer transition-all group"
                >
                  <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#125B50] flex items-center justify-center group-hover:scale-105 transition-transform mb-3">
                    <Upload className="w-6 h-6" />
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm">{t('records.upload_modal_title', 'Upload Diagnostic Report (PDF / Image)')}</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {t('records.drag_drop', 'Accepts Blood test, CBC, MRI, CT, X-Ray, Pathology, or Prescriptions (Max 10MB)')}
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/jpg,application/pdf"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </div>

                {/* Camera Capture Tile */}
                <div
                  onClick={startCamera}
                  className="card-hover bg-white border-2 border-dashed border-slate-200 hover:border-[#125B50] p-8 rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer transition-all group"
                >
                  <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#125B50] flex items-center justify-center group-hover:scale-105 transition-transform mb-3">
                    <Camera className="w-6 h-6" />
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm">Scan with Device Camera</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Capture a clear snapshot of physical lab sheets or prescription
                  </p>
                </div>
              </div>

              {/* Verified Samples */}
              <div className="card bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-900">{t('records.demo_samples', 'Verified Clinical Demo Samples (1-Click Test):')}</span>
                  <span className="text-[10px] px-2 py-0.5 bg-slate-100 text-slate-600 rounded font-bold">SAMPLE DATA</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {DEMO_SAMPLES.map(sample => (
                    <button
                      key={sample.fileName}
                      onClick={() => handleLoadSample(sample)}
                      className="p-3.5 bg-slate-50 hover:bg-slate-100/80 border border-slate-200 hover:border-[#125B50] rounded-xl text-left transition-all text-xs cursor-pointer"
                    >
                      <div className="font-bold text-slate-900">{sample.label}</div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">{sample.description}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Camera Viewfinder */}
          {isCameraActive && (
            <div className="card bg-white p-4 rounded-2xl text-center space-y-3 border border-slate-200">
              <div className="relative max-w-md mx-auto rounded-xl overflow-hidden bg-black aspect-4/3 flex items-center justify-center">
                <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
              </div>
              <div className="flex justify-center gap-3">
                <button
                  onClick={capturePhoto}
                  className="btn-primary text-xs py-2 px-6 font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" /> Capture Photo
                </button>
                <button
                  onClick={stopCamera}
                  className="btn-secondary text-xs py-2 px-4 font-bold cursor-pointer"
                >
                  {t('btn.cancel', 'Cancel')}
                </button>
              </div>
            </div>
          )}

          {/* Processing State */}
          {isAnalyzing && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="card bg-white p-8 rounded-2xl text-center space-y-4 shadow-sm border border-slate-200"
            >
              <div className="w-12 h-12 rounded-full bg-teal-50 flex items-center justify-center text-[#125B50] mx-auto">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">{t('records.transmitting', 'Checking document authenticity and clinical OCR taxonomy...')}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {validationStage}
                </p>
              </div>
            </motion.div>
          )}

          {/* Verified Analysis View */}
          {!isAnalyzing && aiSummary && file && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              {/* Header Banner */}
              <div className="card bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700 flex-shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
                        ✓ {t('records.verified', 'Verified Diagnostic Report')}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Confidence: {(((aiSummary.confidenceScore ?? 0.95)) * 100).toFixed(0)}%
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-slate-900 mt-1">{aiSummary.documentType}</h2>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {aiSummary.labName || 'NovaCare Diagnostics'} · {aiSummary.reportDate}
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleResetUpload}
                  className="btn-secondary text-xs py-1.5 px-3 font-semibold cursor-pointer"
                >
                  Change File
                </button>
              </div>

              {/* Extracted Parameters Table */}
              {aiSummary.keyFindings && aiSummary.keyFindings.length > 0 && (
                <div className="card bg-white p-5 rounded-2xl shadow-xs border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-900 uppercase">{t('records.parameters_breakdown', 'Extracted Clinical Parameters')}</span>
                    <span className="text-slate-500">{aiSummary.keyFindings.length} Parameters</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-slate-100 text-slate-400 font-bold">
                          <th className="pb-2.5">Test Parameter</th>
                          <th className="pb-2.5">Observed Value</th>
                          <th className="pb-2.5">Reference Range</th>
                          <th className="pb-2.5 text-right">Evaluation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-800">
                        {aiSummary.keyFindings.map((f, idx) => {
                          const isNormal = f.status === 'normal';
                          return (
                            <tr key={idx} className="hover:bg-slate-50">
                              <td className="py-2.5 font-bold">{f.parameter}</td>
                              <td className="py-2.5 font-black text-[#125B50]">{f.value}</td>
                              <td className="py-2.5 text-slate-500">{f.referenceRange}</td>
                              <td className="py-2.5 text-right">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  isNormal
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}>
                                  {isNormal ? t('records.normal', 'Normal') : t('records.critical', 'Abnormal')}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Doctor Sharing Selector */}
              <div className="card bg-white p-5 rounded-2xl shadow-xs border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Stethoscope className="w-4 h-4 text-[#125B50]" />
                    <span className="text-xs font-bold text-slate-900">{t('records.select_doctor_share', 'Select Attending Specialist Doctor')}</span>
                  </div>
                  <span className="text-[10px] text-slate-500">{filteredDoctors.length} Doctors</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                  {filteredDoctors.map(doc => {
                    const isSelected = selectedDoctor?.id === doc.id;
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => setSelectedDoctor(doc)}
                        className={`p-3 rounded-xl text-left border transition-all flex items-center justify-between cursor-pointer ${
                          isSelected
                            ? 'bg-[#125B50] text-white border-[#125B50] shadow-sm'
                            : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-[#125B50]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-xs truncate">{doc.name}</div>
                          <div className={`text-[10px] truncate ${isSelected ? 'text-teal-100' : 'text-slate-500'}`}>
                            {doc.specialization} · Room {doc.room}
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-white flex-shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    onClick={handleShareClick}
                    disabled={!selectedDoctor}
                    className="btn-primary text-xs py-2 px-6 font-bold shadow-xs disabled:opacity-40 cursor-pointer"
                  >
                    {t('records.share_btn', 'Share Report with Doctor')} →
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      )}

      {/* TAB 2: MY RECORDS */}
      {activeTab === 'my-reports' && (
        <div className="space-y-4">
          {loadingReports ? (
            <div className="space-y-3">
              {[1, 2].map(i => (
                <div key={i} className="card bg-white animate-pulse h-28 rounded-2xl" />
              ))}
            </div>
          ) : myReports.length === 0 ? (
            <div className="card bg-white text-center py-12 rounded-2xl space-y-3 border border-slate-200">
              <FileText className="w-12 h-12 text-[#125B50] mx-auto opacity-40" />
              <h3 className="text-base font-bold text-slate-900">{t('records.no_reports', 'No Shared Records Yet')}</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {t('records.no_reports_desc', 'You have not shared any medical reports with attending physicians. Upload a report in the "Upload & Share" tab.')}
              </p>
              <button
                onClick={() => setActiveTab('share')}
                className="btn-primary text-xs font-bold py-2 px-4 mt-2 cursor-pointer"
              >
                {t('records.upload_btn', 'Upload & Share a Report')}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {myReports.map((report) => (
                <div
                  key={report.id}
                  className="card bg-white p-5 rounded-2xl shadow-xs border border-slate-200 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center text-[#125B50]">
                        <FileCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-xs text-slate-900">{report.fileName}</h3>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            report.status === 'reviewed' || report.status === 'viewed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {report.status === 'reviewed' || report.status === 'viewed' ? t('doctor.tab_reviewed', 'Reviewed') : t('records.pending', 'Pending')}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Shared with: <strong className="text-slate-800">{report.doctorName}</strong> ({report.doctorDepartment}) · {new Date(report.sharedTimestamp).toLocaleDateString()}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => setViewingReport(report)}
                      className="btn-secondary text-xs py-1.5 px-3 font-semibold self-start sm:self-auto cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> {t('records.view_btn', 'Inspect Breakdown')}
                    </button>
                  </div>

                  {report.doctorResponse && (
                    <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl text-xs space-y-1">
                      <div className="font-bold text-[#125B50] flex items-center gap-1.5">
                        <Stethoscope className="w-3.5 h-3.5" />
                        {t('doctor.advisory_label', 'Doctor Advisory')} ({report.doctorRespondedBy || report.doctorName}):
                      </div>
                      <p className="text-xs text-slate-700">{report.doctorResponse}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Consent Modal */}
      <AnimatePresence>
        {showConsentModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="w-full max-w-md bg-white rounded-3xl p-6 space-y-4 shadow-2xl border border-slate-100"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center text-[#125B50]">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Patient Clinical Consent</h3>
                  <p className="text-[11px] text-slate-500">Confidential Medical Sharing</p>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                You are about to securely transmit your verified medical report to <strong>{selectedDoctor?.name}</strong>.
              </p>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConsentModal(false)}
                  className="btn-secondary text-xs py-2 px-4 font-bold cursor-pointer"
                >
                  {t('btn.cancel', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmShare}
                  disabled={isSharing}
                  className="btn-primary text-xs py-2 px-5 font-bold cursor-pointer"
                >
                  {isSharing ? t('records.transmitting', 'Transmitting...') : t('records.submit_upload', 'Consent & Share')}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Inspect Breakdown Modal */}
        {viewingReport && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
            onClick={() => setViewingReport(null)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="breakdown-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl overflow-hidden my-6 border border-slate-200 flex flex-col max-h-[92vh]"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between px-6 py-4 bg-[#125B50] text-white flex-shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center text-white flex-shrink-0">
                    <FileCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 id="breakdown-modal-title" className="text-base font-bold text-white leading-tight">
                      {viewingReport.reportType || viewingReport.fileName || 'Diagnostic Report Breakdown'}
                    </h2>
                    <p className="text-[11px] text-teal-100 mt-0.5">
                      {viewingReport.fileName} · {viewingReport.fileSize || 'Diagnostic Report'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setViewingReport(null)}
                  className="p-1.5 text-teal-100 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                  title="Close Breakdown"
                  aria-label="Close Breakdown"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-5 overflow-y-auto text-xs text-slate-800">
                {/* 1. Metadata Overview Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-0.5">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Patient</div>
                    <div className="font-extrabold text-slate-900 truncate">{viewingReport.patientName || currentPatientName}</div>
                    <div className="text-[10px] text-slate-500 font-mono">ID: {viewingReport.patientId || currentPatientId}</div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-0.5">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Specialist</div>
                    <div className="font-extrabold text-slate-900 truncate">{viewingReport.doctorName || 'Assigned Doctor'}</div>
                    <div className="text-[10px] text-slate-500 truncate">{viewingReport.doctorDepartment || 'Specialist'}</div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-0.5">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Date Shared</div>
                    <div className="font-extrabold text-slate-900">
                      {viewingReport.sharedTimestamp
                        ? new Date(viewingReport.sharedTimestamp).toLocaleDateString()
                        : viewingReport.reportDate || 'Recent'}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {viewingReport.sharedTimestamp
                        ? new Date(viewingReport.sharedTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : 'Verified'}
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-0.5">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Review Status</div>
                    <div className="pt-0.5">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                        viewingReport.status === 'reviewed'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : viewingReport.status === 'viewed'
                          ? 'bg-blue-100 text-blue-800 border border-blue-200'
                          : 'bg-amber-100 text-amber-800 border border-amber-200'
                      }`}>
                        {viewingReport.status === 'reviewed' ? 'Reviewed' : viewingReport.status === 'viewed' ? 'Viewed' : 'Pending'}
                      </span>
                    </div>
                    <div className="text-[9px] text-slate-500">
                      {viewingReport.consentGiven ? '✓ Consent Verified' : 'Standard'}
                    </div>
                  </div>
                </div>

                {/* 2. Doctor Clinical Advisory (if available) */}
                {viewingReport.doctorResponse ? (
                  <div className="card bg-emerald-50/60 border border-emerald-200 p-4 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="font-extrabold text-[#125B50] flex items-center gap-1.5 text-xs">
                        <Stethoscope className="w-4 h-4" />
                        <span>Doctor Clinical Advisory & Response</span>
                      </div>
                      <span className="text-[10px] font-bold text-emerald-800">
                        {viewingReport.doctorRespondedBy || viewingReport.doctorName}
                      </span>
                    </div>
                    <p className="text-xs text-slate-800 leading-relaxed bg-white/80 p-3 rounded-xl border border-emerald-100">
                      {viewingReport.doctorResponse}
                    </p>
                    {viewingReport.recommendations && viewingReport.recommendations.length > 0 && (
                      <div className="pt-1">
                        <div className="font-bold text-[11px] text-slate-700">Recommendations:</div>
                        <ul className="list-disc list-inside space-y-0.5 text-[11px] text-slate-600 mt-1">
                          {viewingReport.recommendations.map((rec, idx) => (
                            <li key={idx}>{rec}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl flex items-center gap-2.5 text-amber-800 text-xs">
                    <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span>Report securely submitted to <strong>{viewingReport.doctorName}</strong>. Attending physician advisory is currently pending.</span>
                  </div>
                )}

                {/* 3. AI Summary & Findings */}
                {viewingReport.aiSummary?.summaryText && (
                  <div className="card bg-slate-50 border border-slate-200 p-4 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="font-extrabold text-slate-900 flex items-center gap-1.5 text-xs">
                        <Sparkles className="w-4 h-4 text-[#125B50]" />
                        <span>AI Clinical Summary & Diagnostic OCR Extraction</span>
                      </div>
                      {viewingReport.aiSummary.confidenceScore && (
                        <span className="text-[10px] font-bold text-slate-500">
                          {Math.round(viewingReport.aiSummary.confidenceScore * 100)}% Confidence
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {viewingReport.aiSummary.summaryText}
                    </p>
                    {viewingReport.aiSummary.disclaimer && (
                      <p className="text-[10px] text-slate-400 italic pt-1 border-t border-slate-200/60">
                        {viewingReport.aiSummary.disclaimer}
                      </p>
                    )}
                  </div>
                )}

                {/* 4. Extracted Parameters Breakdown Table */}
                {viewingReport.aiSummary?.keyFindings && viewingReport.aiSummary.keyFindings.length > 0 ? (
                  <div className="card bg-white border border-slate-200 p-4 rounded-2xl space-y-3 shadow-xs">
                    <div className="flex items-center justify-between">
                      <div className="font-extrabold text-slate-900 flex items-center gap-2 text-xs">
                        <FileCheck className="w-4 h-4 text-[#125B50]" />
                        <span>Extracted Diagnostic Test Parameters ({viewingReport.aiSummary.keyFindings.length})</span>
                      </div>
                      <span className="text-[10px] font-bold text-slate-400">
                        {viewingReport.aiSummary.extractedDate || 'Verified'}
                      </span>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-100">
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                            <th className="py-2.5 px-3">Test Parameter</th>
                            <th className="py-2.5 px-3">Observed Value</th>
                            <th className="py-2.5 px-3">Reference Range</th>
                            <th className="py-2.5 px-3 text-right">Evaluation</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {viewingReport.aiSummary.keyFindings.map((finding, idx) => {
                            const isAbnormal = finding.status === 'abnormal' || finding.status === 'high' || finding.status === 'low';
                            return (
                              <tr key={idx} className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-3 font-bold text-slate-900">
                                  {finding.parameter}
                                  {finding.note && (
                                    <span className="block text-[10px] font-normal text-slate-400">{finding.note}</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-black text-[#125B50]">
                                  {finding.value}
                                </td>
                                <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px]">
                                  {finding.referenceRange || 'Not available'}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                    isAbnormal
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}>
                                    {finding.status || 'Normal'}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="card bg-slate-50 border border-slate-200 p-4 rounded-xl text-center text-slate-500 text-xs">
                    Test parameter breakdown not available for this report type. Please inspect the original document file.
                  </div>
                )}

                {/* 5. Document / Attachment Preview (if available) */}
                {viewingReport.fileDataUrl && (
                  <div className="card bg-white border border-slate-200 p-4 rounded-2xl space-y-2 shadow-xs">
                    <div className="font-extrabold text-slate-900 text-xs flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#125B50]" />
                        <span>Attached Document Attachment ({viewingReport.fileName})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          downloadReportFile(viewingReport.id, viewingReport.fileName, viewingReport.fileDataUrl)
                            .then(() => toast.success(`Downloading ${viewingReport.fileName}`))
                            .catch(() => toast.error('Unable to download report file'));
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#125B50] hover:underline cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Download File
                      </button>
                    </div>
                    {viewingPreviewUrl && (viewingReport.fileType?.startsWith('image/') || viewingPreviewUrl.startsWith('data:image/')) ? (
                      <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 flex items-center justify-center p-2 max-h-72">
                        <img
                          src={viewingPreviewUrl}
                          alt={viewingReport.fileName}
                          className="max-h-64 object-contain rounded-lg"
                        />
                      </div>
                    ) : viewingPreviewUrl && viewingReport.fileType === 'application/pdf' ? (
                      <iframe
                        src={viewingPreviewUrl}
                        title={viewingReport.fileName}
                        className="w-full h-64 rounded-xl border border-slate-200 bg-slate-50"
                      />
                    ) : (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-[#125B50]" />
                          <span className="font-medium text-slate-700">{viewingReport.fileName}</span>
                        </div>
                        <span className="text-[11px] text-slate-400">{viewingReport.fileSize || 'Standard Document'}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50 flex-shrink-0">
                <span className="text-[11px] text-slate-400">
                  Document ID: <strong className="font-mono text-slate-600">{viewingReport.id}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setViewingReport(null)}
                  className="btn-secondary text-xs py-2 px-5 font-bold cursor-pointer"
                >
                  {t('btn.cancel', 'Close')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
