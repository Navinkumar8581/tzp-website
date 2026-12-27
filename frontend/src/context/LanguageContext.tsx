import React, { createContext, useContext, useEffect } from 'react';

export type Lang = 'en' | 'hi';

interface LanguageContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  toggleLang: () => void;
  t: (en: string, hi?: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: (en) => en,
});

/**
 * English-only mode across the entire site (preserving official brand name "Tech Zen पाठशाला (TZP)").
 */
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.lang = 'en';
    try {
      localStorage.removeItem('tzp_lang');
    } catch {
      // ignore storage errors
    }
  }, []);

  const noop = () => {};
  const t = (en: string) => en;

  return (
    <LanguageContext.Provider value={{ lang: 'en', setLang: noop, toggleLang: noop, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export const COURSE_DESCRIPTIONS_I18N: Record<string, { en: string; hi: string }> = {
  adca: {
    en: 'Comprehensive diploma covering fundamentals, MS Office, Tally with GST, DTP and internet skills.',
    hi: 'Comprehensive diploma covering fundamentals, MS Office, Tally with GST, DTP and internet skills.',
  },
  dca: {
    en: 'Strong foundation in basic computer operations, typing, MS Office and safe internet use.',
    hi: 'Strong foundation in basic computer operations, typing, MS Office and safe internet use.',
  },
  'tally-with-gst': {
    en: 'Practical accounting, voucher entries, inventory management and GST reporting fundamentals.',
    hi: 'Practical accounting, voucher entries, inventory management and GST reporting fundamentals.',
  },
  'ms-office': {
    en: 'Create clean documents, spreadsheets and presentations with Word, Excel and PowerPoint.',
    hi: 'Create clean documents, spreadsheets and presentations with Word, Excel and PowerPoint.',
  },
  'advanced-excel': {
    en: 'Formulas, data analysis, pivot tables, charts and spreadsheet automation skills.',
    hi: 'Formulas, data analysis, pivot tables, charts and spreadsheet automation skills.',
  },
  'computer-typing': {
    en: 'Build speed and accuracy in English and Hindi typing with proper finger technique.',
    hi: 'Build speed and accuracy in English and Hindi typing with proper finger technique.',
  },
  'web-designing': {
    en: 'Learn HTML, CSS, JavaScript and responsive modern website layout fundamentals.',
    hi: 'Learn HTML, CSS, JavaScript and responsive modern website layout fundamentals.',
  },
  'programming-c-cpp-java-python': {
    en: 'Logic building and strong coding fundamentals across C, C++, Java and Python.',
    hi: 'Logic building and strong coding fundamentals across C, C++, Java and Python.',
  },
  'artificial-intelligence-ai': {
    en: 'Understand modern AI tools, effective prompting, productivity workflows and safe usage.',
    hi: 'Understand modern AI tools, effective prompting, productivity workflows and safe usage.',
  },
};
