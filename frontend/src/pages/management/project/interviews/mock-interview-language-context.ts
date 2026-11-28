import { createContext, useContext } from "react";

export type MockInterviewLanguage = "en" | "vi";

type TranslationValues = Record<string, string | number>;
export type MockInterviewTranslator = (english: string, values?: TranslationValues) => string;

export type MockInterviewLanguageContextValue = {
  language: MockInterviewLanguage;
  setLanguage: (language: MockInterviewLanguage) => void;
  t: MockInterviewTranslator;
};

export const MockInterviewLanguageContext =
  createContext<MockInterviewLanguageContextValue | null>(null);

export function useMockInterviewLanguage() {
  const context = useContext(MockInterviewLanguageContext);
  if (!context) {
    throw new Error("MockInterviewLanguageProvider is required.");
  }
  return context;
}
