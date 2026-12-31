import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { X, Send, Sparkles, ArrowRight, RotateCcw, MapPin, FileText } from 'lucide-react';
import { api } from '../../services/api';
import { useLanguage } from '../../contexts/LanguageContext';
import { useAuth } from '../../contexts/AuthContext';

interface AssistantAction {
  label: string;
  to: string;
}

interface AssistantCard {
  type: 'specialist' | 'booking';
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  to: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: AssistantAction[];
  cards?: AssistantCard[];
}

type RoleKind = 'GUEST' | 'CUSTOMER' | 'SERVICE_PROVIDER';

const STARTER_PROMPTS: Record<RoleKind, { en: string[]; bn: string[] }> = {
  GUEST: {
    en: [
      'How much is AC repair in Mirpur?',
      'I need an urgent electrician',
      'How does pricing work?',
      'Join as a specialist',
    ],
    bn: [
      'মিরপুরে এসি ঠিক করতে কত লাগবে?',
      'জরুরি ইলেকট্রিশিয়ান দরকার',
      'পেমেন্ট কীভাবে করব?',
      'কারিগর হিসেবে যোগ দেব',
    ],
  },
  CUSTOMER: {
    en: [
      'Track my latest booking',
      'How can I pay?',
      'What is Start Work OTP?',
      'Urgent repair in Mirpur',
    ],
    bn: [
      'আমার সর্বশেষ বুকিংয়ের অবস্থা কী?',
      'পেমেন্ট কীভাবে করব?',
      'Start Work OTP কী?',
      'মিরপুরে জরুরি কারিগর দরকার',
    ],
  },
  SERVICE_PROVIDER: {
    en: [
      'How much can I withdraw today?',
      'Check my Cash Due status',
      'How do hourly invoices work?',
      'Why is my payout pending?',
    ],
    bn: [
      'আজকে কত টাকা উইথড্র করা যাবে?',
      'বকেয়া কমিশন ও গ্রেস সময় কত?',
      'ঘণ্টা হিসেবে ইনভয়েস কীভাবে দেব?',
      'উইথড্র কেন PENDING থাকে?',
    ],
  },
};

function resolveRoleKind(role?: string | null): RoleKind {
  if (!role) return 'GUEST';
  if (role === 'SERVICE_PROVIDER' || role === 'ELECTRICIAN') return 'SERVICE_PROVIDER';
  return 'CUSTOMER';
}

function makeWelcome(bn: boolean, roleKind: RoleKind): ChatMessage {
  if (roleKind === 'SERVICE_PROVIDER') {
    return {
      id: 'welcome',
      role: 'assistant',
      text: bn
        ? 'হ্যালো! আমি VoltFix Pro সহকারী। অনলাইন উইথড্র, বকেয়া কমিশন, গ্রেস সময় বা ঘণ্টা ভিত্তিক ইনভয়েস নিয়ে যেকোনো প্রশ্ন করুন।'
        : 'Hi! I am VoltFix Pro Assistant. Ask me about today’s withdrawable limit, Cash Due grace status, or billing & invoices.',
    };
  }
  if (roleKind === 'CUSTOMER') {
    return {
      id: 'welcome',
      role: 'assistant',
      text: bn
        ? 'হ্যালো! আমি VoltFix AI সহকারী। আপনার বর্তমান বুকিং ট্র্যাক, ইনভয়েস পেমেন্ট, বা নতুন কারিগর খুঁজতে সাহায্য করতে পারি।'
        : 'Hi! I am VoltFix AI. Ask me to check your latest booking, payment options, OTP rules, or find a verified specialist.',
    };
  }
  return {
    id: 'welcome',
    role: 'assistant',
    text: bn
      ? 'হ্যালো! আমি VoltFix AI সহকারী। আপনার বাসা বা অফিসের যেকোনো মেরামত, রেট বা বুকিং সম্পর্কে জিজ্ঞাসা করুন।'
      : 'Hi! I am VoltFix AI. Ask me about services, upfront pricing by area, urgent dispatch, or booking a specialist.',
  };
}

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <React.Fragment key={lineIdx}>
        {parts.map((part, idx) =>
          part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
            <strong key={idx} className="font-semibold">
              {part.slice(2, -2)}
            </strong>
          ) : (
            <React.Fragment key={idx}>{part}</React.Fragment>
          )
        )}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

const RobotAvatar: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 64 76" className={className} fill="none" aria-hidden="true">
    <circle cx="32" cy="6" r="4.2" fill="#F59E0B" />
    <line x1="32" y1="9.5" x2="32" y2="15" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M24 16c2.2-2 13.8-2 16 0" fill="#F59E0B" />
    <rect x="6" y="25" width="7" height="12" rx="3.5" fill="#F59E0B" />
    <rect x="51" y="25" width="7" height="12" rx="3.5" fill="#F59E0B" />
    <ellipse cx="32" cy="31" rx="21" ry="16" fill="#F59E0B" />
    <rect x="17" y="24" width="30" height="14" rx="7" fill="#FFFFFF" />
    <circle cx="25.5" cy="31" r="3" fill="#0F172A" />
    <circle cx="38.5" cy="31" r="3" fill="#0F172A" />
    <path
      d="M19 52c0-4 5.5-5.5 13-5.5s13 1.5 13 5.5c0 9-6.5 18-13 18s-13-9-13-18z"
      fill="#F59E0B"
    />
    <text
      x="32"
      y="61.5"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="11.5"
      fontWeight="800"
      fontFamily="system-ui, sans-serif"
      letterSpacing="0.5"
    >
      AI
    </text>
  </svg>
);

const POSITION_STORAGE_KEY = 'voltfix_assistant_pos_v1';
const DRAG_THRESHOLD_PX = 5;
const VIEWPORT_PADDING_PX = 8;

function clampDragOffset(
  candidate: { x: number; y: number },
  rect: DOMRect,
  currentOffset: { x: number; y: number },
  viewportW: number,
  viewportH: number,
  bottomMargin = VIEWPORT_PADDING_PX
): { x: number; y: number } {
  const baseLeft = rect.left - currentOffset.x;
  const baseRight = rect.right - currentOffset.x;
  const baseTop = rect.top - currentOffset.y;
  const baseBottom = rect.bottom - currentOffset.y;

  const rawMinX = VIEWPORT_PADDING_PX - baseLeft;
  const rawMaxX = (viewportW - VIEWPORT_PADDING_PX) - baseRight;
  const minX = Math.min(rawMinX, rawMaxX);
  const maxX = Math.max(rawMinX, rawMaxX);

  const rawMinY = VIEWPORT_PADDING_PX - baseTop;
  const rawMaxY = (viewportH - bottomMargin) - baseBottom;
  const minY = Math.min(rawMinY, rawMaxY);
  const maxY = Math.max(rawMinY, rawMaxY);

  return {
    x: Math.round(Math.max(minX, Math.min(maxX, candidate.x))),
    y: Math.round(Math.max(minY, Math.min(maxY, candidate.y))),
  };
}

export const HomeAssistantWidget: React.FC = () => {
  const { language } = useLanguage();
  const { user } = useAuth();
  const isBn = language === 'bn';
  const roleKind = resolveRoleKind(user?.role);
  const storageKey = `voltfix_assistant_v2_${user?.id || 'guest'}`;

  const loadStoredMessages = useCallback((): ChatMessage[] => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage read issues
    }
    return [makeWelcome(isBn, roleKind)];
  }, [storageKey, isBn, roleKind]);

  const [isOpen, setIsOpen] = useState(false);
  const [teaserStep, setTeaserStep] = useState<0 | 1 | 2>(0);
  const [teaserDismissed, setTeaserDismissed] = useState(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>(() => {
    try {
      const raw = sessionStorage.getItem(POSITION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          return { x: parsed.x, y: parsed.y };
        }
      }
    } catch {
      // Ignore storage read issues
    }
    return { x: 0, y: 0 };
  });
  const [isDragging, setIsDragging] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadStoredMessages());
  const [suggestions, setSuggestions] = useState<string[]>(
    isBn ? STARTER_PROMPTS[roleKind].bn : STARTER_PROMPTS[roleKind].en
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(dragOffset);
  const justDraggedRef = useRef(false);

  useEffect(() => {
    offsetRef.current = dragOffset;
    try {
      sessionStorage.setItem(POSITION_STORAGE_KEY, JSON.stringify(dragOffset));
    } catch {
      // Ignore storage write issues
    }
  }, [dragOffset]);

  // Keep open dialog / launcher cleanly inside viewport on open or resize (respecting MobileBottomBar)
  useEffect(() => {
    const syncBounds = () => {
      const el = containerRef.current;
      if (!el || typeof window === 'undefined') return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;
      const bottomMargin = window.innerWidth < 768 ? 76 : VIEWPORT_PADDING_PX;
      const clamped = clampDragOffset(
        offsetRef.current,
        rect,
        offsetRef.current,
        window.innerWidth,
        window.innerHeight,
        bottomMargin
      );
      if (clamped.x !== offsetRef.current.x || clamped.y !== offsetRef.current.y) {
        setDragOffset(clamped);
      }
    };
    const frame = requestAnimationFrame(syncBounds);
    window.addEventListener('resize', syncBounds);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', syncBounds);
    };
  }, [isOpen, teaserStep]);

  const beginDrag = (
    startX: number,
    startY: number,
    kind: 'mouse' | 'touch',
    target: EventTarget | null,
    ignoreChildButtons = false
  ) => {
    if (ignoreChildButtons && target instanceof HTMLElement && target.closest('button')) return;

    const el = containerRef.current;
    if (!el) return;
    const origin = offsetRef.current;
    const startRect = el.getBoundingClientRect();
    let moved = false;

    const applyMove = (clientX: number, clientY: number) => {
      const dx = clientX - startX;
      const dy = clientY - startY;
      if (!moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
        moved = true;
        justDraggedRef.current = true;
        setIsDragging(true);
      }
      if (moved) {
        const bottomMargin = window.innerWidth < 768 ? 76 : VIEWPORT_PADDING_PX;
        const clamped = clampDragOffset(
          { x: origin.x + dx, y: origin.y + dy },
          startRect,
          origin,
          window.innerWidth,
          window.innerHeight,
          bottomMargin
        );
        setDragOffset(clamped);
      }
    };

    const onMouseMove = (ev: MouseEvent) => applyMove(ev.clientX, ev.clientY);
    const onTouchMove = (ev: TouchEvent) => {
      const t = ev.touches[0];
      if (t) applyMove(t.clientX, t.clientY);
    };

    const cleanup = () => {
      if (kind === 'mouse') {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', cleanup);
      } else {
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', cleanup);
        window.removeEventListener('touchcancel', cleanup);
      }
      setIsDragging(false);
      if (moved) {
        setTimeout(() => {
          justDraggedRef.current = false;
        }, 0);
      }
    };

    if (kind === 'mouse') {
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', cleanup);
    } else {
      window.addEventListener('touchmove', onTouchMove, { passive: true });
      window.addEventListener('touchend', cleanup);
      window.addEventListener('touchcancel', cleanup);
    }
  };

  const handleMouseDragStart = (e: React.MouseEvent<HTMLElement>, ignoreChildButtons = false) => {
    if (e.button !== 0) return;
    beginDrag(e.clientX, e.clientY, 'mouse', e.target, ignoreChildButtons);
  };

  const handleTouchDragStart = (e: React.TouchEvent<HTMLElement>, ignoreChildButtons = false) => {
    const t = e.touches[0];
    if (!t) return;
    beginDrag(t.clientX, t.clientY, 'touch', e.target, ignoreChildButtons);
  };

  useEffect(() => {
    setMessages(loadStoredMessages());
  }, [storageKey, loadStoredMessages]);

  useEffect(() => {
    setSuggestions(isBn ? STARTER_PROMPTS[roleKind].bn : STARTER_PROMPTS[roleKind].en);
  }, [isBn, roleKind]);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-20)));
    } catch {
      // Ignore storage write issues
    }
  }, [messages, storageKey]);

  useEffect(() => {
    const timers: Array<ReturnType<typeof setTimeout>> = [
      setTimeout(() => setTeaserStep(1), 500),
      setTimeout(() => setTeaserStep(0), 3500),
      setTimeout(() => setTeaserStep(2), 4200),
      setTimeout(() => setTeaserStep(0), 8200),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView?.({ behavior: 'smooth' });
    }
  }, [messages, isOpen, loading]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const handleReset = () => {
    const fresh = [makeWelcome(isBn, roleKind)];
    setMessages(fresh);
    setSuggestions(isBn ? STARTER_PROMPTS[roleKind].bn : STARTER_PROMPTS[roleKind].en);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // Ignore storage issues
    }
  };

  const sendMessage = async (textToSend?: string) => {
    const text = (textToSend ?? input).trim();
    if (!text || loading) return;

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput('');
    setLoading(true);

    try {
      const res = await api.post('/chat/assistant', {
        message: text,
        language,
        history: historyPayload,
      });
      const data = res.data?.data || {};
      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text:
          data.reply ||
          (isBn
            ? 'দুঃখিত, এই মুহূর্তে উত্তর দিতে পারছি না।'
            : 'Sorry, I could not generate a response right now.'),
        actions: Array.isArray(data.actions) ? data.actions : undefined,
        cards: Array.isArray(data.cards) ? data.cards : undefined,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
        setSuggestions(data.suggestions);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: isBn
            ? 'সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'Connection issue. Please try again in a moment.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage();
  };

  const titleLabel =
    roleKind === 'SERVICE_PROVIDER'
      ? (isBn ? 'VoltFix প্রো সহকারী' : 'VoltFix Pro AI')
      : (isBn ? 'VoltFix AI বট' : 'VoltFix AI');

  const teaserText =
    teaserStep === 1
      ? (isBn ? 'VoltFix-এ স্বাগতম!' : 'Welcome to VoltFix!')
      : teaserStep === 2
      ? (isBn ? 'আমি আপনাকে কীভাবে সাহায্য করতে পারি?' : 'How can I assist you?')
      : '';
  const showTeaser = !isOpen && !teaserDismissed && teaserStep !== 0 && Boolean(teaserText);

  return (
    <div
      ref={containerRef}
      data-testid="assistant-widget-root"
      style={{ transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)` }}
      className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-5 right-3 sm:right-5 z-50 flex flex-col items-end max-w-[calc(100vw-1.5rem)] ${isDragging ? 'select-none' : ''}`}
    >
      {showTeaser && (
        <div
          data-testid="assistant-teaser-bubble"
          role="status"
          onClick={() => {
            setTeaserDismissed(true);
            setIsOpen(true);
          }}
          className="relative mb-2.5 max-w-[min(260px,calc(100vw-5rem))] rounded-2xl rounded-br-sm border border-amber-300/90 dark:border-amber-500/40 bg-white dark:bg-slate-900 px-3.5 py-2.5 pr-8 shadow-[0_12px_30px_rgba(15,23,42,0.18)] cursor-pointer hover:border-amber-400 transition-all duration-300"
        >
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-amber-500 shrink-0 animate-pulse" />
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug">
              {teaserText}
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setTeaserDismissed(true);
            }}
            aria-label={isBn ? 'বার্তা বন্ধ করুন' : 'Dismiss greeting'}
            className="absolute top-1.5 right-1.5 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <span
            aria-hidden="true"
            className="absolute -bottom-1.5 right-5 w-3 h-3 rotate-45 bg-white dark:bg-slate-900 border-r border-b border-amber-300/90 dark:border-amber-500/40"
          />
        </div>
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-label={titleLabel}
          className="mb-2.5 sm:mb-3 w-[calc(100vw-1.5rem)] sm:w-[385px] max-w-[385px] rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-[0_20px_50px_rgba(15,23,42,0.25)] overflow-hidden flex flex-col max-h-[min(480px,calc(100dvh-7.5rem))] sm:max-h-[min(540px,calc(100vh-8rem))]"
        >
          {/* Header (drag handle) */}
          <div
            onMouseDown={(e) => handleMouseDragStart(e, true)}
            onTouchStart={(e) => handleTouchDragStart(e, true)}
            title={isBn ? 'টেনে সরান' : 'Drag to move'}
            className={`flex items-center justify-between px-3.5 sm:px-4 py-2.5 sm:py-3 bg-gradient-to-r from-slate-900 via-slate-800 to-amber-600 text-white select-none touch-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          >
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <div className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white border border-amber-400/70 flex items-center justify-center shadow-inner shrink-0">
                <RobotAvatar className="w-7 h-7 sm:w-8 sm:h-8" />
                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-400 border-2 border-slate-900" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight tracking-tight truncate">{titleLabel}</p>
                <p className="text-[11px] text-amber-200/90 flex items-center gap-1 truncate">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span className="truncate">{isBn ? 'লাইভ ডেটা ও স্মার্ট সহায়তা' : 'Live Context & Smart Support'}</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleReset}
                title={isBn ? 'নতুন চ্যাট' : 'Reset chat'}
                aria-label={isBn ? 'নতুন চ্যাট' : 'Reset chat'}
                className="p-2 sm:p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={isBn ? 'চ্যাট বন্ধ করুন' : 'Close assistant'}
                className="p-2 sm:p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-3.5 space-y-3 bg-slate-50/80 dark:bg-slate-950/60">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div className={`flex items-end gap-2 max-w-[88%] ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  {msg.role === 'assistant' && (
                    <div className="w-6 h-6 rounded-full bg-white border border-amber-400/60 flex items-center justify-center shrink-0">
                      <RobotAvatar className="w-5 h-5" />
                    </div>
                  )}
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-gradient-to-br from-amber-500 to-orange-500 text-white rounded-br-sm shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 rounded-bl-sm shadow-sm'
                    }`}
                  >
                    {renderFormattedText(msg.text)}
                  </div>
                </div>

                {/* Structured Preview Cards */}
                {msg.cards && msg.cards.length > 0 && (
                  <div className="mt-2 ml-8 space-y-1.5 w-[calc(100%-2.25rem)] max-w-[290px]">
                    {msg.cards.map((card) => (
                      <Link
                        key={card.type + card.id}
                        to={card.to}
                        onClick={() => setIsOpen(false)}
                        className="block rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800/90 hover:border-amber-400 dark:hover:border-amber-500/70 px-3 py-2 shadow-xs transition-all group"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-amber-600 dark:group-hover:text-amber-400">
                              {card.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate mt-0.5">
                              {card.type === 'booking' ? (
                                <FileText className="w-3 h-3 shrink-0 text-amber-500" />
                              ) : (
                                <MapPin className="w-3 h-3 shrink-0 text-amber-500" />
                              )}
                              <span className="truncate">{card.subtitle}</span>
                            </p>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-500 shrink-0 mt-0.5" />
                        </div>
                        <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 mt-1">
                          {card.meta}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}

                {msg.actions && msg.actions.length > 0 && (
                  <div className="mt-2 ml-8 flex flex-wrap gap-1.5">
                    {msg.actions.map((act) => (
                      <Link
                        key={act.to + act.label}
                        to={act.to}
                        onClick={() => setIsOpen(false)}
                        className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors"
                      >
                        {act.label}
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-end gap-2">
                <div className="w-6 h-6 rounded-full bg-white border border-amber-400/60 flex items-center justify-center shrink-0">
                  <RobotAvatar className="w-5 h-5" />
                </div>
                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl rounded-bl-sm px-3.5 py-2.5 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-bounce" />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Suggestions (horizontal scroll on mobile, wrap on desktop) */}
          <div className="px-3 py-2 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-nowrap sm:flex-wrap overflow-x-auto gap-1.5">
            {suggestions.slice(0, 3).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void sendMessage(s)}
                disabled={loading}
                className="shrink-0 text-[11px] px-2.5 py-1.5 sm:py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 hover:text-amber-800 dark:hover:text-amber-300 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {s}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="p-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isBn ? 'আপনার প্রশ্ন লিখুন...' : 'Ask VoltFix AI...'}
              className="flex-1 min-w-0 text-base sm:text-sm px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label={isBn ? 'পাঠান' : 'Send'}
              className="p-2.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white disabled:opacity-50 shadow-sm transition-all cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Launcher (click to toggle, drag to move) */}
      <button
        type="button"
        onMouseDown={(e) => handleMouseDragStart(e, false)}
        onTouchStart={(e) => handleTouchDragStart(e, false)}
        onClick={() => {
          if (justDraggedRef.current) {
            justDraggedRef.current = false;
            return;
          }
          setTeaserDismissed(true);
          setIsOpen((v) => !v);
        }}
        title={isBn ? 'খুলতে ক্লিক করুন বা টেনে সরান' : 'Click to chat or drag to move'}
        aria-label={isBn ? 'AI বট খুলুন' : 'Open AI Bot'}
        className={`group relative flex flex-col items-center justify-center w-16 h-[72px] bg-transparent hover:scale-110 transition-transform touch-none select-none ${isDragging ? 'cursor-grabbing scale-105' : 'cursor-grab'}`}
      >
        <div
          data-testid="assistant-floating-avatar"
          className={`relative flex items-center justify-center drop-shadow-[0_6px_14px_rgba(245,158,11,0.35)] ${!isDragging && !isOpen ? 'animate-assistant-float' : ''}`}
        >
          <RobotAvatar className="w-12 h-14" />
          <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 border-2 border-white dark:border-slate-900 animate-pulse" />
        </div>
        <span
          aria-hidden="true"
          className={`mt-0.5 h-1.5 w-8 rounded-full bg-slate-900/25 dark:bg-amber-400/25 blur-[1.5px] ${!isDragging && !isOpen ? 'animate-assistant-shadow' : 'opacity-25'}`}
        />
      </button>
    </div>
  );
};

export const SystemAssistantWidget = HomeAssistantWidget;
