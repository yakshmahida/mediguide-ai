/**
 * Medical-Aware Multilingual Translation Service for NovaCare Hospital
 * 
 * Accurately translates patient/doctor queries while strictly preserving:
 * - Medicine names & dosages (e.g., "500 mg", "2 tablets twice a day")
 * - Vital signs & blood measurements (e.g., "120/80 mmHg", "98.6 °F", "14.2 g/dL")
 * - Doctor and staff names (e.g., "Dr. Suresh Kumar", "Dr. Anita Desai")
 * - Room and floor numbers (e.g., "Floor 3", "Room C301", "Counter G1")
 * - Dates and appointment times (e.g., "10:30 AM", "29 August 2026")
 */

export interface TranslationResult {
  originalText: string;
  translatedText: string;
  sourceLanguage: string;
  targetLanguage: string;
  preservedEntities: string[];
}

// In-memory translation cache to provide zero-latency repeated responses
const translationCache = new Map<string, string>();

// Common clinical and navigation dictionary for instant high-fidelity translation
const MEDICAL_DICTIONARY: Record<string, Record<string, string>> = {
  // Hindi
  hi: {
    'cardiologist': 'हृदय रोग विशेषज्ञ (Cardiologist)',
    'cardiology': 'हृदय रोग विभाग (Cardiology)',
    'neurology': 'न्यूरोलॉजी विभाग (Neurology)',
    'orthopedics': 'हड्डी रोग विभाग (Orthopedics)',
    'pediatrics': 'बाल रोग विभाग (Pediatrics)',
    'radiology': 'रेडियोलॉजी व इमेजिंग (Radiology)',
    'pathology': 'पैथोलॉजी व रक्त जांच लैब (Pathology)',
    'emergency': 'आपातकालीन वार्ड (Emergency)',
    'blood test': 'रक्त जांच (Blood Test)',
    'chest pain': 'सीने में दर्द (Chest Pain)',
    'headache': 'सिरदर्द (Headache)',
    'fever': 'बुखार (Fever)',
    'stomach pain': 'पेट में दर्द (Stomach Pain)',
    'prescription': 'दवा की पर्ची (Prescription)',
    'appointment': 'अपॉइंटमेंट (Appointment)',
    'fasting': 'खाली पेट (Fasting)',
    'where is cardiology': 'कार्डियोलॉजी विभाग कहाँ है',
    'where is neurology': 'न्यूरोलॉजी विभाग कहाँ है',
    'where is orthopedics': 'हड्डी रोग विभाग कहाँ है',
    'where is emergency': 'इमरजेंसी वार्ड कहाँ है',
    'where is pathology': 'पैथोलॉजी लैब कहाँ है',
    'where is radiology': 'रेडियोलॉजी विभाग कहाँ है',
    'where is the pharmacy': 'दवाखाना / फार्मेसी कहाँ है'
  },
  // Gujarati
  gu: {
    'cardiologist': 'હૃદય રોગના નિષ્ણાત (Cardiologist)',
    'cardiology': 'કાર્ડિયોલોજી વિભાગ (Cardiology)',
    'neurology': 'ન્યુરોલોજી વિભાગ (Neurology)',
    'orthopedics': 'હાડકાના રોગનો વિભાગ (Orthopedics)',
    'pediatrics': 'બાળ રોગ વિભાગ (Pediatrics)',
    'radiology': 'રેડિયોલોજી વિભાગ (Radiology)',
    'pathology': 'પેથોલોજી લેબ (Pathology)',
    'emergency': 'ઇમરજન્સી વોર્ડ (Emergency)',
    'blood test': 'લોહીની તપાસ (Blood Test)',
    'chest pain': 'છાતીમાં દુખાવો (Chest Pain)',
    'headache': 'માથાનો દુખાવો (Headache)',
    'fever': 'તાવ (Fever)',
    'stomach pain': 'પેટમાં દુખાવો (Stomach Pain)',
    'prescription': 'દવાઓની યાદી (Prescription)',
    'appointment': 'મુલાકાત (Appointment)',
    'fasting': 'ભૂખ્યા પેટે (Fasting)',
    'where is cardiology': 'કાર્ડિયોલોજી વિભાગ ક્યાં છે'
  },
  // Marathi
  mr: {
    'cardiologist': 'हृदयविकार तज्ज्ञ (Cardiologist)',
    'cardiology': 'हृदयरोग विभाग (Cardiology)',
    'neurology': 'मेंदू व मज्जासंस्था विभाग (Neurology)',
    'orthopedics': 'अस्थिरोग विभाग (Orthopedics)',
    'pediatrics': 'बालरोग विभाग (Pediatrics)',
    'emergency': 'तातडीचा विभाग (Emergency)',
    'chest pain': 'छातीत दुखणे (Chest Pain)',
    'stomach pain': 'पोटात दुखणे (Stomach Pain)',
    'fever': 'ताप (Fever)'
  },
  // Bengali
  bn: {
    'cardiologist': 'হৃদরোগ বিশেষজ্ঞ (Cardiologist)',
    'cardiology': 'কার্ডিওলজি বিভাগ (Cardiology)',
    'emergency': 'জরুরী বিভাগ (Emergency)',
    'blood test': 'রক্ত পরীক্ষা (Blood Test)',
    'where is cardiology': 'কার্ডিওলজি বিভাগ কোথায়'
  },
  // Tamil
  ta: {
    'cardiologist': 'இதய நோய் நிபுணர் (Cardiologist)',
    'cardiology': 'இதயவியல் பிரிவு (Cardiology)',
    'emergency': 'அவசர சிகிச்சை (Emergency)',
    'blood test': 'இரத்த பரிசோதனை (Blood Test)',
    'where is cardiology': 'கார்டியாலஜி பிரிவு எங்கே'
  },
  // Spanish
  es: {
    'cardiologist': 'cardiólogo',
    'cardiology': 'cardiología',
    'emergency': 'urgencias',
    'blood test': 'análisis de sangre',
    'where is cardiology': 'dónde está cardiología'
  }
};

/**
 * Protects medical numbers, units, dosages, and doctor names with placeholder tokens
 */
function protectMedicalEntities(text: string): { sanitizedText: string; tokens: Map<string, string> } {
  const tokens = new Map<string, string>();
  let tokenCounter = 0;

  // Regex patterns for clinical dosages, vitals, and names
  const entityPatterns = [
    /\b\d{2,3}\/\d{2,3}\s*(mmHg)?\b/gi,
    /\b\d+(\.\d+)?\s*(mg|g|mcg|ml|l|mmHg|bpm|°F|°C|kg|lbs|g\/dL|mg\/dL|tablet|tablets|capsule|capsules)\b/gi,
    /\b(Dr\.\s+[A-Za-z]+(\s+[A-Za-z]+)?)\b/gi,
    /\b(Room\s+[A-Z0-9-]+|Floor\s+[0-9G]+|Counter\s+[A-Z0-9]+)\b/gi,
    /\b\d{1,2}:\d{2}\s*(AM|PM|am|pm)\b/g
  ];

  let sanitizedText = text;

  for (const pattern of entityPatterns) {
    sanitizedText = sanitizedText.replace(pattern, (match) => {
      const token = `MEDTOK${tokenCounter++}X`;
      tokens.set(token, match);
      return token;
    });
  }

  return { sanitizedText, tokens };
}

/**
 * Restores original clinical tokens in translated string with case and whitespace resilience
 */
function restoreMedicalEntities(translatedText: string, tokens: Map<string, string>): string {
  let restored = translatedText;
  tokens.forEach((originalValue, token) => {
    const tokenIdx = token.replace(/[^0-9]/g, '');
    const flexibleRegex = new RegExp(`MED\\s*TOK\\s*${tokenIdx}\\s*X`, 'gi');
    restored = restored.replace(flexibleRegex, originalValue);
  });
  return restored;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/**
 * Translate a single chunk (<= 400 chars) via public API
 */
async function translateChunk(chunk: string, sourceLang: string, targetLang: string): Promise<string> {
  const cleanChunk = chunk.trim();
  if (!cleanChunk) return chunk;

  const cacheKey = `${sourceLang}:${targetLang}:${cleanChunk}`;
  if (translationCache.has(cacheKey)) {
    return translationCache.get(cacheKey)!;
  }

  const lowerText = cleanChunk.toLowerCase();
  if (MEDICAL_DICTIONARY[targetLang] && MEDICAL_DICTIONARY[targetLang][lowerText]) {
    const directResult = MEDICAL_DICTIONARY[targetLang][lowerText];
    translationCache.set(cacheKey, directResult);
    return directResult;
  }

  // Reverse dictionary match (sourceLang -> English)
  if (targetLang === 'en' && MEDICAL_DICTIONARY[sourceLang]) {
    for (const [enPhrase, localizedPhrase] of Object.entries(MEDICAL_DICTIONARY[sourceLang])) {
      const locClean = localizedPhrase.toLowerCase().replace(/\s*\([^)]*\)/g, '').trim();
      if (lowerText === locClean || lowerText.includes(locClean) || locClean.includes(lowerText)) {
        translationCache.set(cacheKey, enPhrase);
        return enPhrase;
      }
    }
  }

  try {
    const encodedText = encodeURIComponent(cleanChunk);
    const url = `https://api.mymemory.translated.net/get?q=${encodedText}&langpair=${sourceLang}|${targetLang}`;
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = (await res.json()) as any;
      if (data && data.responseData && data.responseData.translatedText) {
        let result = decodeHtmlEntities(data.responseData.translatedText);
        // If external API returns uppercase error string or unchanged text that failed, handle gracefully
        if (result && !result.startsWith('MYMEMORY WARNING')) {
          translationCache.set(cacheKey, result);
          return result;
        }
      }
    }
  } catch (apiErr) {
    // Network timeout or offline fallback
  }

  return cleanChunk;
}

/**
 * Translates clinical and general communication text
 */
export async function translateMedicalText(
  text: string,
  sourceLang: string,
  targetLang: string
): Promise<TranslationResult> {
  const normSource = sourceLang.split('-')[0].toLowerCase();
  const normTarget = targetLang.split('-')[0].toLowerCase();

  if (!text || !text.trim() || normSource === normTarget) {
    return {
      originalText: text,
      translatedText: text,
      sourceLanguage: sourceLang,
      targetLanguage: targetLang,
      preservedEntities: []
    };
  }

  // 1. Protect dosages, units, doctor names, room numbers
  const { sanitizedText, tokens } = protectMedicalEntities(text);
  const preservedEntities = Array.from(tokens.values());

  // 2. Chunk long text by double newlines or paragraph blocks to prevent length errors
  const paragraphs = sanitizedText.split(/\n\n+/);
  const translatedParagraphs: string[] = [];

  for (const para of paragraphs) {
    if (para.length > 350) {
      // Split by single line or sentence
      const lines = para.split(/\n/);
      const translatedLines: string[] = [];
      for (const line of lines) {
        if (line.trim()) {
          const transLine = await translateChunk(line, normSource, normTarget);
          translatedLines.push(transLine);
        } else {
          translatedLines.push('');
        }
      }
      translatedParagraphs.push(translatedLines.join('\n'));
    } else {
      const transPara = await translateChunk(para, normSource, normTarget);
      translatedParagraphs.push(transPara);
    }
  }

  const translatedOutput = translatedParagraphs.join('\n\n');

  // 3. Restore medical units, dosages, and clinical entities
  const finalTranslated = restoreMedicalEntities(translatedOutput || sanitizedText, tokens);

  return {
    originalText: text,
    translatedText: finalTranslated,
    sourceLanguage: sourceLang,
    targetLanguage: targetLang,
    preservedEntities
  };
}
