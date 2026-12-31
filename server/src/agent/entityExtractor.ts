// Entity Extractor — pulls structured info from user messages
interface ExtractedEntities {
  departmentName?: string;
  doctorName?: string;
  serviceName?: string;
  symptom?: string;
  hasReferral?: boolean;
  hasAppointment?: boolean;
  isWheelchair?: boolean;
  isElderly?: boolean;
  isChild?: boolean;
  prefersElevator?: boolean;
  prefersStairs?: boolean;
  appointmentTime?: string;
  floorNumber?: number;
  specificTest?: string;
}

const DEPARTMENT_KEYWORDS: Record<string, string> = {
  'cardiology': 'cardiology', 'heart': 'cardiology', 'cardiac': 'cardiology', 'cardiologist': 'cardiology',
  'neurology': 'neurology', 'neuro': 'neurology', 'brain': 'neurology', 'neurologist': 'neurology', 'nerve': 'neurology',
  'orthopedic': 'orthopedics', 'ortho': 'orthopedics', 'bone': 'orthopedics', 'joint': 'orthopedics', 'knee': 'orthopedics', 'spine': 'orthopedics',
  'pediatric': 'pediatrics', 'child': 'pediatrics', 'children': 'pediatrics', 'baby': 'pediatrics', 'infant': 'pediatrics',
  'dermatology': 'dermatology', 'skin': 'dermatology', 'dermatologist': 'dermatology',
  'ent': 'ent', 'ear': 'ent', 'nose': 'ent', 'throat': 'ent', 'hearing': 'ent',
  'general medicine': 'general_medicine', 'general physician': 'general_medicine', 'gp': 'general_medicine',
  'surgery': 'general_surgery', 'surgeon': 'general_surgery', 'operation': 'general_surgery',
  'gynecology': 'gynecology', 'gynae': 'gynecology', 'obstetric': 'gynecology', 'pregnancy': 'gynecology', 'women': 'gynecology',
  'oncology': 'oncology', 'cancer': 'oncology', 'tumor': 'oncology',
  'radiology': 'radiology', 'imaging': 'radiology',
  'pathology': 'pathology', 'laboratory': 'pathology', 'lab': 'pathology',
  'emergency': 'emergency'
};

const SERVICE_KEYWORDS: Record<string, string> = {
  'blood test': 'blood_test', 'blood work': 'blood_test', 'cbc': 'blood_test',
  'urine test': 'urine_test', 'urine': 'urine_test',
  'ecg': 'ecg', 'ekg': 'ecg', 'electrocardiogram': 'ecg',
  'x-ray': 'xray', 'xray': 'xray', 'x ray': 'xray',
  'ct scan': 'ct_scan', 'cat scan': 'ct_scan', 'ct': 'ct_scan',
  'mri': 'mri', 'magnetic resonance': 'mri',
  'ultrasound': 'ultrasound', 'sonography': 'ultrasound', 'usg': 'ultrasound',
  'mammography': 'mammography', 'mammogram': 'mammography',
  'biopsy': 'biopsy',
  'echo': 'echocardiography', 'echocardiography': 'echocardiography'
};

const DOCTOR_NAMES: Record<string, string> = {
  'ananya sharma': 'dr_ananya_sharma', 'dr sharma': 'dr_ananya_sharma', 'dr. sharma': 'dr_ananya_sharma',
  'rajiv mehta': 'dr_rajiv_mehta', 'dr mehta': 'dr_rajiv_mehta', 'dr. mehta': 'dr_rajiv_mehta',
  'priya nair': 'dr_priya_nair', 'dr nair': 'dr_priya_nair', 'dr. nair': 'dr_priya_nair',
  'suresh kumar': 'dr_suresh_kumar', 'dr kumar': 'dr_suresh_kumar', 'dr. kumar': 'dr_suresh_kumar', 'dr suresh': 'dr_suresh_kumar', 'dr. suresh': 'dr_suresh_kumar',
  'meena pillai': 'dr_meena_pillai', 'dr pillai': 'dr_meena_pillai', 'dr. pillai': 'dr_meena_pillai',
  'kavitha rao': 'dr_kavitha_rao', 'dr rao': 'dr_kavitha_rao', 'dr. rao': 'dr_kavitha_rao',
  'arun thomas': 'dr_arun_thomas', 'dr thomas': 'dr_arun_thomas', 'dr. thomas': 'dr_arun_thomas',
  'vikram singh': 'dr_vikram_singh', 'dr singh': 'dr_vikram_singh', 'dr. singh': 'dr_vikram_singh',
  'sunita gupta': 'dr_sunita_gupta', 'dr gupta': 'dr_sunita_gupta', 'dr. gupta': 'dr_sunita_gupta',
  'rohit bansal': 'dr_rohit_bansal', 'dr bansal': 'dr_rohit_bansal', 'dr. bansal': 'dr_rohit_bansal',
  'deepa krishnan': 'dr_deepa_krishnan', 'dr krishnan': 'dr_deepa_krishnan', 'dr. krishnan': 'dr_deepa_krishnan',
  'sanjay patel': 'dr_sanjay_patel', 'dr patel': 'dr_sanjay_patel', 'dr. patel': 'dr_sanjay_patel'
};

function containsKeyword(text: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i');
  return regex.test(text);
}

export function extractEntities(message: string): ExtractedEntities {
  const msg = message.toLowerCase();
  const entities: ExtractedEntities = {};

  // Extract department (prioritize longer phrases)
  const deptEntries = Object.entries(DEPARTMENT_KEYWORDS).sort((a, b) => b[0].length - a[0].length);
  for (const [keyword, deptId] of deptEntries) {
    if (containsKeyword(msg, keyword)) {
      entities.departmentName = deptId;
      break;
    }
  }

  // Extract service/test (prioritize longer phrases)
  const serviceEntries = Object.entries(SERVICE_KEYWORDS).sort((a, b) => b[0].length - a[0].length);
  for (const [keyword, serviceId] of serviceEntries) {
    if (containsKeyword(msg, keyword)) {
      entities.serviceName = serviceId;
      entities.specificTest = keyword;
      break;
    }
  }

  // Extract doctor name (prioritize longer names)
  const doctorEntries = Object.entries(DOCTOR_NAMES).sort((a, b) => b[0].length - a[0].length);
  for (const [keyword, doctorId] of doctorEntries) {
    if (containsKeyword(msg, keyword)) {
      entities.doctorName = doctorId;
      break;
    }
  }

  // Referral/prescription detection
  if (msg.includes('referral') || msg.includes('prescription') || msg.includes('doctor told') ||
      msg.includes('doctor said') || msg.includes('doctor asked') || msg.includes('referred by')) {
    entities.hasReferral = true;
  }

  // Appointment detection
  if (msg.includes('appointment') || msg.includes('booked') || msg.includes('scheduled')) {
    entities.hasAppointment = true;
  }

  // Appointment time extraction
  const timeMatch = msg.match(/(\d{1,2}:\d{2}\s*(?:am|pm)?)/i);
  if (timeMatch) entities.appointmentTime = timeMatch[1];

  // Accessibility needs
  if (msg.includes('wheelchair') || msg.includes('wheel chair') || msg.includes('disabled')) {
    entities.isWheelchair = true;
    entities.prefersElevator = true;
  }
  if (msg.includes('elderly') || msg.includes('old age') || msg.includes('senior') || msg.includes('grandfather') || msg.includes('grandmother')) {
    entities.isElderly = true;
    entities.prefersElevator = true;
  }
  if (msg.includes('child') || msg.includes('kid') || msg.includes('baby') || msg.includes('infant')) {
    entities.isChild = true;
  }
  if (msg.includes('elevator') || msg.includes('lift') || msg.includes('prefer elevator')) {
    entities.prefersElevator = true;
  }
  if (msg.includes('stairs') || msg.includes('steps') || msg.includes('prefer stairs')) {
    entities.prefersStairs = true;
  }

  return entities;
}
