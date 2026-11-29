import React, { useState } from 'react';
import { Language } from '../../i18n/translations';
import { useTypewriterPlaceholder } from '../../hooks/useTypewriterPlaceholder';

interface TypewriterSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  language: Language;
  fallbackPlaceholder: string;
  className?: string;
}

export const TypewriterSearchInput: React.FC<TypewriterSearchInputProps> = ({
  value,
  onChange,
  language,
  fallbackPlaceholder,
  className = '',
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const typedPlaceholder = useTypewriterPlaceholder(language, Boolean(value) || isFocused);

  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      placeholder={typedPlaceholder || fallbackPlaceholder}
      className={className}
    />
  );
};
