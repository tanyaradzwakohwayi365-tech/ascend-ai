
'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Target,
  Mic,
  Send,
  Lock,
  Image as ImageIcon,
  Upload,
  Volume2,
  Loader2,
  Crown,
  ShieldAlert,
  Square,
  Edit3,
  Zap,
  Wand2,
  CheckCircle2,
  Sparkles,
  Receipt,
  Lightbulb,
} from 'lucide-react';
import Logo from './Logo';
import InstallAppButton from './InstallAppButton';
import MasterProfileDrawer from './MasterProfileDrawer';
import AtsScorecard, { AtsResultData } from './AtsScorecard';
import DocumentEditorCanvas from './DocumentEditorCanvas';
import ImageStudioModal from './ImageStudioModal';
import UpgradeModal from './UpgradeModal';
import FounderDashboardModal from './FounderDashboardModal';
import {
  UserVault,
  updateUserVault,
  clearActiveSession,
  saveOutputToVault,
  deleteOutputFromVault,
  ChatMessage,
  PlanTier,
} from '@/lib/cryptoVault';
import { SecurityLogEntry } from '@/lib/securitySentinel';
import { MediaAttachment } from '@/app/api/chat/route';
import { getLiveAppConfig } from '@/lib/appConfigStore';
import { logAppOperation } from '@/lib/appOpsLogger';
import { recordUserAbuseIncident } from '@/lib/abuseMonitor';
import { saveActiveChatToVault, distillConversationMemory } from '@/lib/memoryEngine';
import { processFileForFastAi } from '@/lib/fastFileProcessor';
import {
  compressContextForSpeed,
  buildTurboSignature,
  getCachedTurboResponse,
  saveCachedTurboResponse,
  recordTurboMetric,
} from '@/lib/turboEngine';

interface WorkspaceProps {
  vault: UserVault;
  securityAlerts: SecurityLogEntry[];
  onVaultChange: (updated: UserVault) => void;
  onLockVault: () => void;
}

type WorkspaceMode =
  | 'tailor'
  | 'docs-suite'
  | 'ats'
  | 'interview'
  | 'outreach'
  | 'research'
  | 'general';

const SUPPORTED_LANGUAGES: Array<{ label: string; value: string; speechCode: string }> = [
  { label: '🌐 Auto-Detect', value: 'Auto-Detect', speechCode: 'en-US' },
  // South African & Southern African Languages
  { label: 'English', value: 'English', speechCode: 'en-ZA' },
  { label: 'isiZulu', value: 'isiZulu', speechCode: 'zu-ZA' },
  { label: 'isiXhosa', value: 'isiXhosa', speechCode: 'xh-ZA' },
  { label: 'Afrikaans', value: 'Afrikaans', speechCode: 'af-ZA' },
  { label: 'Sepedi (Northern Sotho)', value: 'Sepedi (Northern Sotho)', speechCode: 'nso-ZA' },
  { label: 'Setswana', value: 'Setswana', speechCode: 'tn-ZA' },
  { label: 'Sesotho', value: 'Sesotho', speechCode: 'st-ZA' },
  { label: 'Xitsonga', value: 'Xitsonga', speechCode: 'ts-ZA' },
  { label: 'siSwati', value: 'siSwati', speechCode: 'ss-ZA' },
  { label: 'Tshivenda', value: 'Tshivenda', speechCode: 've-ZA' },
  { label: 'isiNdebele', value: 'isiNdebele', speechCode: 'nr-ZA' },
  { label: 'Shona', value: 'Shona', speechCode: 'sn-ZW' },
  { label: 'Chichewa', value: 'Chichewa', speechCode: 'ny-MW' },
  { label: 'Kiswahili', value: 'Swahili', speechCode: 'sw-KE' },
  // Global Business Languages
  { label: 'Français', value: 'French', speechCode: 'fr-FR' },
  { label: 'Español', value: 'Spanish', speechCode: 'es-ES' },
  { label: 'Português', value: 'Portuguese', speechCode: 'pt-PT' },
  { label: 'Deutsch', value: 'German', speechCode: 'de-DE' },
  { label: 'Italiano', value: 'Italian', speechCode: 'it-IT' },
  { label: 'Nederlands', value: 'Dutch', speechCode: 'nl-NL' },
  { label: 'العربية', value: 'Arabic', speechCode: 'ar-SA' },
  { label: 'हिन्दी', value: 'Hindi', speechCode: 'hi-IN' },
  { label: 'বাংলা (Bengali)', value: 'Bengali', speechCode: 'bn-IN' },
  { label: 'اردو (Urdu)', value: 'Urdu', speechCode: 'ur-PK' },
  { label: '中文', value: 'Chinese (Simplified)', speechCode: 'zh-CN' },
  { label: '日本語 (Japanese)', value: 'Japanese', speechCode: 'ja-JP' },
  { label: '한국어 (Korean)', value: 'Korean', speechCode: 'ko-KR' },
  { label: 'Русский (Russian)', value: 'Russian', speechCode: 'ru-RU' },
  { label: 'Türkçe (Turkish)', value: 'Turkish', speechCode: 'tr-TR' },
  { label: 'Tiếng Việt (Vietnamese)', value: 'Vietnamese', speechCode: 'vi-VN' },
  { label: 'Bahasa Indonesia', value: 'Indonesian', speechCode: 'id-ID' },
];

export default function Workspace({
  vault,
  securityAlerts,
  onVaultChange,
  onLockVault,
}: WorkspaceProps) {
  const [liveConfig, setLiveConfig] = useState(() => getLiveAppConfig());
  const [activeMode, setActiveMode] = useState<WorkspaceMode>('tailor');
  const [mobilePane, setMobilePane] = useState<'chat' | 'canvas'>('chat');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('Auto-Detect');

  const [jobDescription, setJobDescription] = useState('');
  const [showJobBox, setShowJobBox] = useState(true);

  // Separate Non-Mixed Chat Threads (Career Copilot vs General Assistant)
  const [careerMessages, setCareerMessages] = useState<ChatMessage[]>(
    () => vault.activeChatHistory || []
  );
  const [generalMessages, setGeneralMessages] = useState<ChatMessage[]>(
    () => vault.generalChatHistory || []
  );

  const [inputText, setInputText] = useState('');
  const [attachments, setAttachments] = useState<MediaAttachment[]>([]);
  const [processingFiles, setProcessingFiles] = useState(false);

  // Web Link Importer
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [fetchingLink, setFetchingLink] = useState(false);

  // Per-button concurrent task tracker
  const [runningTasks, setRunningTasks] = useState<Record<string, boolean>>({});
  const creditsRef = useRef<number>(vault.creditsRemaining);
  creditsRef.current = vault.creditsRemaining;

  // Live Document & ATS Canvas
  const [documentText, setDocumentText] = useState('');
  const [atsData, setAtsData] = useState<AtsResultData | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | undefined>(undefined);
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);

  // Voice Recorder
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Device Upload & Camera Refs
  const universalFileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  // Bottom-Anchored Upward Scroll Refs
  const chatScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);

  // Modals
  const [showProfileDrawer, setShowProfileDrawer] = useState(false);
  const [showImageStudio, setShowImageStudio] = useState(false);
  const [studioInitialImage, setStudioInitialImage] = useState<string | null>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showFounderDashboard, setShowFounderDashboard] = useState(false);
  const [dismissedAlerts, setDismissedAlerts] = useState(false);

  const isUnlimited = vault.plan !== 'free';
  const isFounderAccount =
    vault.email.toLowerCase() === 'tanyaradzwakohwayi365@gmail.com' || vault.plan === 'founder';
  const hasProfile = vault.masterResume.trim().length > 0;
  const hasJob = jobDescription.trim().length > 0;
  const currentStep = !hasProfile ? 1 : !hasJob ? 2 : 3;

  const isGeneralMode = activeMode === 'general';
  const messages = isGeneralMode ? generalMessages : careerMessages;
  const activeTaskCount = Object.values(runningTasks).filter(Boolean).length;

  useEffect(() => {
    const syncConfig = () => setLiveConfig(getLiveAppConfig());
    window.addEventListener('ascendai-config-updated', syncConfig);
    return () => window.removeEventListener('ascendai-config-updated', syncConfig);
  }, []);

  const scrollToLatestMessage = (behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior, block: 'end' });
    setShowJumpToLatest(false);
  };

  useEffect(() => {
    const container = chatScrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    if (distanceFromBottom < 240) {
      scrollToLatestMessage('smooth');
    } else {
      setShowJumpToLatest(true);
    }
  }, [messages.length, mobilePane, activeMode]);

  const handleChatScroll = () => {
    const container = chatScrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    setShowJumpToLatest(distanceFromBottom > 160);
  };

  const updateCurrentThreadMessages = (
    updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[]),
    threadOverride?: 'career' | 'general'
  ) => {
    const targetThread = threadOverride || (isGeneralMode ? 'general' : 'career');
    if (targetThread === 'general') {
      setGeneralMessages((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        saveActiveChatToVault(vault, next, 'general');
        return next;
      });
    } else {
      setCareerMessages((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        saveActiveChatToVault(vault, next, 'career');
        return next;
      });
    }
  };

  const consumeCredit = (): boolean => {
    if (isUnlimited) return true;
    if (creditsRef.current <= 0) {
      setShowUpgradeModal(true);
      return false;
    }
    const nextCredits = creditsRef.current - 1;
    creditsRef.current = nextCredits;
    const updated: UserVault = { ...vault, creditsRemaining: nextCredits };
    updateUserVault(updated);
    onVaultChange(updated);
    return true;
  };

  const setTaskRunning = (taskKey: string, state: boolean) => {
    setRunningTasks((prev) => ({ ...prev, [taskKey]: state }));
  };

  // Voice Recording
  const handleToggleVoiceRecord = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.requestData();
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = reader.result as string;
          setAttachments((prev) => [
            ...prev,
            {
              type: 'audio',
              mimeType: 'audio/webm',
              base64Data: dataUrl.split(',')[1],
              name: `Voice-${new Date().toLocaleTimeString()}.webm`,
            },
          ]);
        };
        reader.readAsDataURL(audioBlob);
        stream.getTracks().forEach((t) => t.stop());
      };

      recorder.start(250);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
    } catch {
      alert('Microphone permission denied or unavailable.');
    }
  };

  // Universal Upload / Gallery Handler
  const handleUniversalFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
  if (files.length === 0) return;

    setProcessingFiles(true);
    try {
      const processed = await Promise.all(files.map((f) => processFileForFastAi(f)));
      setAttachments((prev) => [...prev, ...processed]);
    } finally {
      setProcessingFiles(false);
      e.target.value = '';
    }
  };

  // Camera Photo Capture Handler
  const handleCameraPhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProcessingFiles(true);
    try {
      const processed = await processFileForFastAi(file);
      setAttachments((prev) => [
        ...prev,
        { ...processed, name: `Camera-${new Date().toLocaleTimeString()}.jpg` },
      ]);
    } finally {
      setProcessingFiles(false);
      e.target.value = '';
    }
  };

  // Web Link Importer Handler
  const handleAttachWebLink = async (sendToJobBox = false) => {
    if (!linkUrlInput.trim() || fetchingLink) return;
    setFetchingLink(true);
    try {
      const res = await fetch('/api/fetch-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: linkUrlInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Could not read that link.');
        return;
      }

      if (sendToJobBox) {
        setJobDescription(`Source: ${data.title} (${data.url})\n\n${data.content}`);
      } else {
        setAttachments((prev) => [
          ...prev,
          {
            type: 'link',
            mimeType: 'text/plain',
            textContent: `URL: ${data.url}\nTitle: ${data.title}\n\n${data.content}`,
            name: data.title.slice(0, 36),
          },
        ]);
      }
      setLinkUrlInput('');
      setShowLinkInput(false);
    } finally {
      setFetchingLink(false);
    }
  };

  // Multilingual Read-Aloud Speech
  const handleSpeakReply = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const cleanText = text.replace(/[#*_`]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    const langObj = SUPPORTED_LANGUAGES.find((l) => l.value === selectedLanguage);
    utterance.lang = langObj?.speechCode || 'en-US';
    utterance.rate = 1.03;
    window.speechSynthesis.speak(utterance);
  };

  // Concurrent, Turbo-Accelerated AI Execution
  const executeAiTask = async (
    taskKey: string,
    promptOverride?: string,
    modeOverride?: WorkspaceMode
  ) => {
    if (runningTasks[taskKey]) return;

    const targetMode = modeOverride || activeMode;
    const targetThread: 'career' | 'general' = targetMode === 'general' ? 'general' : 'career';
    const promptToSend = (promptOverride ?? inputText).trim();

    if (!promptToSend && attachments.length === 0) return;
    if (!consumeCredit()) return;

    const taskId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const userMsg: ChatMessage = {
      id: `${taskId}-u`,
      role: 'user',
      content:
        promptToSend ||
        `[Attached ${attachments.map((a) => `${a.type}: ${a.name}`).join(', ')}]`,
      timestamp: Date.now(),
    };

    const currentThreadHistory = targetThread === 'general' ? generalMessages : careerMessages;
    const historySnapshot = [...currentThreadHistory, userMsg];
    const attachmentsSnapshot = [...attachments];

    updateCurrentThreadMessages(historySnapshot, targetThread);
    if (!promptOverride) {
      setInputText('');
      setAttachments([]);
    }

    logAppOperation({
      category: 'AI_TASK',
      actorEmail: vault.email,
      detail: `${vault.fullName} ran [${targetMode.toUpperCase()}] engine`,
    });

    setTaskRunning(taskKey, true);
    const startTime = performance.now();

    try {
      const isAts = targetMode === 'ats';
      const turboSig =
        attachmentsSnapshot.length === 0
          ? buildTurboSignature({
              engineId: targetMode,
              prompt: promptToSend,
              masterResume: targetThread === 'career' ? vault.masterResume : '',
              jobDescription: targetThread === 'career' ? jobDescription : '',
              language: selectedLanguage,
            })
          : null;

      if (turboSig) {
        const instantCached = getCachedTurboResponse(turboSig);
        if (instantCached) {
          if (isAts) {
            const parsed: AtsResultData = JSON.parse(
              instantCached.replace(/```json|```/g, '').trim()
            );
            setAtsData(parsed);
            setMobilePane('canvas');
          } else {
            updateCurrentThreadMessages(
              (prev) => [
                ...prev,
                {
                  id: `${taskId}-a`,
                  role: 'assistant',
                  content: instantCached,
                  timestamp: Date.now(),
                },
              ],
              targetThread
            );
            if (
              targetMode === 'tailor' ||
              targetMode === 'docs-suite' ||
              targetMode === 'outreach' ||
              targetMode === 'research'
            ) {
              setDocumentText(instantCached);
            }
          }
          setTaskRunning(taskKey, false);
          return;
        }
      }

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engineId: targetMode,
          messages: historySnapshot.map((m) => ({ role: m.role, content: m.content })),
          masterResume:
            targetThread === 'career' ? compressContextForSpeed(vault.masterResume) : '',
          projects: targetThread === 'career' ? vault.projects || [] : [],
          aiMemories: (vault.aiMemories || []).map((m) => m.fact),
          jobDescription:
            targetThread === 'career' ? compressContextForSpeed(jobDescription) : '',
          targetRole: targetThread === 'career' ? vault.targetRole : '',
          experienceLevel: targetThread === 'career' ? vault.experienceLevel : '',
          attachments: attachmentsSnapshot,
          preferredLanguage: selectedLanguage,
          deepResearch: targetMode === 'research',
          customSystemOverride: liveConfig.customSystemOverride,
          modelOverride: liveConfig.activeTextModel,
          stream: !isAts,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (res.status === 403 && errData.blockedByGuard) {
          creditsRef.current += 1;
          const abuseResult = recordUserAbuseIncident({
            userEmail: vault.email,
            userName: vault.fullName,
            category: errData.category || 'OUT_OF_SCOPE',
            reason: errData.error || 'Policy violation',
            snippet: promptToSend,
          });
          if (abuseResult.autoBanned) {
            onLockVault();
            return;
          }
        }
        throw new Error(errData.error || 'AI Engine failed');
      }

      if (isAts) {
        const data = await res.json();
        const cleanedJson = data.text.replace(/```json|```/g, '').trim();
        const parsed: AtsResultData = JSON.parse(cleanedJson);
        setAtsData(parsed);
        setMobilePane('canvas');
        if (turboSig) saveCachedTurboResponse(turboSig, data.text);
        recordTurboMetric(Math.round(performance.now() - startTime));
        updateCurrentThreadMessages(
          (prev) => [
            ...prev,
            {
              id: `${taskId}-a`,
              role: 'assistant',
              content: `🎯 **ATS Scan Complete (${parsed.score}/100):** ${parsed.summary}`,
              timestamp: Date.now(),
            },
          ],
          targetThread
        );
      } else if (res.body) {
        const aiMsgId = `${taskId}-a`;
        updateCurrentThreadMessages(
          (prev) => [...prev, { id: aiMsgId, role: 'assistant', content: '', timestamp: Date.now() }],
          targetThread
        );

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          accumulated += decoder.decode(value, { stream: true });
          const currentText = accumulated;

          updateCurrentThreadMessages(
            (prev) => prev.map((m) => (m.id === aiMsgId ? { ...m, content: currentText } : m)),
            targetThread
          );

          if (
            targetMode === 'tailor' ||
            targetMode === 'docs-suite' ||
            targetMode === 'outreach' ||
            targetMode === 'research' ||
            attachmentsSnapshot.some((a) => a.type === 'document' || a.type === 'link')
          ) {
            setDocumentText(currentText);
          }
        }

        if (turboSig && accumulated.trim()) {
          saveCachedTurboResponse(turboSig, accumulated);
        }
        recordTurboMetric(Math.round(performance.now() - startTime));

        // Background Long-Term Memory Distillation
        const completedConversation: ChatMessage[] = [
          ...historySnapshot,
          { id: aiMsgId, role: 'assistant', content: accumulated, timestamp: Date.now() },
        ];
        distillConversationMemory(vault, completedConversation, targetMode).then(
          (updatedWithMemory) => {
            if ((updatedWithMemory.aiMemories || []).length !== (vault.aiMemories || []).length) {
              onVaultChange(updatedWithMemory);
            }
          }
        );
      }
    } catch (err: unknown) {
      updateCurrentThreadMessages(
        (prev) => [
          ...prev,
          {
            id: `${taskId}-err`,
            role: 'assistant',
            content: `⚠️ ${err instanceof Error ? err.message : 'Request failed. Tap again to retry.'}`,
    timestamp: Date.now(),
          },
        ],
        targetThread
      );
    } finally {
      setTaskRunning(taskKey, false);
    }
  };

  const handleSaveCurrentOutput = () => {
    if (!documentText.trim() && messages.length === 0) return;
    const autoTitle =
      jobDescription.trim().split('\n')[0]?.slice(0, 40) ||
      `${activeMode.toUpperCase()} — ${new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`;

    const updated = saveOutputToVault(vault, {
      id: activeSessionId,
      title: autoTitle,
      mode: activeMode,
      jobDescription,
      documentOutput: documentText,
      messages,
    });
    if (!activeSessionId && updated.sessions[0]) {
      setActiveSessionId(updated.sessions[0].id);
    }
    onVaultChange(updated);
  };

  const handleMoveToMasterProfile = () => {
    if (!documentText.trim()) return;
    const updated: UserVault = { ...vault, masterResume: documentText.trim() };
    updateUserVault(updated);
    onVaultChange(updated);
    alert('Moved! Your Master Profile Resume has been updated.');
  };

  const handleSelectPlan = (plan: PlanTier) => {
    const updated: UserVault = {
      ...vault,
      plan,
      creditsRemaining: plan === 'free' ? liveConfig.freeDailyCredits : 999999,
    };
    updateUserVault(updated);
    onVaultChange(updated);
    const revDelta =
      plan === 'monthly'
        ? liveConfig.prices.monthly
        : plan === 'yearly'
        ? liveConfig.prices.yearly
        : plan === 'founder'
        ? liveConfig.prices.lifetime
        : 0;
    logAppOperation({
      category: 'SUBSCRIPTION',
      actorEmail: vault.email,
      detail: `${vault.fullName} upgraded to ${plan.toUpperCase()}`,
      revenueDeltaUsd: revDelta,
    });
    setShowUpgradeModal(false);
  };

  const handleSignOut = () => {
    clearActiveSession();
    onLockVault();
  };

  const quickTaskButtons: Record<
    WorkspaceMode,
    Array<{ id: string; label: string; prompt: string }>
  > = {
    tailor: [
      {
        id: 'tailor-bullets',
        label: '✨ Tailor Resume Bullets',
        prompt:
          'Tailor my Master Profile bullet points to match the Target Job Description using strong metrics.',
      },
      {
        id: 'tailor-projects',
        label: '🌟 Integrate Projects',
        prompt:
          'Select my most relevant Portfolio Projects and write tailored project highlights aligned with the Target Job Description.',
      },
      {
        id: 'tailor-quantify',
        label: '📊 Quantify Impact',
        prompt:
          'Rewrite my experience bullets to highlight measurable impact, leadership, and technical results.',
      },
    ],
    'docs-suite': [
      {
        id: 'doc-invoice',
        label: '🧾 Generate Invoice',
        prompt:
          'Generate a clean, itemized professional Invoice template using my name and email as the sender, including itemized table, subtotal, tax/VAT, grand total, and payment terms.',
      },
      {
        id: 'doc-cover',
        label: '✉️ Write Cover Letter',
        prompt:
          'Write a complete, persuasive Cover Letter tailored to the Target Job Description grounded in my Master Profile and Projects.',
      },
      {
        id: 'doc-email',
        label: '📧 Draft Business Email',
        prompt:
          'Draft a polished, professional business or client email with subject line, concise body, and clear call-to-action.',
      },
      {
        id: 'doc-proposal',
        label: '📑 Project Proposal',
        prompt:
          'Create a structured client project proposal and quotation with Scope, Deliverables, Timeline, and Pricing Table.',
      },
    ],
    ats: [
      {
        id: 'ats-scan',
        label: '🎯 Run 0–100 ATS Match Scan',
        prompt:
          'Score my Master Profile and Portfolio Projects against the Target Job Description and list matched and missing keywords.',
      },
    ],
    interview: [
      {
        id: 'interview-start',
        label: '🎤 Start Mock Interview',
        prompt:
          'Start a realistic mock interview for this role. Ask me your first question now.',
      },
      {
        id: 'interview-grade',
        label: '⭐ Grade Last Answer',
        prompt:
          'Grade my previous answer out of 10 using the STAR method and ask the next interview question.',
      },
      {
        id: 'interview-sample',
        label: '💡 10/10 Sample Answer',
        prompt:
          'Show me an ideal 10/10 sample answer to that question grounded in my Master Profile.',
      },
    ],
    outreach: [
      {
        id: 'outreach-linkedin',
        label: '🔗 LinkedIn Note',
        prompt:
          'Write a punchy LinkedIn connection request under 280 characters for this role.',
      },
      {
        id: 'outreach-email',
        label: '📧 Cold Recruiter Email',
        prompt:
          'Write a high-converting cold email to the hiring manager highlighting my best matching achievement.',
      },
      {
        id: 'outreach-followup',
        label: '🔄 7-Day Follow-Up',
        prompt:
          'Write a confident 3-sentence follow-up message 7 days after applying.',
      },
    ],
    research: [
      {
        id: 'research-company',
        label: '🏢 Company Dossier',
        prompt:
          'Conduct deep live web research on the company in the Target Job Description: products, culture, and strategic priorities.',
      },
      {
        id: 'research-salary',
        label: '💰 Live Salary Benchmark',
        prompt:
          'Research current 2026 compensation ranges and negotiation leverage for this role and experience level.',
      },
    ],
    general: [
      {
        id: 'general-explain',
        label: '🧠 Explain Any Topic',
        prompt: 'Explain the topic in my message clearly in simple, everyday language.',
      },
      {
        id: 'general-draft',
        label: '✍️ Write Everyday Message',
        prompt: 'Draft a clear, polite, well-structured message or email based on my notes.',
      },
      {
        id: 'general-solve',
        label: '⚡ Quick Action Plan',
        prompt: 'Give me a direct, accurate answer and step-by-step action plan.',
      },
    ],
  };

  if (liveConfig.features.maintenanceMode && !isFounderAccount) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#09090B] p-6 text-center text-white">
        <Logo size="lg" />
        <h2 className="mt-6 text-2xl font-extrabold text-amber-300">AscendAI Scheduled Upgrade</h2>
        <p className="mt-2 max-w-md text-sm text-zinc-400">
          We are deploying live performance upgrades. Your encrypted vault and documents remain completely safe.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#09090B] text-white">
      {/* Global Live Announcement Banner */}
      {liveConfig.globalAnnouncement && (
        <div className="shrink-0 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-center text-xs font-semibold text-amber-200">
          {liveConfig.globalAnnouncement}
        </div>
      )}

      {/* 1. Top Header */}
      <header className="flex shrink-0 items-center justify-between border-b border-zinc-800 bg-zinc-950 px-3 py-2.5 sm:px-5">
        <div className="flex items-center gap-2.5">
          <Logo size="sm" />
          <span className="hidden items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 md:inline-flex">
            ⚡ Turbo AI
          </span>
          {activeTaskCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-bold text-cyan-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              {activeTaskCount} Running
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <InstallAppButton compact />

          <select
            value={selectedLanguage}
            onChange={(e) => setSelectedLanguage(e.target.value)}
            aria-label="Select AI Language"
            className="rounded-xl border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs font-semibold text-cyan-300 focus:border-cyan-500 focus:outline-none"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.value} value={lang.value}>
                {lang.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowProfileDrawer(true)}
            className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-left transition hover:border-cyan-500/50"
            title="Profile, Projects, Memory & Key Locker"
          >
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-cyan-500 text-xs font-bold">
              {vault.fullName.charAt(0).toUpperCase()}
            </div>
            <div className="hidden sm:block">
              <div className="flex items-center gap-1 text-xs font-bold leading-none">
                <span>{vault.fullName}</span>
                {vault.plan === 'founder' && <Crown className="h-3 w-3 text-amber-400" />}
              </div>
              <span className="text-[10px] text-zinc-400">{vault.email}</span>
            </div>
          </button>

          {isFounderAccount && (
            <button
              type="button"
              onClick={() => setShowFounderDashboard(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-400 transition hover:bg-amber-500/25"
              title="Founder Command Center"
            >
       <Crown className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowUpgradeModal(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-violet-500/40 bg-violet-500/15 px-2.5 py-1.5 text-xs font-bold text-violet-200 hover:bg-violet-500/25"
          >
            <Zap className="h-3.5 w-3.5 text-cyan-400" />
            <span>
              {isUnlimited
                ? vault.plan.toUpperCase()
                : `${vault.creditsRemaining}/${liveConfig.freeDailyCredits}`}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-rose-500/40 hover:text-rose-400"
            title="Lock Vault / Sign Out"
          >
            <Lock className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* AI Security Sentinel Alert Banner */}
      {securityAlerts.length > 0 && !dismissedAlerts && (
        <div className="flex shrink-0 items-center justify-between border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              <strong>AI Security Sentinel:</strong> {securityAlerts.length} blocked sign-in attempt(s) logged before this session.
            </span>
          </div>
          <button type="button" onClick={() => setDismissedAlerts(true)} className="font-bold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* 2. Guided Workflow & Feature Switcher Bar */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-zinc-800 bg-zinc-950/90 px-3 py-2 sm:px-5">
        <button
          type="button"
          onClick={() => setShowProfileDrawer(true)}
          className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${
            currentStep === 1 && !isGeneralMode
              ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
              : hasProfile
              ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border border-zinc-800 bg-zinc-900 text-zinc-400'
          }`}
        >
          {hasProfile ? <CheckCircle2 className="h-3.5 w-3.5" /> : <span>1.</span>}
          <span>{hasProfile ? 'Profile Ready' : 'Step 1: Profile'}</span>
        </button>

        {[
          { id: 'tailor' as WorkspaceMode, label: 'Tailor Resume', icon: FileText },
          { id: 'docs-suite' as WorkspaceMode, label: 'Invoices & Docs', icon: Receipt },
          { id: 'ats' as WorkspaceMode, label: 'ATS Score', icon: Target },
          { id: 'interview' as WorkspaceMode, label: 'Interview', icon: Mic },
          { id: 'outreach' as WorkspaceMode, label: 'Outreach', icon: Send },
          { id: 'research' as WorkspaceMode, label: 'Deep Research', icon: Sparkles },
          { id: 'general' as WorkspaceMode, label: 'General Assistant', icon: Lightbulb },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveMode(tab.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              activeMode === tab.id
                ? tab.id === 'general'
                  ? 'bg-gradient-to-r from-emerald-600 to-cyan-500 text-white shadow'
                  : 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white shadow'
                : 'border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
            }`}
          >
            <tab.icon className="h-3.5 w-3.5" />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Mobile View Switcher */}
      <div className="grid shrink-0 grid-cols-2 border-b border-zinc-800 bg-zinc-900 p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('chat')}
          className={`rounded-lg py-1.5 text-xs font-bold ${
            mobilePane === 'chat' ? 'bg-violet-600 text-white' : 'text-zinc-400'
          }`}
        >
          💬 {isGeneralMode ? 'General Chat' : 'AI Copilot & Capture'}
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('canvas')}
          className={`rounded-lg py-1.5 text-xs font-bold ${
            mobilePane === 'canvas' ? 'bg-violet-600 text-white' : 'text-zinc-400'
          }`}
        >
          📝 Live Document & ATS
        </button>
      </div>

      {/* 3. Main Split Workspace */}
      <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
        {/* Left Column: Isolated Context + Bottom-Anchored Chat + Capture Bar */}
        <div
          className={`flex flex-col overflow-hidden border-r border-zinc-800 lg:col-span-6 ${
            mobilePane === 'canvas' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Top Context Header */}
          {isGeneralMode ? (
            <div className="shrink-0 border-b border-zinc-800 bg-zinc-900/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold text-emerald-300">
                    💡 General Knowledge Assistant (Isolated Chat — No Mixing)
                  </span>
                  <p className="text-[11px] text-zinc-400">
                    Dedicated chat for everyday questions, facts, math, writing &amp; problem-solving.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    updateCurrentThreadMessages([], 'general');
                    setAttachments([]);
                  }}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                >
                  + New General Chat
                </button>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {quickTaskButtons.general.map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    disabled={!!runningTasks[btn.id]}
                    onClick={() => executeAiTask(btn.id, btn.prompt, 'general')}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50"
                  >
                    {runningTasks[btn.id] && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>{btn.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="shrink-0 border-b border-zinc-800 bg-zinc-900/40 p-3">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Target Job / Client Brief {hasJob ? '(Active)' : '(Optional)'}
                </span>
                <div className="flex items-center gap-2">
                  {hasJob && (
                    <button
                      type="button"
                      onClick={() => setJobDescription('')}
                      className="text-[11px] font-semibold text-rose-400 hover:underline"
                    >
                      ✕ Clear
                    </button>
                  )}
                  {careerMessages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        updateCurrentThreadMessages([], 'career');
                        setAttachments([]);
                        setActiveSessionId(undefined);
                      }}
                      className="text-[11px] font-semibold text-rose-400 hover:underline"
                    >
                      🗑️ Clear Chat
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowJobBox(!showJobBox)}
                    className="text-[11px] font-semibold text-cyan-400 hover:underline"
                  >
                    {showJobBox ? 'Minimize' : 'Expand'}
                  </button>
                </div>
              </div>

              {showJobBox && (
                <textarea
                  rows={2}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste target job description or client brief here..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-base text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none sm:text-xs"
                />
              )}

              <div className="mt-2 flex flex-wrap gap-1.5">
                {quickTaskButtons[activeMode].map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    disabled={!!runningTasks[btn.id]}
                    onClick={() => executeAiTask(btn.id, btn.prompt, activeMode)}
                    className="inline-flex items-center gap-1 rounded-lg border border-violet-500/40 bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
                  >
    {runningTasks[btn.id] && <Loader2 className="h-3 w-3 animate-spin text-cyan-400" />}
                    <span>{btn.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Chat Thread (Anchored at Latest Message — Scroll Upwards for Old History) */}
          <div
            ref={chatScrollContainerRef}
            onScroll={handleChatScroll}
            className="flex-1 space-y-3 overflow-y-auto p-4"
          >
            {messages.length > 0 && (
              <div className="text-center text-[11px] font-medium text-zinc-500">
                ↑ Scroll up to view earlier messages
              </div>
            )}

            {messages.length === 0 && (
              <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-6 text-center">
                <p className="text-sm font-bold text-zinc-200">
                  {isGeneralMode
                    ? 'Ask any everyday question, upload a file/photo, or use your microphone below'
                    : 'Tap a quick button above, upload any document/photo, or type your command below'}
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  Your newest messages always stay anchored right here at the bottom.
                </p>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-2xl p-3.5 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'ml-8 bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                    : 'mr-4 border border-zinc-800 bg-zinc-900 text-zinc-200'
                }`}
              >
                <div className="whitespace-pre-wrap">{m.content}</div>
                <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-zinc-800/80 pt-2">
                  {m.role === 'assistant' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSpeakReply(m.content)}
                        className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-zinc-700"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>Listen</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDocumentText(m.content);
                          setMobilePane('canvas');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-violet-300 hover:bg-zinc-700"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit in Canvas →</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentThreadMessages((prev) => prev.filter((item) => item.id !== m.id))
                    }
                    className="ml-auto rounded-lg bg-zinc-800/80 px-2 py-1 text-[11px] font-semibold text-rose-400 hover:bg-rose-500/20"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}

            <div ref={messagesEndRef} />
          </div>

          {showJumpToLatest && (
            <div className="flex shrink-0 justify-center border-t border-zinc-800/60 bg-zinc-950 py-1.5">
              <button
                type="button"
                onClick={() => scrollToLatestMessage('smooth')}
                className="rounded-full bg-gradient-to-r from-violet-600 to-cyan-500 px-3.5 py-1 text-xs font-bold text-white shadow"
              >
                ↓ Jump to Latest Message
              </button>
            </div>
          )}

          {/* Staged Files / Media Banner */}
          {attachments.length > 0 && (
            <div className="shrink-0 border-t border-cyan-500/30 bg-cyan-950/20 px-3 py-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-bold text-cyan-300">
                  📄 Staged File(s) — Type your command below or tap a quick action:
                </span>
                <button
                  type="button"
                  onClick={() => setAttachments([])}
                  className="text-[11px] font-semibold text-rose-400 hover:underline"
                >
                  Clear All
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {attachments.map((att, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-zinc-900 px-2.5 py-1 text-xs text-cyan-200"
                  >
                    <span>
                      {att.type === 'audio'
                        ? '🎵'
                        : att.type === 'image'
                        ? '🖼️'
                        : att.type === 'link'
                        ? '🔗'
                        : '📄'}{' '}
                      {att.name}
                    </span>
                    {att.type === 'image' && (
                      <button
                        type="button"
                        onClick={() => {
                          setStudioInitialImage(`data:${att.mimeType};base64,${att.base64Data}`);
                          setShowImageStudio(true);
                        }}
                        className="rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-bold text-white"
                      >
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      className="font-bold text-zinc-400 hover:text-white"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Always-Visible Upload, Camera, Microphone & Send Bar */}
          <div className="shrink-0 border-t border-zinc-800 bg-zinc-950 p-3">
            <input
              ref={universalFileInputRef}
              type="file"
              multiple
              accept="*/*"
              onChange={handleUniversalFilesUpload}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleCameraPhotoCapture}
              className="hidden"
            />

            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={processingFiles}
                onClick={() => universalFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
              >
                <Upload className="h-3.5 w-3.5 text-emerald-400" />
                <span>{processingFiles ? 'Reading...' : 'Upload'}</span>
              </button>

              <button
                type="button"
                disabled={processingFiles}
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
              >
                <ImageIcon className="h-3.5 w-3.5 text-cyan-400" />
                <span>Camera</span>
              </button>

              <button
                type="button"
                onClick={handleToggleVoiceRecord}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  isRecording
                    ? 'animate-pulse bg-rose-600 text-white'
                    : 'border border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                }`}
              >
                {isRecording ? (
                  <Square className="h-3.5 w-3.5" />
                ) : (
                  <Mic className="h-3.5 w-3.5 text-rose-400" />
                )}
                <span>{isRecording ? 'Stop' : 'Microphone'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowLinkInput(!showLinkInput)}
                className="inline-flex items-center gap-1 rounded-lg border border-violet-500/40 bg-violet-500/15 px-2.5 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
              >
                <span>🔗 Link</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStudioInitialImage(null);
                  setShowImageStudio(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                <Wand2 className="h-3.5 w-3.5 text-violet-400" />
                <span>Image Studio</span>
              </button>
            </div>

            {showLinkInput && (
   <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-violet-500/40 bg-zinc-900 p-2">
                <input
                  type="url"
                  value={linkUrlInput}
                  onChange={(e) => setLinkUrlInput(e.target.value)}
                  placeholder="Paste any URL (https://...)..."
                  className="min-w-[180px] flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={fetchingLink || !linkUrlInput.trim()}
                  onClick={() => handleAttachWebLink(false)}
                  className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  {fetchingLink ? 'Reading...' : 'Attach'}
                </button>
                {!isGeneralMode && (
                  <button
                    type="button"
                    disabled={fetchingLink || !linkUrlInput.trim()}
                    onClick={() => handleAttachWebLink(true)}
                    className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                  >
                    Load as Job
                  </button>
                )}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                executeAiTask(isGeneralMode ? 'general-send' : 'chat-send');
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  attachments.length > 0
                    ? `Type your command for ${attachments[0].name}...`
                    : isGeneralMode
                    ? 'Ask any everyday question, or use Upload, Camera, or Microphone...'
                    : 'Type your message or document command...'
                }
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-base text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none sm:text-sm"
              />

              <button
                type="submit"
                disabled={
                  !!runningTasks[isGeneralMode ? 'general-send' : 'chat-send'] ||
                  (!inputText.trim() && attachments.length === 0)
                }
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 text-xs font-bold text-white shadow hover:opacity-95 disabled:opacity-40"
              >
                {runningTasks[isGeneralMode ? 'general-send' : 'chat-send'] ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Live Document Suite & ATS Canvas */}
        <div
          className={`flex flex-col overflow-hidden bg-zinc-950/60 lg:col-span-6 ${
            mobilePane === 'chat' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 bg-zinc-900/40 px-4 py-2">
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">
              Live Document Suite &amp; ATS Canvas
            </span>
            <button
              type="button"
              onClick={() => setShowSavedDrawer(!showSavedDrawer)}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              📂 Saved Vault ({vault.sessions.length})
            </button>
          </div>

          {showSavedDrawer && (
            <div className="max-h-48 shrink-0 overflow-y-auto border-b border-zinc-800 bg-zinc-900/90 p-3">
              <div className="mb-2 flex items-center justify-between text-xs font-bold text-zinc-300">
                <span>Saved Outputs in Your Encrypted Vault</span>
                <button
                  type="button"
                  onClick={() => setShowSavedDrawer(false)}
                  className="text-zinc-400 hover:text-white"
                >
                  Close ×
                </button>
              </div>
              {vault.sessions.length === 0 ? (
                <p className="text-xs text-zinc-500">No saved outputs yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {vault.sessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSessionId(s.id);
                          setActiveMode(s.mode);
                          setJobDescription(s.jobDescription);
                          setDocumentText(s.documentOutput);
                          updateCurrentThreadMessages(
                            s.messages,
                            s.mode === 'general' ? 'general' : 'career'
                          );
                          setShowSavedDrawer(false);
                        }}
                        className="flex-1 text-left font-semibold text-cyan-300 hover:underline"
                      >
                        {s.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => onVaultChange(deleteOutputFromVault(vault, s.id))}
                        className="ml-2 text-zinc-500 hover:text-rose-400"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3">
            {activeMode === 'ats' && atsData ? (
              <AtsScorecard
                data={atsData}
                onAutoFixMissingKeywords={(missing) => {
                  setActiveMode('tailor');
                  executeAiTask(
                    'ats-autofix',
                    `Rewrite my Master Profile resume bullets to naturally incorporate these missing ATS keywords: ${missing.join(', ')}`,
                    'tailor'
                  );
                }}
              />
            ) : (
              <DocumentEditorCanvas
                documentText={documentText}
                onChangeText={setDocumentText}
                onSpeakText={handleSpeakReply}
                onUseCredit={consumeCredit}
                onClearCanvas={() => {
                  setDocumentText('');
                  setAtsData(null);
                }}
                onSaveToVault={handleSaveCurrentOutput}
                onMoveToProfile={handleMoveToMasterProfile}
                selectedLanguage={selectedLanguage}
                userName={vault.fullName}
                userEmail={vault.email}
              />
            )}
          </div>
        </div>
      </div>

      {/* Modals */}
      {showProfileDrawer && (
        <MasterProfileDrawer
          vault={vault}
          onClose={() => setShowProfileDrawer(false)}
          onSaveVault={(updated) => {
            updateUserVault(updated);
            onVaultChange(updated);
          }}
          onUseCredit={consumeCredit}
          onDeleteAccount={onLockVault}
        />
      )}

      {showImageStudio && (
        <ImageStudioModal
          initialImageDataUrl={studioInitialImage}
          onClose={() => setShowImageStudio(false)}
          onUseCredit={consumeCredit}
        />
      )}

      {showUpgradeModal && (
        <UpgradeModal
          currentPlan={vault.plan}
          onClose={() => setShowUpgradeModal(false)}
          onSelectPlan={handleSelectPlan}
        />
      )}

      {showFounderDashboard && isFounderAccount && (
        <FounderDashboardModal
          vault={vault}
          onClose={() => setShowFounderDashboard(false)}
          onVaultChange={onVaultChange}
        />
      )}
    </div>
  );
}

 

 

 

 

 

 
