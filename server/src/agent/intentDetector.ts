// Intent Detection — maps user natural language to structured intents
export type Intent =
  | 'emergency'
  | 'out_of_scope'
  | 'medical_advice_request'
  | 'patient_vitals'
  | 'operating_hours'
  | 'queue_status'
  | 'department_navigation'
  | 'doctor_navigation'
  | 'diagnostic_test'
  | 'laboratory_test'
  | 'imaging'
  | 'appointment'
  | 'registration'
  | 'billing'
  | 'pharmacy'
  | 'insurance'
  | 'discharge'
  | 'medical_records'
  | 'follow_up'
  | 'hospital_facilities'
  | 'general_navigation'
  | 'unclear';

interface IntentPattern {
  intent: Intent;
  keywords: string[];
  weight: number;
}

const INTENT_PATTERNS: IntentPattern[] = [
  {
    intent: 'emergency',
    keywords: ['emergency', 'urgent', 'chest pain', 'heart attack', 'stroke', 'can\'t breathe', 'unconscious', 'bleeding heavily', 'severe pain', 'accident', 'trauma', 'collapse', 'fainted', 'seizure', 'ambulance', 'critical', 'dying', 'poisoning', 'overdose'],
    weight: 120
  },
  {
    intent: 'out_of_scope',
    keywords: [
      'cricket', 'football', 'match', 'ipl', 'world cup', 'who won', 'score',
      'python', 'javascript', 'write code', 'program', 'coding', 'software',
      'recipe', 'how to cook', 'capital of', 'president of', 'prime minister',
      'weather today', 'stock market', 'bitcoin', 'crypto', 'sing a song',
      'tell me a joke', 'who is elon musk', 'movie', 'actor', 'actress'
    ],
    weight: 110
  },
  {
    intent: 'medical_advice_request',
    keywords: [
      'what medicine should i take', 'which medicine to take', 'prescribe me',
      'what drug for', 'how to cure', 'diagnose me', 'cure for', 'medicine for my',
      'dosage for my', 'treatment at home'
    ],
    weight: 100
  },
  {
    intent: 'patient_vitals',
    keywords: [
      'bmi', 'my bmi', 'what is my bmi', 'what\'s my bmi', 'calculate my bmi', 'check my bmi',
      'my height', 'my weight', 'what is my weight', 'what is my height', 'my vitals',
      'check my vitals', 'my blood pressure', 'my bp', 'my spo2', 'my heart rate',
      'body mass index', 'vitals and measurements', 'my measurements'
    ],
    weight: 105
  },
  {
    intent: 'operating_hours',
    keywords: [
      'what time does it close', 'what time does it open', 'when does it close',
      'when does it open', 'what time does the hospital close', 'what time does the hospital open',
      'what time does hospital close', 'what time does hospital open', 'when does the hospital close',
      'when does hospital close', 'hospital close', 'hospital open', 'closing time', 'opening time',
      'timings', 'working hours', 'operating hours', 'hospital hours', 'is it open', 'open right now',
      'kab band hota hai', 'kya khula hai', 'સમય શું છે', 'ક્યારે બંધ થાય છે'
    ],
    weight: 95
  },
  {
    intent: 'queue_status',
    keywords: [
      'how long is the queue', 'how long is the wait', 'waiting time', 'queue status',
      'how many patients ahead', 'current wait', 'token status', 'delay', 'wait time',
      'kitna time lagega', 'ketli vaar lagse'
    ],
    weight: 90
  },
  {
    intent: 'imaging',
    keywords: ['mri', 'ct scan', 'cat scan', 'x-ray', 'xray', 'x ray', 'ultrasound', 'sonography', 'usg', 'mammography', 'mammogram', 'scan', 'imaging', 'radiology', 'radiograph'],
    weight: 90
  },
  {
    intent: 'laboratory_test',
    keywords: ['blood test', 'blood work', 'cbc', 'urine test', 'urine analysis', 'lab', 'laboratory', 'pathology', 'sample', 'culture', 'biopsy', 'lft', 'kft', 'thyroid test', 'sugar test', 'haemogram'],
    weight: 90
  },
  {
    intent: 'diagnostic_test',
    keywords: ['ecg', 'ekg', 'electrocardiogram', 'echo', 'echocardiography', 'eeg', 'nerve conduction', 'pulmonary function', 'diagnostic', 'test', 'investigation', 'report'],
    weight: 85
  },
  {
    intent: 'doctor_navigation',
    keywords: ['doctor', 'dr.', 'dr ', 'specialist', 'consultant', 'physician', 'surgeon', 'cardiologist', 'neurologist', 'orthopedic', 'pediatrician', 'dermatologist', 'gynecologist', 'appointment with', 'meet with', 'see the', 'find dr', 'where is dr', 'dr suresh', 'dr sharma', 'dr mehta', 'dr nair', 'dr kumar', 'dr rao', 'dr singh'],
    weight: 95
  },
  {
    intent: 'appointment',
    keywords: ['appointment', 'scheduled', 'booked', 'booking', 'slot', 'token', 'visit today', 'coming for appointment', 'my appointment'],
    weight: 85
  },
  {
    intent: 'billing',
    keywords: ['bill', 'billing', 'payment', 'pay', 'invoice', 'receipt', 'discharge bill', 'hospital charges', 'account', 'dues', 'settle'],
    weight: 80
  },
  {
    intent: 'pharmacy',
    keywords: ['pharmacy', 'medicine', 'medication', 'drugs', 'prescription medicine', 'chemist', 'drug store', 'tablet', 'capsule', 'medicine counter'],
    weight: 80
  },
  {
    intent: 'registration',
    keywords: ['register', 'registration', 'first visit', 'new patient', 'opd card', 'patient id', 'admit', 'admission', 'check in', 'never been here', 'new here'],
    weight: 75
  },
  {
    intent: 'insurance',
    keywords: ['insurance', 'claim', 'cashless', 'tpa', 'health insurance', 'mediclaim', 'coverage', 'pre-authorization', 'network hospital'],
    weight: 80
  },
  {
    intent: 'discharge',
    keywords: ['discharge', 'going home', 'leave hospital', 'discharge papers', 'discharge summary', 'checkout', 'released'],
    weight: 80
  },
  {
    intent: 'medical_records',
    keywords: ['share report', 'upload report', 'send report', 'share test', 'upload photo', 'send to doctor', 'medical report', 'records', 'medical records', 'reports', 'history', 'previous reports', 'old reports', 'documents', 'file', 'case sheet'],
    weight: 85
  },
  {
    intent: 'follow_up',
    keywords: ['follow up', 'follow-up', 'second visit', 'return visit', 'came before', 'revisit', 'check results', 'review report'],
    weight: 75
  },
  {
    intent: 'department_navigation',
    keywords: ['department', 'ward', 'unit', 'cardiology', 'neurology', 'orthopedics', 'pediatrics', 'dermatology', 'ent', 'gynecology', 'oncology', 'general medicine', 'surgery', 'where is', 'which floor', 'how to reach', 'navigate to', 'kidhar hai', 'kaha hai', 'kya chhe'],
    weight: 70
  },
  {
    intent: 'hospital_facilities',
    keywords: ['cafeteria', 'canteen', 'food', 'toilet', 'restroom', 'washroom', 'atm', 'parking', 'waiting area', 'lounge', 'wi-fi', 'wheelchair', 'elevator', 'lift', 'stairs', 'facilities'],
    weight: 65
  },
  {
    intent: 'general_navigation',
    keywords: ['where', 'how to go', 'direction', 'navigate', 'find', 'location', 'help', 'lost', 'confused'],
    weight: 50
  }
];

export function detectIntent(userMessage: string): { intent: Intent; confidence: number; matchedKeywords: string[] } {
  const msg = userMessage.toLowerCase();
  const scores: Record<Intent, { score: number; keywords: string[] }> = {} as Record<Intent, { score: number; keywords: string[] }>;

  for (const pattern of INTENT_PATTERNS) {
    let patternScore = 0;
    const matched: string[] = [];
    for (const kw of pattern.keywords) {
      if (msg.includes(kw)) {
        patternScore += pattern.weight;
        matched.push(kw);
      }
    }
    if (patternScore > 0) {
      if (!scores[pattern.intent]) {
        scores[pattern.intent] = { score: 0, keywords: [] };
      }
      scores[pattern.intent].score += patternScore;
      scores[pattern.intent].keywords.push(...matched);
    }
  }

  const entries = Object.entries(scores) as [Intent, { score: number; keywords: string[] }][];
  if (entries.length === 0) {
    return { intent: 'unclear', confidence: 0, matchedKeywords: [] };
  }

  entries.sort((a, b) => b[1].score - a[1].score);
  const best = entries[0];
  const maxPossibleScore = INTENT_PATTERNS.find(p => p.intent === best[0])?.weight || 100;
  const confidence = Math.min(95, Math.round((best[1].score / (maxPossibleScore * 2)) * 100));

  return {
    intent: best[0],
    confidence,
    matchedKeywords: best[1].keywords
  };
}
