import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { X, Send, Sparkles, ArrowRight, RotateCcw } from 'lucide-react';
import { api } from '../../services/api';
import { useLanguage } from '../../contexts/LanguageContext';

interface AssistantAction {
  label: string;
  to: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: AssistantAction[];
}

const STARTER_PROMPTS = {
  en: [
    'I need an urgent electrician',
    'How does pricing work?',
    'How can I pay?',
    'Join as a specialist',
  ],
  bn: [
    'জরুরি ইলেকট্রিশিয়ান দরকার',
    'সার্ভিস চার্জ কেমন?',
    'পেমেন্ট কীভাবে করব?',
    'কারিগর হিসেবে যোগ দেব',
  ],
};

const RobotAvatar: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 64 76" className={className} fill="none" aria-hidden="true">
    {/* Antenna */}
    <circle cx="32" cy="6" r="4.2" fill="currentColor" />
    <line x1="32" y1="9.5" x2="32" y2="15" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M24 16c2.2-2 13.8-2 16 0" fill="currentColor" />

    {/* Earpieces */}
    <rect x="6" y="25" width="7" height="12" rx="3.5" fill="currentColor" />
    <rect x="51" y="25" width="7" height="12" rx="3.5" fill="currentColor" />

    {/* Head */}
    <ellipse cx="32" cy="31" rx="21" ry="16" fill="currentColor" />

    {/* White Visor */}
    <rect x="17" y="24" width="30" height="14" rx="7" fill="#FFFFFF" />

    {/* Eyes */}
    <circle cx="25.5" cy="31" r="3" fill="#0F172A" />
    <circle cx="38.5" cy="31" r="3" fill="#0F172A" />

    {/* Floating Torso with AI */}
    <path
      d="M19 52c0-4 5.5-5.5 13-5.5s13 1.5 13 5.5c0 9-6.5 18-13 18s-13-9-13-18z"
      fill="currentColor"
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

export const HomeAssistantWidget: React.FC = () => {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const makeWelcome = (bn: boolean): ChatMessage => ({
    id: 'welcome',
    role: 'assistant',
    text: bn
      ? 'হ্যালো! আমি VoltFix AI সহকারী। আপনার বাসা বা অফিসের যেকোনো মেরামত, রেট বা বুকিং সম্পর্কে জিজ্ঞাসা করুন।'
      : 'Hi! I am VoltFix AI. Ask me about services, upfront pricing, urgent dispatch, or booking a specialist.',
  });

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([makeWelcome(isBn)]);
  const [suggestions, setSuggestions] = useState<string[]>(
    isBn ? STARTER_PROMPTS.bn : STARTER_PROMPTS.en
  );
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSuggestions(isBn ? STARTER_PROMPTS.bn : STARTER_PROMPTS.en);
  }, [isBn]);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, loading]);

  const handleReset = () => {
    setMessages([makeWelcome(isBn)]);
    setSuggestions(isBn ? STARTER_PROMPTS.bn : STARTER_PROMPTS.en);
  };

  const sendMessage = async (textToSend?: string) => {
    const text = (textToSend ?? input).trim();
    if (!text || loading) return;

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

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {isOpen && (
        <div className="mb-3 w-[340px] sm:w-[385px] rounded-3xl border border-slate-200/80 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-[0_20px_50px_rgba(15,23,42,0.25)] overflow-hidden flex flex-col max-h-[540px]">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-slate-900 via-slate-800 to-amber-600 text-white">
            <div className="flex items-center gap-2.5">
              <div className="relative w-10 h-10 rounded-full bg-slate-950 border border-amber-400/50 flex items-center justify-center shadow-inner">
                <RobotAvatar className="w-8 h-8" />
                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-400 border-2 border-slate-900" />
              </div>
              <div>
                <p className="text-sm font-semibold leading-tight tracking-tight">
                  {isBn ? 'VoltFix AI বট' : 'VoltFix AI'}
                </p>
                <p className="text-[11px] text-amber-200/90 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  {isBn ? 'তাৎক্ষণিক স্মার্ট সহায়তা' : 'Instant Smart Support'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleReset}
                title={isBn ? 'নতুন চ্যাট' : 'Reset chat'}
                aria-label={isBn ? 'নতুন চ্যাট' : 'Reset chat'}
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={isBn ? 'চ্যাট বন্ধ করুন' : 'Close assistant'}
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/80 dark:bg-slate-950/60">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div className={`flex items-end gap-2 max-w-[88%] ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  {msg.role === 'assistant' && (
                    <div className="w-6 h-6 rounded-full bg-slate-900 border border-amber-400/40 flex items-center justify-center shrink-0">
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
                    {msg.text}
                  </div>
                </div>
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
                <div className="w-6 h-6 rounded-full bg-slate-900 border border-amber-400/40 flex items-center justify-center shrink-0">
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

          {/* Suggestions */}
          <div className="px-3 py-2 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap gap-1.5">
            {suggestions.slice(0, 3).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void sendMessage(s)}
                disabled={loading}
                className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 hover:text-amber-800 dark:hover:text-amber-300 transition-colors disabled:opacity-50"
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
              className="flex-1 text-sm px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label={isBn ? 'পাঠান' : 'Send'}
              className="p-2.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white disabled:opacity-50 shadow-sm transition-all"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Launcher */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label={isBn ? 'AI বট খুলুন' : 'Open AI Bot'}
        className="group relative flex items-center gap-2 pl-1 pr-3.5 py-1 rounded-full bg-slate-900 dark:bg-slate-800 text-white border border-amber-400/80 shadow-[0_8px_25px_rgba(15,23,42,0.3)] hover:shadow-amber-500/25 hover:scale-105 transition-all"
      >
        <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-b from-slate-700 to-slate-950 border border-amber-400/60 shadow-inner">
          <RobotAvatar className="w-7 h-7" />
          <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 border-2 border-slate-900 animate-pulse" />
        </span>
        <span className="text-xs font-semibold tracking-wide">
          {isBn ? 'AI বট' : 'AI Bot'}
        </span>
      </button>
    </div>
  );
};
