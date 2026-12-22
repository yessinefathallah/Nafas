export const languages = { fr: "ltr", en: "ltr", ar: "rtl" } as const;
export function setLanguage(language: keyof typeof languages) {
  document.documentElement.lang = language;
  document.documentElement.dir = languages[language];
}
