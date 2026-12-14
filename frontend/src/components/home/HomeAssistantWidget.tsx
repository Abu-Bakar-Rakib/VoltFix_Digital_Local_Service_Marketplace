import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Bot, X, Send, Sparkles, ArrowRight } from 'lucide-react';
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

export const HomeAssistantWidget: React.FC = () => {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: isBn
        ? 'হ্যালো! আমি VoltFix AI সহকারী। আপনার বাসা বা অফিসের যেকোনো মেরামত, রেট বা বুকিং সম্পর্কে জিজ্ঞাসা করুন।'
        : 'Hi! I am VoltFix AI Assistant. Ask me about services, pricing, urgent dispatch, or how to book a specialist.',
    },
  ]);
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
        <div className="mb-3 w-[340px] sm:w-[380px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[520px]">
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-slate-900 border border-white/30 flex items-center justify-center shadow-inner overflow-hidden">
                <svg viewBox="0 0 48 48" className="w-9 h-9" fill="none" aria-hidden="true">
                  <defs>
                    <linearGradient id="hdrMetal" x1="10" y1="8" x2="38" y2="38" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#F8FAFC" />
                      <stop offset="55%" stopColor="#CBD5E1" />
                      <stop offset="100%" stopColor="#64748B" />
                    </linearGradient>
                    <linearGradient id="hdrVisor" x1="14" y1="17" x2="34" y2="27" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#0F172A" />
                      <stop offset="100%" stopColor="#1E293B" />
                    </linearGradient>
                  </defs>
                  <line x1="24" y1="4" x2="24" y2="10" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="24" cy="4" r="2.6" fill="#38BDF8" />
                  <rect x="8" y="18" width="4" height="10" rx="2" fill="#475569" />
                  <rect x="36" y="18" width="4" height="10" rx="2" fill="#475569" />
                  <rect x="11" y="10" width="26" height="24" rx="9" fill="url(#hdrMetal)" stroke="#475569" strokeWidth="1.2" />
                  <rect x="14" y="15" width="20" height="11" rx="5.5" fill="url(#hdrVisor)" />
                  <ellipse cx="19.5" cy="20.5" rx="2.2" ry="2.8" fill="#38BDF8" />
                  <ellipse cx="28.5" cy="20.5" rx="2.2" ry="2.8" fill="#38BDF8" />
                  <circle cx="19" cy="19.5" r="0.8" fill="#E0F2FE" />
                  <circle cx="28" cy="19.5" r="0.8" fill="#E0F2FE" />
                  <path d="M19 29.5c2 1.6 8 1.6 10 0" stroke="#334155" strokeWidth="1.6" strokeLinecap="round" />
                  <path d="M14 36c0-2.5 4.5-4 10-4s10 1.5 10 4v4H14v-4z" fill="#475569" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold leading-tight">
                  {isBn ? 'VoltFix AI বট' : 'VoltFix AI Bot'}
                </p>
                <p className="text-[11px] text-amber-50 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  {isBn ? 'স্মার্ট এআই বট' : 'Smart AI Bot'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label={isBn ? 'চ্যাট বন্ধ করুন' : 'Close assistant'}
              className="p-1.5 rounded-lg hover:bg-white/20 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50 dark:bg-slate-950/60">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${msg.role === 'user'
                      ? 'bg-amber-500 text-white rounded-br-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-sm shadow-sm'
                    }`}
                >
                  {msg.text}
                </div>
                {msg.actions && msg.actions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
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
              <div className="flex items-start">
                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                  {isBn ? 'চিন্তা করছি...' : 'Thinking...'}
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap gap-1.5">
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

          <form
            onSubmit={handleSubmit}
            className="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isBn ? 'আপনার প্রশ্ন লিখুন...' : 'Ask VoltFix AI...'
              }
              className="flex-1 text-sm px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label={isBn ? 'পাঠান' : 'Send'}
              className="p-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white disabled:opacity-50 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label={isBn ? 'AI বট খুলুন' : 'Open AI Bot'}
        className="group relative flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-slate-900 dark:bg-slate-800 text-white border-2 border-amber-400/90 shadow-xl hover:shadow-amber-500/30 hover:scale-105 transition-all"
        className="group relative flex items-center gap-2 pl-1 pr-3 py-1 rounded-full bg-slate-900 dark:bg-slate-800 text-white border border-amber-400/90 shadow-lg hover:shadow-amber-500/30 hover:scale-105 transition-all"
      >
        <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-b from-slate-700 to-slate-950 border border-amber-400/60 shadow-inner">
          <svg viewBox="0 0 48 48" className="w-10 h-10" fill="none" aria-hidden="true">
            <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-b from-slate-700 to-slate-950 border border-amber-400/60 shadow-inner">
              <svg viewBox="0 0 48 48" className="w-7 h-7" fill="none" aria-hidden="true">
                <defs>
                  <linearGradient id="botMetal" x1="10" y1="8" x2="38" y2="38" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="55%" stopColor="#CBD5E1" />
                    <stop offset="100%" stopColor="#64748B" />
                  </linearGradient>
                  <linearGradient id="botVisor" x1="14" y1="17" x2="34" y2="27" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#020617" />
                    <stop offset="100%" stopColor="#1E293B" />
                  </linearGradient>
                </defs>
                <line x1="24" y1="4" x2="24" y2="10" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="24" cy="4" r="2.6" fill="#38BDF8" />
                <rect x="8" y="18" width="4" height="10" rx="2" fill="#F59E0B" />
                <rect x="36" y="18" width="4" height="10" rx="2" fill="#F59E0B" />
                <rect x="11" y="10" width="26" height="24" rx="9" fill="url(#botMetal)" stroke="#475569" strokeWidth="1.2" />
                <rect x="14" y="15" width="20" height="11" rx="5.5" fill="url(#botVisor)" />
                <ellipse cx="19.5" cy="20.5" rx="2.2" ry="2.8" fill="#38BDF8" />
                <ellipse cx="28.5" cy="20.5" rx="2.2" ry="2.8" fill="#38BDF8" />
                <circle cx="19" cy="19.5" r="0.8" fill="#E0F2FE" />
                <circle cx="28" cy="19.5" r="0.8" fill="#E0F2FE" />
                <path d="M19 29.5c2 1.6 8 1.6 10 0" stroke="#334155" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M14 36c0-2.5 4.5-4 10-4s10 1.5 10 4v4H14v-4z" fill="#F59E0B" />
              </svg>
              <span className="absolute top-0 right-0 h-3 w-3 rounded-full bg-emerald-400 border-2 border-slate-900 animate-pulse" />
            </span>
            <span className="text-sm font-semibold pr-0.5">
              <span className="text-xs font-semibold pr-0.5">
                {isBn ? 'AI বট' : 'AI Bot'}
              </span>
            </button>
          </div>
          );
};
