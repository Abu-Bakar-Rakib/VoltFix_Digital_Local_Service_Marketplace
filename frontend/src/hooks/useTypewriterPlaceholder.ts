import { useState, useEffect } from 'react';
import { Language } from '../i18n/translations';

const PROMPTS: Record<Language, string[]> = {
  bn: [
    'ইলেকট্রিশিয়ান খুঁজুন...',
    'এসি সার্ভিস ও রিফিল...',
    'প্লাম্বিং ও পাইপ মেরামত...',
    'ফ্রিজ ও ওয়াশার মেরামত...',
    'কাঠমিস্ত্রি সেবা...',
  ],
  en: [
    'Search electrician...',
    'Search AC service...',
    'Search plumbing...',
    'Search appliance fix...',
    'Search carpentry...',
  ],
};

/**
 * Cycles character-by-character through localized service search prompts
 * while the search input is unfocused and empty.
 */
export function useTypewriterPlaceholder(language: Language, isPaused: boolean): string {
  const [typedPlaceholder, setTypedPlaceholder] = useState('');

  useEffect(() => {
    const prompts = PROMPTS[language] || PROMPTS.en;
    if (isPaused) return;

    let promptIdx = 0;
    let charIdx = 0;
    let isDeleting = false;
    let timeoutId: ReturnType<typeof setTimeout>;

    const tick = () => {
      const current = prompts[promptIdx];
      if (!isDeleting) {
        charIdx += 1;
        setTypedPlaceholder(current.slice(0, charIdx));
        if (charIdx >= current.length) {
          isDeleting = true;
          timeoutId = setTimeout(tick, 1400);
          return;
        }
        timeoutId = setTimeout(tick, 55);
      } else {
        charIdx -= 1;
        setTypedPlaceholder(current.slice(0, Math.max(0, charIdx)));
        if (charIdx <= 0) {
          isDeleting = false;
          promptIdx = (promptIdx + 1) % prompts.length;
          timeoutId = setTimeout(tick, 300);
          return;
        }
        timeoutId = setTimeout(tick, 28);
      }
    };

    timeoutId = setTimeout(tick, 200);
    return () => clearTimeout(timeoutId);
  }, [language, isPaused]);

  return typedPlaceholder;
}
