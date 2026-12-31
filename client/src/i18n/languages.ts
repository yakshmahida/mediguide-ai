export interface Language {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
  localeCode: string; // Speech synthesis locale code e.g. hi-IN
  speechVoiceNames?: string[];
  direction?: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: Language[] = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    flag: '🇮🇳',
    localeCode: 'en-IN',
    speechVoiceNames: ['Google UK English Female', 'Microsoft Heera', 'Samantha', 'Karen', 'Victoria'],
    direction: 'ltr'
  },
  {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    flag: '🇮🇳',
    localeCode: 'hi-IN',
    speechVoiceNames: ['Google हिन्दी', 'Microsoft Swara Online', 'Lekha', 'Veena'],
    direction: 'ltr'
  },
  {
    code: 'gu',
    name: 'Gujarati',
    nativeName: 'ગુજરાતી',
    flag: '🇮🇳',
    localeCode: 'gu-IN',
    speechVoiceNames: ['Google ગુજરાતી', 'Microsoft Dhwani Online', 'Gujarati Female'],
    direction: 'ltr'
  },
  {
    code: 'mr',
    name: 'Marathi',
    nativeName: 'मराठी',
    flag: '🇮🇳',
    localeCode: 'mr-IN',
    speechVoiceNames: ['Google मराठी', 'Microsoft Aarohi Online', 'Marathi Female'],
    direction: 'ltr'
  },
  {
    code: 'bn',
    name: 'Bengali',
    nativeName: 'বাংলা',
    flag: '🇮🇳',
    localeCode: 'bn-IN',
    speechVoiceNames: ['Google বাংলা', 'Microsoft Tanishaa Online', 'Bengali Female'],
    direction: 'ltr'
  },
  {
    code: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    flag: '🇮🇳',
    localeCode: 'ta-IN',
    speechVoiceNames: ['Google தமிழ்', 'Microsoft Pallavi Online', 'Tamil Female'],
    direction: 'ltr'
  },
  {
    code: 'te',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    flag: '🇮🇳',
    localeCode: 'te-IN',
    speechVoiceNames: ['Google తెలుగు', 'Microsoft Shruti Online', 'Telugu Female'],
    direction: 'ltr'
  },
  {
    code: 'kn',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    flag: '🇮🇳',
    localeCode: 'kn-IN',
    speechVoiceNames: ['Google ಕನ್ನಡ', 'Microsoft Sapna Online', 'Kannada Female'],
    direction: 'ltr'
  },
  {
    code: 'ml',
    name: 'Malayalam',
    nativeName: 'മലയാളം',
    flag: '🇮🇳',
    localeCode: 'ml-IN',
    speechVoiceNames: ['Google മലയാളം', 'Microsoft Sobhana Online', 'Malayalam Female'],
    direction: 'ltr'
  },
  {
    code: 'pa',
    name: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    flag: '🇮🇳',
    localeCode: 'pa-IN',
    speechVoiceNames: ['Google ਪੰਜਾਬੀ', 'Punjabi Female'],
    direction: 'ltr'
  },
  {
    code: 'ur',
    name: 'Urdu',
    nativeName: 'اردو',
    flag: '🇮🇳',
    localeCode: 'ur-PK',
    speechVoiceNames: ['Google اردو', 'Microsoft Uzma Online', 'Urdu Female'],
    direction: 'rtl'
  },
  {
    code: 'ar',
    name: 'Arabic',
    nativeName: 'العربية',
    flag: '🇦🇪',
    localeCode: 'ar-SA',
    speechVoiceNames: ['Google العربية', 'Microsoft Salma Online', 'Mageda'],
    direction: 'rtl'
  },
  {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    flag: '🇪🇸',
    localeCode: 'es-ES',
    speechVoiceNames: ['Google español', 'Microsoft Laura', 'Monica', 'Paulina'],
    direction: 'ltr'
  },
  {
    code: 'fr',
    name: 'French',
    nativeName: 'Français',
    flag: '🇫🇷',
    localeCode: 'fr-FR',
    speechVoiceNames: ['Google français', 'Microsoft Julie', 'Amelie', 'Thomas'],
    direction: 'ltr'
  },
  {
    code: 'de',
    name: 'German',
    nativeName: 'Deutsch',
    flag: '🇩🇪',
    localeCode: 'de-DE',
    speechVoiceNames: ['Google Deutsch', 'Microsoft Hedda', 'Marlene', 'Vicki'],
    direction: 'ltr'
  },
  {
    code: 'zh',
    name: 'Chinese',
    nativeName: '中文',
    flag: '🇨🇳',
    localeCode: 'zh-CN',
    speechVoiceNames: ['Google 普通话', 'Microsoft Yaoyao', 'Ting-Ting'],
    direction: 'ltr'
  }
];

export const DEFAULT_LANGUAGE = SUPPORTED_LANGUAGES[0]; // English
