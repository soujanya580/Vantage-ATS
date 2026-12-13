'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Mic,
  MessageSquare,
  Volume2,
  X,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { resolveSpeechName, speakableName } from '../../shared/speakableName';
import {
  getEnglishVoiceOptions,
  pickPreferredEnglishVoice,
  speakText,
  stopSpeaking,
  subscribeToVoicesChanged,
  type EnglishVoiceOption,
} from '../lib/speech';
import { AuthUser, InterviewRecord } from '../types/ats';

interface InterviewDeviceCheckModalProps {
  interview: InterviewRecord;
  user?: AuthUser | null;
  candidateName?: string | null;
  onSavePreferences?: (prefs: {
    preferredName?: string;
    namePronunciation?: string;
    preferredVoiceUri?: string;
  }) => Promise<void> | void;
  onCancel: () => void;
  onProceed: (opts: {
    textOnly: boolean;
    stream: MediaStream | null;
    recordingConsent: boolean;
    selectedVoiceURI?: string;
  }) => void;
}

export function InterviewDeviceCheckModal({
  interview,
  user,
  candidateName,
  onSavePreferences,
  onCancel,
  onProceed,
}: InterviewDeviceCheckModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);

  const [hasMedia, setHasMedia] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [speakerTested, setSpeakerTested] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [recordInterview, setRecordInterview] = useState(false);

  const [voices, setVoices] = useState<EnglishVoiceOption[]>(() => getEnglishVoiceOptions());
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>(
    () => user?.preferredVoiceUri || pickPreferredEnglishVoice()?.voiceURI || ''
  );
  const [preferredName, setPreferredName] = useState<string>(user?.preferredName || '');
  const [namePronunciation, setNamePronunciation] = useState<string>(
    user?.namePronunciation || ''
  );
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    const refresh = (next: EnglishVoiceOption[]) => {
      setVoices(next);
      setSelectedVoiceURI((prev) => {
        if (prev && next.some((v) => v.voiceURI === prev)) return prev;
        return pickPreferredEnglishVoice(user?.preferredVoiceUri)?.voiceURI || next[0]?.voiceURI || '';
      });
    };
    refresh(getEnglishVoiceOptions());
    return subscribeToVoicesChanged(refresh);
  }, [user?.preferredVoiceUri]);

  useEffect(() => {
    let active = true;

    async function initDevices() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setHasMedia(true);

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx && stream.getAudioTracks().length > 0) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);

          const tick = () => {
            if (!active) return;
            analyser.getByteFrequencyData(data);
            const avg = data.reduce((a, b) => a + b, 0) / data.length;
            setMicLevel(Math.min(100, Math.round((avg / 90) * 100)));
            rafRef.current = requestAnimationFrame(tick);
          };
          tick();
        }
      } catch {
        // Silently allow text-only interview room if media devices are unavailable
      }
    }

    initDevices();

    return () => {
      active = false;
      cancelAnimationFrame(rafRef.current);
      audioCtxRef.current?.close().catch(() => {});
      stopSpeaking();
    };
  }, []);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const displayRawName = candidateName || user?.name || '';
  const cleanFirstName = useMemo(
    () => speakableName(displayRawName, preferredName),
    [displayRawName, preferredName]
  );
  const spokenNamePreview = useMemo(
    () => resolveSpeechName(displayRawName, preferredName, namePronunciation),
    [displayRawName, preferredName, namePronunciation]
  );

  const handleHearName = () => {
    speakText(`Hello ${spokenNamePreview}! I am your AI Interviewer for ${interview.companyName}.`, {
      voiceURI: selectedVoiceURI,
      containsName: true,
    });
  };

  const handleTestSpeaker = () => {
    setSpeakerTested(true);
    speakText(
      `Hello ${spokenNamePreview}! I am your AI Interviewer for ${interview.companyName}. Audio output is working clearly.`,
      {
        voiceURI: selectedVoiceURI,
        containsName: true,
      }
    );
  };

  const persistPrefsIfChanged = async () => {
    if (!onSavePreferences) return;
    const trimmedPref = preferredName.trim();
    const trimmedPhon = namePronunciation.trim();
    const changed =
      trimmedPref !== (user?.preferredName || '') ||
      trimmedPhon !== (user?.namePronunciation || '') ||
      selectedVoiceURI !== (user?.preferredVoiceUri || '');
    if (!changed) return;

    setSavingPrefs(true);
    try {
      await onSavePreferences({
        preferredName: trimmedPref,
        namePronunciation: trimmedPhon,
        preferredVoiceUri: selectedVoiceURI,
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-[#111824] border border-[#222d40] rounded-2xl max-w-2xl w-full p-6 space-y-5 my-8 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#222d40] pb-4">
          <div>
            <h2 className="text-lg font-bold text-white">Pre-Interview Device &amp; Voice Check</h2>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              {interview.companyName} — {interview.roleTitle} ({interview.mode})
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              stopStream();
              onCancel();
            }}
            className="p-1.5 rounded-lg text-[#94a3b8] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Camera & Mic Preview */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-7 bg-[#0b0f17] border border-[#222d40] rounded-xl overflow-hidden aspect-video flex items-center justify-center relative">
            {hasMedia ? (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover scale-x-[-1]"
              />
            ) : (
              <div className="text-center p-4 space-y-2">
                <Camera className="w-8 h-8 text-[#14b8a6] mx-auto" />
                <p className="text-xs text-[#94a3b8]">Text interview mode ready (camera optional)</p>
              </div>
            )}
          </div>

          <div className="md:col-span-5 space-y-3.5">
            <div className="bg-[#0b0f17] border border-[#222d40] rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-[#14b8a6]" /> Microphone Level
                </span>
                <span className="font-mono tabular-nums text-[#94a3b8]">{micLevel}%</span>
              </div>
              <div className="h-2 bg-[#182132] rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#14b8a6] to-emerald-400 transition-all duration-75"
                  style={{ width: `${micLevel}%` }}
                />
              </div>
            </div>

            {voices.length > 0 && (
              <div className="bg-[#0b0f17] border border-[#222d40] rounded-xl p-3 space-y-1.5">
                <label className="block text-[11px] font-medium text-[#94a3b8]">
                  AI Interviewer English Voice
                </label>
                <select
                  value={selectedVoiceURI}
                  onChange={(e) => setSelectedVoiceURI(e.target.value)}
                  className="w-full rounded-lg bg-[#111824] border border-[#222d40] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-[#14b8a6]"
                >
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={handleTestSpeaker}
              className="w-full py-2.5 px-3 rounded-xl bg-[#182132] hover:bg-[#212d42] border border-[#222d40] text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-[#14b8a6]" />
              {speakerTested ? 'Play AI voice sample again' : 'Test voice & speaker'}
            </button>
          </div>
        </div>

        {/* Name Pronunciation Preferences */}
        <div className="bg-[#0b0f17]/75 border border-[#222d40] rounded-xl p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-white">How should we say your name?</span>
            <span className="text-[11px] text-[#94a3b8]">
              Transcript uses: <strong className="text-[#14b8a6]">{cleanFirstName}</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5">
              <label className="block text-[11px] text-[#94a3b8] mb-1">
                Preferred first name
              </label>
              <input
                type="text"
                value={preferredName}
                onChange={(e) => setPreferredName(e.target.value)}
                placeholder={speakableName(displayRawName)}
                className="w-full rounded-lg bg-[#111824] border border-[#222d40] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-[#14b8a6]"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-[11px] text-[#94a3b8] mb-1">
                Phonetic spelling (audio only)
              </label>
              <input
                type="text"
                value={namePronunciation}
                onChange={(e) => setNamePronunciation(e.target.value)}
                placeholder="Optional, e.g. Pree-ya"
                className="w-full rounded-lg bg-[#111824] border border-[#222d40] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-[#14b8a6]"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={handleHearName}
                className="w-full py-1.5 px-2.5 rounded-lg bg-[#182132] hover:bg-[#212d42] border border-[#222d40] text-xs font-semibold text-white flex items-center justify-center gap-1 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#14b8a6]" />
                Hear it
              </button>
            </div>
          </div>
        </div>

        {/* Privacy & Optional Recording Toggle */}
        <div className="space-y-3 bg-[#0b0f17]/70 border border-[#222d40] rounded-xl p-4 text-xs">
          <label className="flex items-start gap-2.5 text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 rounded border-[#222d40] bg-[#182132] text-[#14b8a6]"
            />
            <span>
              I agree to the AI conducting and evaluating this interview. My video is not stored unless I choose to record.
            </span>
          </label>

          {hasMedia && (
            <label className="flex items-start gap-2.5 text-[#94a3b8] cursor-pointer select-none pt-2 border-t border-[#222d40]/60">
              <input
                type="checkbox"
                checked={recordInterview}
                onChange={(e) => setRecordInterview(e.target.checked)}
                className="mt-0.5 rounded border-[#222d40] bg-[#182132] text-[#14b8a6]"
              />
              <span className="flex items-center gap-1.5">
                <Video className="w-3.5 h-3.5 text-[#14b8a6]" />
                Record this interview locally (optional — saves a local video download for your personal review; never uploaded or stored on servers)
              </span>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={!consentChecked || savingPrefs}
            onClick={async () => {
              await persistPrefsIfChanged();
              stopSpeaking();
              stopStream();
              onProceed({
                textOnly: true,
                stream: null,
                recordingConsent: false,
                selectedVoiceURI,
              });
            }}
            className="px-4 py-2 rounded-lg bg-[#182132] hover:bg-[#212d42] border border-[#222d40] text-xs font-semibold text-white disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#14b8a6]" />
            Continue with text only
          </button>

          {hasMedia && (
            <button
              type="button"
              disabled={!consentChecked || savingPrefs}
              onClick={async () => {
                await persistPrefsIfChanged();
                stopSpeaking();
                onProceed({
                  textOnly: false,
                  stream: streamRef.current,
                  recordingConsent: recordInterview,
                  selectedVoiceURI,
                });
              }}
              className="px-5 py-2 rounded-lg bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-xs font-semibold text-[#042f2e] disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              Enter Interview Room
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
