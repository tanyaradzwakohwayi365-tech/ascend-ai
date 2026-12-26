
'use client';

import React, { useRef, useState } from 'react';
import {
  FileUp,
  Sparkles,
  Volume2,
  Copy,
  Check,
  Download,
  Undo2,
  Redo2,
  Heading1,
  List,
  Loader2,
  Trash2,
  FileText,
  Wand2,
  Receipt,
  Mail,
  Share2,
  Save,
  ArrowUpCircle,
  Calculator,
  Globe,
  Table,
  PenTool,
} from 'lucide-react';

interface DocumentEditorCanvasProps {
  documentText: string;
  onChangeText: (nextText: string) => void;
  onSpeakText: (text: string) => void;
  onUseCredit: () => boolean;
  onClearCanvas: () => void;
  onSaveToVault: () => void;
  onMoveToProfile: () => void;
  selectedLanguage: string;
  userName?: string;
  userEmail?: string;
}

export default function DocumentEditorCanvas({
  documentText,
  onChangeText,
  onSpeakText,
  onUseCredit,
  onClearCanvas,
  onSaveToVault,
  onMoveToProfile,
  selectedLanguage,
  userName = '',
  userEmail = '',
}: DocumentEditorCanvasProps) {
  const [history, setHistory] = useState<string[]>([documentText]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const docUploadRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const pushTextUpdate = (next: string) => {
    onChangeText(next);
    const sliced = history.slice(0, historyIndex + 1);
    setHistory([...sliced, next]);
    setHistoryIndex(sliced.length);
  };

  const handleUndo = () => {
    if (historyIndex <= 0) return;
    const prevIdx = historyIndex - 1;
    setHistoryIndex(prevIdx);
    onChangeText(history[prevIdx]);
  };

  const handleRedo = () => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    onChangeText(history[nextIdx]);
  };

  const handleLoadDocumentFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    const isBinaryDoc =
      file.type === 'application/pdf' ||
      lower.endsWith('.pdf') ||
      lower.endsWith('.doc') ||
      lower.endsWith('.docx');

    if (isBinaryDoc) {
      if (!onUseCredit()) return;
      setActiveAction('reading-file');
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const dataUrl = reader.result as string;
          const base64Data = dataUrl.split(',')[1];
          const res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              engineId: 'docs-suite',
              singleInput:
                'Extract and transcribe the complete text, tables, and structure of this uploaded document cleanly in Markdown so I can edit it directly.',
              attachments: [
                {
                  type: 'document',
                  mimeType: file.type || 'application/pdf',
                  base64Data,
                  name: file.name,
                },
              ],
              preferredLanguage: selectedLanguage,
              stream: false,
            }),
          });
          const data = await res.json();
          if (res.ok && data.text) {
            pushTextUpdate(data.text);
          }
        } finally {
          setActiveAction(null);
        }
      };
      reader.readAsDataURL(file);
    } else {
      const textContent = await file.text();
      pushTextUpdate(textContent);
    }
    e.target.value = '';
  };

  const runDocumentAiAction = async (
    actionKey: string,
    promptInstruction: string,
    requiresExistingText = true
  ) => {
    if (requiresExistingText && !documentText.trim()) return;
    if (activeAction) return;
    if (!onUseCredit()) return;

    setActiveAction(actionKey);
    try {
      const fullPrompt = requiresExistingText
        ? `${promptInstruction}\n\nOutput ONLY the complete updated document in clean Markdown with zero conversational filler:\n\n--- DOCUMENT ---\n${documentText}`
        : promptInstruction;

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engineId: 'docs-suite',
          singleInput: fullPrompt,
          preferredLanguage: selectedLanguage,
          stream: false,
        }),
      });
      const data = await res.json();
      if (res.ok && data.text) {
        pushTextUpdate(data.text);
      }
    } finally {
      setActiveAction(null);
    }
  };

  const insertAtCursor = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      pushTextUpdate(`${documentText}\n${snippet}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const updated = documentText.slice(0, start) + snippet + documentText.slice(end);
    pushTextUpdate(updated);
  };

  const handleExportDocument = (format: 'pdf' | 'doc' | 'md' | 'txt') => {
    if (!documentText.trim()) return;

    if (format === 'pdf') {
      const printWin = window.open('', '_blank');
      if (!printWin) return;
      printWin.document.write(`
        <html>
          <head><title>AscendAI Document</title>
          <style>body{font-family:system-ui,-apple-system,sans-serif;line-height:1.65;padding:44px;color:#111;max-width:820px;margin:auto;white-space:pre-wrap;}</style>
          </head>
          <body>${documentText.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</body>
        </html>
      `);
      printWin.document.close();
      printWin.focus();
      printWin.print();
      return;
    }

    const mimeMap = {
      doc: 'application/msword',
      md: 'text/markdown',
      txt: 'text/plain',
    };
    const blob = new Blob([documentText], { type: mimeMap[format] });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AscendAI-Document-${Date.now()}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShareOrEmail = async (mode: 'share' | 'email') => {
    if (!documentText.trim()) return;
    if (mode === 'share' && navigator.share) {
      try {
        await navigator.share({
          title: 'AscendAI Document',
          text: documentText,
        });
        return;
      } catch {
        // Fallback to email
      }
    }
    const firstLine =
      documentText.split('\n')[0]?.replace(/[#*]/g, '').trim() || 'AscendAI Document';
    window.open(
      `mailto:?subject=${encodeURIComponent(firstLine)}&body=${encodeURIComponent(documentText)}`,
      '_blank'
    );
  };

  const wordCount = documentText.trim() ? documentText.trim().split(/\s+/).length : 0;

  return (
    <div className="flex h-full flex-col gap-2">
      {/* Row 1: Document Creation & Import */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/90 p-2">
        <input
          ref={docUploadRef}
          type="file"
          accept=".pdf,.txt,.md,.csv,.doc,.docx,application/pdf,text/plain"
          onChange={handleLoadDocumentFile}
          className="hidden"
        />
        <button
          type="button"
          disabled={!!activeAction}
          onClick={() => docUploadRef.current?.click()}
          className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
        >
          {activeAction === 'reading-file' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FileUp className="h-3.5 w-3.5" />
          )}
          <span>Read File/PDF</span>
        </button>

        <button
          type="button"
          disabled={!!activeAction}
          onClick={() =>
            runDocumentAiAction(
              'new-invoice',
              `Generate a clean, itemized professional Invoice template from ${userName || 'Sender'} (${userEmail || 'sender@email.com'}). Include Invoice #, Date, Due Date, Client placeholder, Markdown itemized table (Item, Qty, Rate, Total), Subtotal, VAT/Tax, Grand Total, and Payment Terms.`,
              false
            )
          }
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
        >
          {activeAction === 'new-invoice' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Receipt className="h-3.5 w-3.5" />
          )}
          <span>New Invoice</span>
        </button>

        <button
          type="button"
          disabled={!!activeAction}
          onClick={() =>
            runDocumentAiAction(
              'new-cover',
              `Write a complete, persuasive Cover Letter for ${userName || 'the candidate'} tailored to my Master Profile and Target Job Description.`,
              false
            )
          }
          className="inline-flex items-center gap-1 rounded-lg border border-violet-500/40 bg-violet-500/15 px-2.5 py-1.5 text-xs font-bold text-violet-200 hover:bg-violet-500/25 disabled:opacity-40"
        >
          {activeAction === 'new-cover' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FileText className="h-3.5 w-3.5" />
          )}
          <span>New Cover Letter</span>
        </button>

        <button
          type="button"
          disabled={!!activeAction}
          onClick={() =>
            runDocumentAiAction(
              'new-email',
              `Draft a clear, polished professional business or client email from ${userName || 'Sender'} with Subject Line, concise body, bulleted key points, and call to action.`,
              false
            )
          }
 className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
        >
          {activeAction === 'new-email' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Mail className="h-3.5 w-3.5" />
          )}
          <span>New Email</span>
        </button>
      </div>

      {/* Row 2: AI Edit, Invoice Calculator & Formatting */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-2">
        <button
          type="button"
          disabled={!documentText.trim() || !!activeAction}
          onClick={() =>
            runDocumentAiAction(
              'ai-polish',
              'Polish the grammar, formatting, clarity, and executive professionalism of this document while keeping all numbers and facts accurate.'
            )
          }
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
        >
          {activeAction === 'ai-polish' ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Sparkles className="h-3 w-3 text-cyan-400" />
          )}
          <span>AI Polish</span>
        </button>

        <button
          type="button"
          disabled={!documentText.trim() || !!activeAction}
          onClick={() =>
            runDocumentAiAction(
              'calc-invoice',
              'Recalculate and verify every line-item quantity × unit price, Subtotal, VAT/Tax, and Grand Total in this invoice or quote accurately.'
            )
          }
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-zinc-800 disabled:opacity-40"
        >
          {activeAction === 'calc-invoice' ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Calculator className="h-3 w-3" />
          )}
          <span>Calc Totals</span>
        </button>

        <button
          type="button"
          disabled={!documentText.trim() || !!activeAction}
          onClick={() =>
            runDocumentAiAction(
              'shorten',
              'Make this document 30% more concise and impactful without removing key facts, dates, or figures.'
            )
          }
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
        >
          {activeAction === 'shorten' ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Wand2 className="h-3 w-3 text-violet-400" />
          )}
          <span>Shorten</span>
        </button>

        <button
          type="button"
          disabled={!documentText.trim() || !!activeAction}
          onClick={() =>
            runDocumentAiAction(
              'translate',
              `Translate this entire document accurately into ${
                selectedLanguage === 'Auto-Detect' ? 'professional English' : selectedLanguage
              } while preserving all Markdown tables and formatting.`
            )
          }
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-semibold text-cyan-300 hover:bg-zinc-800 disabled:opacity-40"
        >
          {activeAction === 'translate' ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Globe className="h-3 w-3" />
          )}
          <span>Translate</span>
        </button>

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => insertAtCursor('\n## ')}
            className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:text-white"
            title="Insert Heading"
          >
            <Heading1 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertAtCursor('\n• ')}
            className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:text-white"
            title="Insert Bullet"
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              insertAtCursor(
                '\n| Item / Description | Qty | Price | Total |\n| :--- | :---: | :---: | :---: |\n| Service Item | 1 | 0.00 | 0.00 |\n'
              )
            }
            className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:text-white"
            title="Insert Table"
          >
            <Table className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              insertAtCursor(
                `\n\nSincerely,\n${userName || 'Authorized Signatory'}\n${userEmail || ''}\nDate: ${new Date().toLocaleDateString()}`
              )
            }
            className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:text-white"
            title="Insert Signature"
          >
            <PenTool className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={historyIndex <= 0}
            onClick={handleUndo}
            className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:text-white disabled:opacity-30"
            title="Undo"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={historyIndex >= history.length - 1}
            onClick={handleRedo}
            className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:text-white disabled:opacity-30"
            title="Redo"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Editable Document Sheet */}
      <textarea
        ref={textareaRef}
        value={documentText}
        onChange={(e) => onChangeText(e.target.value)}
        placeholder="Click 'New Invoice', 'New Cover Letter', 'New Email', or 'Read File/PDF' above—or edit any document directly here..."
        className="min-h-[260px] w-full flex-1 resize-none rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 font-sans text-base leading-relaxed text-zinc-100 placeholder-zinc-500 focus:border-cyan-500 focus:outline-none sm:text-sm"
      />

      {/* Row 3: Save, Move, Share, Email, Listen & Export */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs">
        <span className="text-[11px] text-zinc-400">
          {wordCount} words • {documentText.length} chars
        </span>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!documentText.trim()}
            onClick={onSaveToVault}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 font-bold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
          <button
            type="button"
            disabled={!documentText.trim()}
            onClick={onMoveToProfile}
            className="inline-flex items-center gap-1 rounded-lg border border-violet-500/40 bg-violet-500/15 px-2.5 py-1.5 font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-40"
          >
            <ArrowUpCircle className="h-3.5 w-3.5" />
            <span>Move to Profile</span>
          </button>
          <button
            type="button"
            disabled={!documentText.trim()}
            onClick={() => onSpeakText(documentText)}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-semibold text-cyan-300 hover:bg-zinc-800 disabled:opacity-40"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Listen</span>
          </button>
          <button
            type="button"
            disabled={!documentText.trim()}
            onClick={() => {
              navigator.clipboard.writeText(documentText);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            disabled={!documentText.trim()}
            onClick={() => handleShareOrEmail('email')}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-semibold text-amber-300 hover:bg-zinc-800 disabled:opacity-40"
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Email</span>
          </button>
          <button
            type="button"
            disabled={!documentText.trim()}
            onClick={() => handleShareOrEmail('share')}
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1.5 font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40"
          >
            <Share2 className="h-3.5 w-3.5" />
  <span>Share</span>
          </button>
          <button
            type="button"
            disabled={!documentText.trim()}
            onClick={() => handleExportDocument('pdf')}
            className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-500 px-2.5 py-1.5 font-bold text-white disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            disabled={!documentText.trim()}
            onClick={() => handleExportDocument('doc')}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
          >
            .DOC
          </button>
          <button
            type="button"
            disabled={!documentText.trim()}
            onClick={() => handleExportDocument('md')}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
          >
            .MD
          </button>
          <button
            type="button"
            disabled={!documentText.trim()}
            onClick={() => handleExportDocument('txt')}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
          >
            .TXT
          </button>
          <button
            type="button"
            disabled={!documentText.trim()}
            onClick={onClearCanvas}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete</span>
          </button>
        </div>
      </div>
    </div>
  );
}

 

 

 
