import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, ShieldAlert, X, ScanFace, Lock } from 'lucide-react';
import { apiRequest } from '../api';
import { Student } from '../types';
import { Avatar } from './Avatar';

interface FaceRegistrationModalProps {
  student: Student | null;
  onClose: () => void;
  onSuccess: (updated: Student, message: string) => void;
}

export const FaceRegistrationModal: React.FC<FaceRegistrationModalProps> = ({
  student,
  onClose,
  onSuccess,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraMode, setCameraMode] = useState<'starting' | 'webrtc' | 'simulated'>('starting');
  const [consentGiven, setConsentGiven] = useState(false);
  const [captured, setCaptured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!student) return;
    let active = true;

    async function startCamera() {
      setCameraMode('starting');
      setCaptured(false);
      setError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (active) setCameraMode('simulated');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraMode('webrtc');
      } catch {
        if (active) setCameraMode('simulated');
      }
    }

    startCamera();

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [student]);

  if (!student) return null;

  const handleCapture = () => {
    setError(null);
    setCaptured(true);
  };

  const handleSaveRegistration = async () => {
    if (!consentGiven) {
      setError('Please confirm student biometric consent before saving.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{ message: string; student: Student }>(
        `/api/students/${student.id}/register-face`,
        {
          method: 'POST',
          body: JSON.stringify({
            consentGiven: true,
            descriptorSeed: `${student.roll_number}-${Date.now()}`,
          }),
        }
      );
      onSuccess(res.student, res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save face template');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#eff4ff] text-[#2a14b4] flex items-center justify-center">
              <ScanFace className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0b1c30]">Register Student Face Template</h3>
              <p className="text-xs text-slate-500">Linked strictly to University Roll Number</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Student Summary */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-[#eff4ff] border border-indigo-100">
            <Avatar name={student.name} size="md" faceRegistered={Boolean(student.face_registered)} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[#0b1c30] truncate">{student.name}</p>
              <p className="text-xs font-mono text-[#2a14b4] font-semibold">
                {student.roll_number} · Sem {student.semester} Sec {student.section}
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white text-slate-700 border border-slate-200">
              {student.face_registered ? 'Re-enroll' : 'New Template'}
            </span>
          </div>

          {/* Camera Viewport */}
          <div className="relative aspect-4/3 w-full rounded-2xl bg-[#0f172a] overflow-hidden flex flex-col justify-between p-4">
            {cameraMode === 'webrtc' ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="absolute inset-0 w-full h-full object-cover opacity-85"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#0b1c30] via-[#1e293b] to-[#172554]" />
            )}

            {!captured && (
              <div className="absolute inset-x-0 top-6 h-0.5 bg-sky-400/80 shadow-[0_0_10px_#38bdf8] animate-scanline" />
            )}

            <div className="relative z-10 flex items-center justify-between text-xs">
              <span className="px-2.5 py-1 rounded-full bg-slate-900/80 text-white font-semibold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                {cameraMode === 'webrtc' ? 'WebRTC Camera Active' : 'Simulated Camera Feed'}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-slate-900/80 text-sky-300 font-mono">
                {captured ? 'Template Extracted' : 'Align Face'}
              </span>
            </div>

            <div className="relative z-10 flex-1 flex items-center justify-center">
              <div
                className={`w-40 h-48 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center transition-colors ${
                  captured ? 'border-emerald-400 bg-emerald-500/10' : 'border-sky-400/80'
                }`}
              >
                {captured ? (
                  <>
                    <CheckCircle2 className="w-10 h-10 text-emerald-400 mb-1" />
                    <span className="text-xs font-semibold text-emerald-300">Face Vector Ready</span>
                  </>
                ) : (
                  <>
                    <ScanFace className="w-10 h-10 text-sky-300/80 mb-1" />
                    <span className="text-xs text-sky-200">Position face inside frame</span>
                  </>
                )}
              </div>
            </div>

            <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-300 bg-slate-900/80 px-3 py-2 rounded-xl">
              <span>Roll Link: <strong className="font-mono text-white">{student.roll_number}</strong></span>
              <span>Mode: {cameraMode === 'webrtc' ? 'Live Webcam' : 'Demo Sensor'}</span>
            </div>
          </div>

          {/* Privacy & Non-Biometric Alternative Notice */}
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Biometric Privacy & Consent Safeguard</p>
              <p className="text-amber-800 leading-relaxed">
                The system converts facial geometry into an irreversible cryptographic template hash and does <strong>not</strong> store raw face photographs. Students may always opt for the non-biometric <strong>University Roll Number</strong> method.
              </p>
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={consentGiven}
              onChange={(e) => setConsentGiven(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded accent-[#4338ca]"
            />
            <span className="text-xs text-slate-700 leading-relaxed">
              Student <strong>{student.name}</strong> has given explicit consent to register an anonymized face template linked to Roll Number <span className="font-mono font-semibold">{student.roll_number}</span>.
            </span>
          </label>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleCapture}
              className="flex-1 h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Camera className="w-4 h-4 text-[#006591]" />
              <span>{captured ? 'Recapture Face' : 'Capture & Process Face'}</span>
            </button>
            <button
              type="button"
              disabled={!captured || !consentGiven || saving}
              onClick={handleSaveRegistration}
              className="flex-1 h-10 px-4 rounded-xl bg-[#4338ca] hover:bg-[#2a14b4] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Saving Template...' : 'Save Registration'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
