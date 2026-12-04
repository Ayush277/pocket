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
  menu: ["All tools", "सभी टूल", "Todo"],
  close: ["Close", "बंद करें", "Cerrar"],
  openSource: ["Open source", "ओपन सोर्स", "Código abierto"],
  contribute: ["Contribute", "योगदान करें", "Colaborar"],
  openText: [
    "Pocket is free and open to everyone. Use it, fork it, send ideas. Pull requests are merged only when they enhance Pocket.",
    "Pocket मुफ़्त है और सबके लिए खुला है। इस्तेमाल करें, फ़ोर्क करें, सुझाव भेजें। पुल रिक्वेस्ट तभी मर्ज होती है जब वह Pocket को बेहतर बनाए।",
    "Pocket es gratis y abierto a todos. Úsalo, haz un fork, envía ideas. Solo se aceptan pull requests que mejoren Pocket.",
  ],
  how: ["How it works", "यह कैसे काम करता है", "Cómo funciona"],
  how1: ["Pick a tool", "टूल चुनें", "Elige una herramienta"],
  how2: ["Add your file", "अपनी फ़ाइल जोड़ें", "Añade tu archivo"],
  how3: ["Save the result", "नतीजा सहेजें", "Guarda el resultado"],
  how1Text: ["Search, or tap a category.", "खोजें, या कोई श्रेणी दबाएँ।", "Busca o toca una categoría."],
  how2Text: ["It stays on your device.", "वह आपके डिवाइस पर ही रहती है।", "Se queda en tu dispositivo."],
  how3Text: ["Download or copy it.", "डाउनलोड या कॉपी करें।", "Descárgalo o cópialo."],
  stepFile: ["Add file", "फ़ाइल", "Archivo"],
  stepType: ["Enter", "लिखें", "Escribe"],
  stepOptions: ["Options", "विकल्प", "Opciones"],
  stepRun: ["Run", "चलाएँ", "Ejecutar"],
  stepSave: ["Save", "सहेजें", "Guardar"],
  hintFile: ["Tap the glowing button to choose a file, or drop one here.", "फ़ाइल चुनने के लिए चमकता बटन दबाएँ, या फ़ाइल यहाँ डालें।", "Toca el botón iluminado para elegir un archivo, o suéltalo aquí."],
  hintType: ["Type or paste into the glowing box.", "चमकते बॉक्स में लिखें या पेस्ट करें।", "Escribe o pega en el cuadro iluminado."],
  hintOptions: ["Add or fill in what is still missing.", "जो बाकी है उसे जोड़ें या भरें।", "Añade o rellena lo que falta."],
  hintUse: ["Use the controls below.", "नीचे दिए नियंत्रण इस्तेमाल करें।", "Usa los controles de abajo."],
  hintRun: ["Change any option you like, then tap the glowing button.", "चाहें तो विकल्प बदलें, फिर चमकता बटन दबाएँ।", "Cambia las opciones que quieras y toca el botón iluminado."],
  hintBusy: ["Working on your device. Keep this page open.", "आपके डिवाइस पर काम जारी है। पेज खुला रखें।", "Procesando en tu dispositivo. Deja la página abierta."],
  hintDone: ["Done. Save or copy your result.", "हो गया। नतीजा सहेजें या कॉपी करें।", "Listo. Guarda o copia el resultado."],
  hintError: ["Read the message in red, fix it, and try again.", "लाल संदेश पढ़ें, ठीक करें और फिर कोशिश करें।", "Lee el mensaje en rojo, corrígelo y vuelve a intentarlo."],
  showMe: ["Show me", "दिखाएँ", "Muéstrame"],
  guide: ["Guide", "गाइड", "Guía"],
  hide: ["Hide guide", "गाइड छिपाएँ", "Ocultar guía"],
  ready: ["Your result is ready", "आपका नतीजा तैयार है", "Tu resultado está listo"],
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
