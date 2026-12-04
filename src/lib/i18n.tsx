"use client";

import { useStore } from "./store";

export const languages = [["en", "English"], ["hi", "हिन्दी"], ["es", "Español"]] as const;
export type Language = (typeof languages)[number][0];

/** Interface strings. Tool names and descriptions are in English for now. */
const strings = {
  home: ["Home", "होम", "Inicio"],
  recent: ["Recent", "हाल की", "Recientes"],
  favorites: ["Favorites", "पसंदीदा", "Favoritos"],
  tools: ["Tools", "टूल्स", "Herramientas"],
  contact: ["Contact", "संपर्क", "Contacto"],
  privacy: ["Privacy", "गोपनीयता", "Privacidad"],
  settings: ["Settings", "सेटिंग्स", "Ajustes"],
  search: ["Search tools", "टूल खोजें", "Buscar herramientas"],
  local: ["Local", "लोकल", "Local"],
  heroLead: ["Everything you need, in your", "ज़रूरत की हर चीज़, आपकी", "Todo lo que necesitas, en tu"],
  heroWords: ["pocket|browser|control", "पॉकेट में|ब्राउज़र में", "bolsillo|navegador"],
  heroText: [
    "PDFs, images, video, audio, data and text, handled on your own device. Your files are not uploaded.",
    "PDF, चित्र, वीडियो, ऑडियो, डेटा और टेक्स्ट, सब आपके अपने डिवाइस पर। आपकी फ़ाइलें अपलोड नहीं होतीं।",
    "PDF, imágenes, vídeo, audio, datos y texto, procesados en tu dispositivo. Tus archivos no se suben.",
  ],
  browse: ["Browse tools", "टूल देखें", "Ver herramientas"],
  drop: ["Drop anything", "कुछ भी डालें", "Suelta cualquier archivo"],
  dropHint: ["We work out what it is and suggest tools.", "हम पहचान कर सही टूल सुझाते हैं।", "Detectamos qué es y sugerimos herramientas."],
  choose: ["Choose file", "फ़ाइल चुनें", "Elegir archivo"],
  chooseMany: ["Choose files", "फ़ाइलें चुनें", "Elegir archivos"],
  dropNote: ["Drop, choose or paste. Files stay on this device.", "डालें, चुनें या पेस्ट करें। फ़ाइलें इसी डिवाइस पर रहती हैं।", "Suelta, elige o pega. Los archivos se quedan aquí."],
  quick: ["Quick picks", "त्वरित विकल्प", "Accesos rápidos"],
  recentFiles: ["Recent files", "हाल की फ़ाइलें", "Archivos recientes"],
  categories: ["Categories", "श्रेणियाँ", "Categorías"],
  uploads: ["Uploads", "अपलोड", "Subidas"],
  run: ["Run", "चलाएँ", "Ejecutar"],
  working: ["Working…", "काम जारी है…", "Procesando…"],
  download: ["Download", "डाउनलोड", "Descargar"],
  related: ["Related tools", "संबंधित टूल", "Herramientas relacionadas"],
  questions: ["Questions", "सवाल", "Preguntas"],
  support: ["Support Pocket", "Pocket को सहयोग दें", "Apoya Pocket"],
  upcoming: ["Upcoming", "जल्द आ रहा है", "Próximamente"],
  language: ["Language", "भाषा", "Idioma"],
  theme: ["Theme", "थीम", "Tema"],
} satisfies Record<string, [string, string, string]>;

export type Key = keyof typeof strings;

export function useT() {
  const { language } = useStore();
  const index = Math.max(0, languages.findIndex(([code]) => code === language));
  return (key: Key) => strings[key][index];
}

export function T({ k }: { k: Key }) {
  return <>{useT()(k)}</>;
}
