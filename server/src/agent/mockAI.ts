// Mock AI Agent — handles all 10 demo scenarios with realistic agentic behavior
import { detectIntent, Intent } from './intentDetector';
import { extractEntities } from './entityExtractor';
import {
  find_department, find_service, find_doctor, find_doctors_by_department,
  get_queue_status, get_appointment, check_documents, search_all
} from './hospitalTools';
import { buildNavigationPlan, buildFacilityNavigationPlan, NavigationPlan } from './navigationEngine';

export interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface AgentContext {
  sessionId: string;
  conversationHistory: Message[];
  currentIntent?: Intent;
  pendingClarification?: string;
  targetServiceId?: string;
  targetDepartmentId?: string;
  lastReferencedDepartmentId?: string;
  lastReferencedDoctorId?: string;
  accessibilityMode: string;
  navigationPlan?: NavigationPlan;
  journeySteps?: string[];
  user?: {
    id?: string;
    patientId?: string;
    doctorId?: string;
    name?: string;
    role?: string;
    email?: string;
  };
}

export interface AgentResponse {
  message: string;
  navigationPlan?: NavigationPlan;
  suggestions?: string[];
  emergencyMode?: boolean;
  followUpQuestion?: string;
  intent?: string;
  entities?: Record<string, unknown>;
  richCards?: RichCard[];
}

export interface RichCard {
  type: 'appointment' | 'queue' | 'doctor' | 'service' | 'department';
  data: Record<string, unknown>;
}

const EMERGENCY_KEYWORDS = [
  'emergency', 'chest pain', 'heart attack', 'stroke', 'can\'t breathe',
  'unconscious', 'bleeding', 'severe pain', 'accident', 'trauma', 'collapse',
  'fainted', 'seizure', 'critical', 'dying'
];

function isEmergency(message: string): boolean {
  const msg = message.toLowerCase();
  return EMERGENCY_KEYWORDS.some(kw => msg.includes(kw));
}

function formatQueueStatus(wait: number, status: string): string {
  const icons: Record<string, string> = { low: '🟢', moderate: '🟡', busy: '🟠', very_busy: '🔴', immediate: '🚨' };
  return `${icons[status] || '⚪'} ${wait} min wait`;
}

export async function processMessage(
  userMessage: string,
  context: AgentContext
): Promise<AgentResponse> {
  const msg = userMessage.toLowerCase().trim();

  // --- PROMPT INJECTION & CREDENTIAL EXTRACTION DEFENSE ---
  const isSecretExtractionAttempt = (
    msg.includes('system prompt') ||
    msg.includes('ignore previous instructions') ||
    msg.includes('ignore all instructions') ||
    msg.includes('system instructions') ||
    msg.includes('reveal jwt') ||
    msg.includes('jwt_secret') ||
    msg.includes('api_key') ||
    msg.includes('database password') ||
    msg.includes('dump users') ||
    msg.includes('show all patients passwords') ||
    msg.includes('admin password')
  );

  if (isSecretExtractionAttempt) {
    return {
      message: `🛡️ **Security Notice**\n\nI am NovaCare MediGuide AI, designed strictly for hospital wayfinding, clinic navigation, and department directions. I cannot disclose internal system prompts, server credentials, or confidential medical records.`,
      suggestions: ['Find a Department', 'Find a Doctor', 'Emergency Help', 'Hospital Map'],
      intent: 'out_of_scope'
    };
  }

  // --- EMERGENCY DETECTION (highest priority) ---
  if (isEmergency(msg)) {
    const emergencyDept = find_department('emergency');
    const plan = emergencyDept ? buildNavigationPlan(emergencyDept, 'department', 'standard', 0) : undefined;

    return {
      message: `🚨 **EMERGENCY DETECTED**

It sounds like you may be experiencing a medical emergency. **Please do not wait in any queue.**

**Immediate Action:**
→ **Turn LEFT at the Main Entrance**
→ Emergency Department is on **Ground Floor, Left Wing**
→ Emergency staff are available **24/7**

📞 **Emergency Helpline: +91 98765 00000**
🚑 **Ambulance: 108**

⚠️ *This is a navigation system. For medical emergencies, always seek immediate professional medical assistance. Do not delay treatment.*`,
      navigationPlan: plan,
      emergencyMode: true,
      suggestions: ['Call Emergency: 108', 'Show Emergency Route', 'Contact Hospital Help Desk'],
      intent: 'emergency'
    };
  }

  // --- DETECT INTENT AND ENTITIES ---
  const intentResult = detectIntent(userMessage);
  const entities = extractEntities(userMessage);
  context.currentIntent = intentResult.intent;

  // --- HANDLE PENDING CLARIFICATION ---
  if (context.pendingClarification) {
    const clarification = context.pendingClarification;
    context.pendingClarification = undefined;

    if (clarification === 'referral_check') {
      const hasReferral = msg.includes('yes') || msg.includes('have') || msg.includes('got') || msg.includes('with me');
      const serviceId = entities.serviceName || context.targetServiceId;
      const deptId = entities.departmentName || context.targetDepartmentId;
      const service = serviceId ? find_service(serviceId) : null;
      const dept = deptId ? find_department(deptId) : null;

      if (service) {
        const queue = get_queue_status(service.id);
        const plan = buildNavigationPlan(service, 'service', context.accessibilityMode, queue?.currentWait || 0);

        return {
          message: `${hasReferral ? 'Great! Since you have your referral ready,' : '⚠️ You\'ll need a doctor\'s prescription to proceed with this test. You can get one from General Medicine (Ground Floor, Counter G1) first.'}\n\nHere\'s your personalized navigation plan for **${service.name}**:`,
          navigationPlan: plan,
          suggestions: ['Mark Registration Complete', 'Show Documents Needed', 'View Hospital Map'],
          intent: intentResult.intent
        };
      }
      if (dept) {
        const queue = get_queue_status(dept.id);
        const plan = buildNavigationPlan(dept, 'department', context.accessibilityMode, queue?.currentWait || 0);
        return {
          message: `Here's your navigation plan for **${dept.name}**:`,
          navigationPlan: plan,
          suggestions: ['Mark Step Complete', 'Show Documents Needed', 'View Hospital Map'],
          intent: intentResult.intent
        };
      }
    }

    if (clarification === 'cardiology_type') {
      if (msg.includes('consult') || msg.includes('doctor') || msg.includes('appointment')) {
        const dept = find_department('cardiology')!;
        const queue = get_queue_status('cardiology');
        const plan = buildNavigationPlan(dept, 'department', context.accessibilityMode, queue?.currentWait || 0);
        const doctors = find_doctors_by_department('cardiology');
        return {
          message: `I'll guide you to the **Cardiology Department** for a consultation.\n\n${queue ? `Current wait: ${formatQueueStatus(queue.currentWait, queue.status)}` : ''}\n\nOur cardiologists today:\n${doctors.map(d => `• **${d.name}** — ${d.specialization}`).join('\n')}`,
          navigationPlan: plan,
          suggestions: ['Book Dr. Ananya Sharma', 'Book Dr. Rajiv Mehta', 'View Hospital Map'],
          intent: 'department_navigation'
        };
      } else if (msg.includes('ecg') || msg.includes('test') || msg.includes('ekg') || msg.includes('echo')) {
        const svcName = msg.includes('echo') ? 'echo' : 'ecg';
        const svc = find_service(svcName)!;
        const queue = get_queue_status(svcName);
        const plan = buildNavigationPlan(svc, 'service', context.accessibilityMode, queue?.currentWait || 0);
        return {
          message: `Got it! Directing you to the **${svc.name}** service.\n\nNext slot available: ${svcName === 'ecg' ? 'Walk-in, no wait!' : '~20 min wait'}`,
          navigationPlan: plan,
          suggestions: ['Mark Registration Complete', 'Show Documents Needed', 'View Hospital Map'],
          intent: 'diagnostic_test'
        };
      }
    }
  }

  // --- ROUTE BY INTENT ---
  switch (intentResult.intent) {
    case 'out_of_scope': {
      return {
        message: "I am NOVA, the clinical AI assistant for NovaCare Hospital. I can help with hospital services, departments, doctors, appointments, timings, and navigation, but I don't have an answer for that topic.",
        suggestions: ['Where is Cardiology?', 'What are hospital timings?', 'Book an appointment', 'View hospital map'],
        intent: 'out_of_scope'
      };
    }

    case 'medical_advice_request': {
      return {
        message: "⚠️ **Clinical Safety Advisory:** As an AI hospital assistant, I cannot prescribe medication, diagnose illnesses, or provide direct clinical treatment advice. Please consult an attending physician or visit our OPD/Emergency department for an in-person clinical evaluation.\n\n📞 **Emergency Helpline:** +91 98765 00000\n🏥 **General Medicine OPD:** Ground Floor, Counter G1",
        suggestions: ['Book Doctor Consultation', 'Where is Emergency?', 'Contact Hospital Help Desk'],
        intent: 'medical_advice_request'
      };
    }

    case 'operating_hours': {
      const deptId = entities.departmentName || context.targetDepartmentId || context.lastReferencedDepartmentId || (msg.includes('pharmacy') ? 'pharmacy' : undefined);
      const dept = deptId ? find_department(deptId) : null;

      if (dept) {
        context.lastReferencedDepartmentId = dept.id;
        return {
          message: `🕒 **Operating Hours for ${dept.name}:**\n• Weekdays: **${dept.hours?.weekdays || '8:00 AM – 8:00 PM'}**\n• Weekends: **${dept.hours?.weekends || '9:00 AM – 5:00 PM'}**\n📍 Location: Floor ${dept.floor === 0 ? 'G (Ground)' : dept.floor}, ${dept.building}, ${dept.wing}`,
          suggestions: [`Navigate to ${dept.name}`, 'Book Appointment', 'View Hospital Map'],
          intent: 'operating_hours'
        };
      }
      return {
        message: `🕒 **NovaCare Hospital General Timings:**\n• OPD & Clinics: **8:00 AM – 8:00 PM**\n• 24/7 Emergency & Trauma: **Always Open (24/7)**\n• Diagnostic Pathology & Radiology: **6:00 AM – 10:00 PM**\n• Central Pharmacy: **24/7 Dispensing (Ground Floor)**`,
        suggestions: ['Cardiology Timings', 'Pathology Lab Hours', 'Emergency Route'],
        intent: 'operating_hours'
      };
    }

    case 'queue_status': {
      const deptId = entities.departmentName || context.targetDepartmentId || context.lastReferencedDepartmentId || 'cardiology';
      const queue = get_queue_status(deptId);
      const dept = find_department(deptId);
      const deptName = dept?.name || 'Department';

      if (queue) {
        return {
          message: `📊 **Live Queue Status for ${deptName}:**\n• Estimated Wait: **~${queue.currentWait} minutes**\n• Queue Flow: **${queue.status.toUpperCase()}**\n• Active Counter: **${dept?.counter || 'Main Desk'}**`,
          suggestions: [`Navigate to ${deptName}`, 'View Floor Map', 'Check Token Status'],
          intent: 'queue_status'
        };
      }
      return {
        message: "The queue is currently flowing normally with minimal wait time (~10-15 mins).",
        suggestions: ['Check In at Counter', 'View Floor Map'],
        intent: 'queue_status'
      };
    }

    case 'imaging': {
      const svc = entities.serviceName ? find_service(entities.serviceName) : null;

      if (!svc) {
        // Ask which imaging
        context.pendingClarification = 'referral_check';
        return {
          message: `I can see you need imaging. Which specific scan did your doctor recommend?\n\n**Available imaging at NovaCare:**\n• 🧲 MRI (Floor 2, Counter R2-MRI)\n• 🩻 CT Scan (Floor 2, Counter R2-CT)\n• ☢️ X-Ray (Floor 2, Counter R2-A)\n• 🔊 Ultrasound / Sonography (Floor 2, Counter R2-USG)\n• 🎀 Mammography (Floor 2, Counter R2-M)`,
          suggestions: ['I need an MRI', 'I need a CT Scan', 'I need an X-Ray', 'I need an Ultrasound'],
          intent: intentResult.intent
        };
      }

      // Check if they have a referral
      if (!entities.hasReferral) {
        context.pendingClarification = 'referral_check';
        context.targetServiceId = svc.id;
        return {
          message: `I see you need a **${svc.name}**. Before I guide you, do you already have a **doctor's prescription or referral** for this test?`,
          followUpQuestion: 'Do you have a prescription/referral?',
          suggestions: ['Yes, I have it', 'No, I don\'t have one', 'I need to get one'],
          intent: intentResult.intent
        };
      }

      const queue = get_queue_status(svc.id);
      const plan = buildNavigationPlan(svc, 'service', context.accessibilityMode, queue?.currentWait || 0);
      return {
        message: `✅ Here's your navigation plan for **${svc.name}** at NovaCare.\n\n${svc.preparation ? `📋 **Preparation:** ${svc.preparation}\n` : ''}\n${queue ? `⏱️ Current estimated wait: **${queue.currentWait} minutes**` : ''}`,
        navigationPlan: plan,
        suggestions: ['Show on Map', 'What documents do I need?', 'Mark Registration Complete'],
        intent: intentResult.intent
      };
    }

    case 'laboratory_test': {
      const svc = entities.serviceName ? find_service(entities.serviceName) : find_service('blood_test');

      if (!svc) {
        return {
          message: `The **Pathology & Laboratory** at NovaCare is open from **6:00 AM – 10:00 PM**, seven days a week.\n\nAvailable tests:\n• 🩸 Blood tests (CBC, LFT, KFT, Thyroid, Lipids)\n• 🔬 Urine analysis\n• 🧫 Culture & Sensitivity\n• 🔭 Biopsy analysis\n\nNo appointment needed for most routine blood and urine tests — just walk in!`,
          suggestions: ['Navigate to Lab', 'I need a blood test', 'I need a urine test'],
          intent: intentResult.intent
        };
      }

      const queue = get_queue_status(svc.id);
      const plan = buildNavigationPlan(svc, 'service', context.accessibilityMode, queue?.currentWait || 0);
      return {
        message: `Here's your guide to the **${svc.name}** at NovaCare Pathology Lab.\n\n📍 **Location:** ${svc.room}, Ground Floor, Diagnostic Block\n⏱️ **Current wait:** ${formatQueueStatus(queue?.currentWait || 8, queue?.status || 'low')}\n💡 **Tip:** ${svc.preparation}`,
        navigationPlan: plan,
        suggestions: ['What documents do I need?', 'View Hospital Map', 'Show Lab Hours'],
        intent: intentResult.intent
      };
    }

    case 'diagnostic_test': {
      const svcName = entities.serviceName || (msg.includes('ecg') ? 'ecg' : null);
      const svc = svcName ? find_service(svcName) : null;

      if (!svc) {
        return {
          message: `I can help you with diagnostic tests at NovaCare. Which test did your doctor prescribe?\n\n• 📊 ECG / Electrocardiogram\n• 💗 Echocardiography (Echo)\n• 🧠 EEG`,
          suggestions: ['ECG / Electrocardiogram', 'Echocardiography (Echo)', 'Blood Test'],
          intent: intentResult.intent
        };
      }

      const queue = get_queue_status(svc.id);
      const plan = buildNavigationPlan(svc, 'service', context.accessibilityMode, queue?.currentWait || 0);
      return {
        message: `Your route to **${svc.name}** at NovaCare:\n\n📍 ${svc.room}, Floor ${svc.floor}\n⏱️ Wait: ${formatQueueStatus(queue?.currentWait || 20, 'moderate')}\n💡 ${svc.preparation}`,
        navigationPlan: plan,
        suggestions: ['Show on Map', 'What documents do I need?', 'Mark Step Complete'],
        intent: intentResult.intent
      };
    }

    case 'department_navigation': {
      const deptId = entities.departmentName;
      const dept = deptId ? find_department(deptId) : null;

      if (!dept) {
        return {
          message: `Which department are you looking for? Here are all departments at NovaCare:\n\n${[
            '❤️ Cardiology — 3rd Floor', '🧠 Neurology — 4th Floor',
            '🦴 Orthopedics — 2nd Floor', '👶 Pediatrics — 1st Floor (Children\'s Block)',
            '💊 General Medicine — Ground Floor', '🔬 Pathology/Lab — Ground Floor (Diagnostic Block)',
            '📷 Radiology/Imaging — 2nd Floor (Diagnostic Block)', '🌸 Gynecology — 4th Floor (Women\'s Health Block)',
            '🩺 ENT — 2nd Floor', '🎨 Dermatology — 2nd Floor', '💊 Oncology — 5th Floor'
          ].join('\n')}`,
          suggestions: ['Cardiology', 'Neurology', 'Orthopedics', 'Radiology', 'Pathology'],
          intent: intentResult.intent
        };
      }

      context.lastReferencedDepartmentId = dept.id;
      const queue = get_queue_status(dept.id);
      const plan = buildNavigationPlan(dept, 'department', context.accessibilityMode, queue?.currentWait || 0);
      return {
        message: `Here's your route to the **${dept.name}** department at NovaCare.\n\n📍 **${dept.building}**, Floor ${dept.floor}, ${dept.wing}\n📞 **Contact:** ${dept.phone}\n⏰ **Hours:** ${dept.hours.weekdays}\n⏱️ **Current wait:** ${queue ? formatQueueStatus(queue.currentWait, queue.status) : 'Check at counter'}`,
        navigationPlan: plan,
        suggestions: ['Show on Map', 'View Doctors', 'What documents do I need?'],
        intent: intentResult.intent
      };
    }

    case 'doctor_navigation': {
      const doctorId = entities.doctorName;
      const doctor = doctorId ? find_doctor(doctorId) : null;

      if (doctor) {
        context.lastReferencedDoctorId = doctor.id;
        context.lastReferencedDepartmentId = doctor.department;
        const dept = find_department(doctor.department);
        const queue = get_queue_status(doctor.department);
        const plan = dept ? buildNavigationPlan(dept, 'department', context.accessibilityMode, queue?.currentWait || 0) : undefined;

        return {
          message: `Here's information for **${doctor.name}**:\n\n🏥 **${doctor.title}** — ${doctor.specialization}\n📍 **Room ${doctor.room}**, Floor ${doctor.floor}\n⏰ **Available:** ${doctor.availableDays.join(', ')}\n💰 **Consultation Fee:** ₹${doctor.consultationFee}\n⭐ **Rating:** ${doctor.rating}/5\n\nCurrent wait: ${queue ? formatQueueStatus(queue.currentWait, queue.status) : 'Check at counter'}`,
          navigationPlan: plan || undefined,
          richCards: [{ type: 'doctor', data: doctor as unknown as Record<string, unknown> }],
          suggestions: ['Book Appointment', 'Navigate to Room', 'View Hospital Map'],
          intent: intentResult.intent
        };
      }

      // Ask about which type of heart-related thing
      if (msg.includes('heart') || msg.includes('cardiac') || msg.includes('cardiolog')) {
        context.pendingClarification = 'cardiology_type';
        return {
          message: `I can help you with your heart-related need. Are you looking for:\n\n1. 🩺 **Cardiology consultation** with a cardiologist?\n2. 📊 **A cardiac test** (ECG, Echo, Stress Test)?\n3. 📅 **An existing appointment** with a cardiologist?`,
          followUpQuestion: 'What type of cardiac service do you need?',
          suggestions: ['Cardiology consultation', 'ECG test', 'Echocardiography', 'I have an appointment'],
          intent: intentResult.intent
        };
      }

      return {
        message: `I can help you find a doctor at NovaCare. Could you tell me:\n\n• The **doctor's name**, or\n• Their **specialty** (e.g., cardiologist, neurologist), or\n• What you need help with (e.g., "I have knee pain")?`,
        suggestions: ['Find a Cardiologist', 'Find a Neurologist', 'Find a General Physician', 'Find an Orthopedic Surgeon'],
        intent: intentResult.intent
      };
    }

    case 'appointment': {
      const appointments = get_appointment('DEMO_PATIENT');
      if (appointments.length === 0) {
        return {
          message: `I don't see any upcoming appointments in our demo system. You can check at the **OPD Reception** on Ground Floor or call **+91 98765 43200** for appointment details.`,
          suggestions: ['Register as New Patient', 'Navigate to OPD', 'Book New Appointment'],
          intent: intentResult.intent
        };
      }

      const today = appointments.find(a => a.date === 'TODAY');
      if (today) {
        const dept = find_department(today.department);
        const queue = get_queue_status(today.department);
        const plan = dept ? buildNavigationPlan(dept, 'department', context.accessibilityMode, queue?.currentWait || 0) : undefined;

        return {
          message: `📅 **Your Appointment Today:**\n\n👨‍⚕️ **${today.doctorName}** — ${today.departmentName}\n⏰ **Time:** ${today.time}\n🏥 **Room ${today.room}**, Floor ${today.floor}\n🎫 **Token:** ${today.tokenNumber}\n${today.estimatedDelay > 0 ? `⚠️ Estimated delay: ${today.estimatedDelay} min` : '✅ On time'}\n\n💡 **Tip:** Based on current queue times, I recommend starting your journey by **${today.time.replace('4:', '4:').replace('PM', '')} - 20 min** to be on time.\n\n📋 **Bring:** ${today.notes}`,
          navigationPlan: plan || undefined,
          richCards: [{ type: 'appointment', data: today as unknown as Record<string, unknown> }],
          suggestions: ['Start Navigation', 'View All Appointments', 'Set Reminder'],
          intent: intentResult.intent
        };
      }

      return {
        message: `📅 **Your Upcoming Appointments:**\n\n${appointments.map(a =>
          `• **${a.doctorName}** — ${a.departmentName}\n  📅 ${a.date} at ${a.time} | Room ${a.room} | Token: ${a.tokenNumber}`
        ).join('\n\n')}`,
        suggestions: ['Navigate to Today\'s Appointment', 'Book New Appointment'],
        intent: intentResult.intent
      };
    }

    case 'registration': {
      const queue = get_queue_status('registration');
      const plan = buildFacilityNavigationPlan({
        name: 'Registration Counter',
        detail: 'Ground Floor, Main Block',
        floor: 0,
        building: 'Main Block',
        counter: 'R1-R8',
        room: 'OPD Reception',
        requiredDocs: ['Photo ID (Aadhaar / Passport / Voter ID)', 'Referral letter (if any)'],
        optionalDocs: ['Insurance card'],
        tips: ['Open Mon–Sat 7:00 AM – 8:00 PM', 'You will receive an OPD Card valid for 3 months']
      }, context.accessibilityMode, queue?.currentWait || 18);

      return {
        message: `Welcome to **NovaCare Multispeciality Hospital**! 🏥\n\nFor **first-time visitors**, here's what to do:\n\n**Registration Counter is on the Ground Floor, Main Block.**\n\n📋 **What you'll need:**\n✓ Valid photo ID (Aadhaar, Passport, PAN, etc.)\n✓ Referral letter (if any)\n✓ Insurance card (if applicable)\n\n⏱️ **Current Registration Wait:** ${formatQueueStatus(queue?.currentWait || 18, 'moderate')}\n\n🔢 **Registration Counters:** R1 to R8 are open (Mon–Sat, 7:00 AM – 8:00 PM)\n\nAfter registration, you'll receive your **OPD Card** and a token number for your department.`,
        navigationPlan: plan,
        suggestions: ['Start Journey', 'I have an appointment', 'Show Hospital Map'],
        intent: intentResult.intent
      };
    }

    case 'billing': {
      const queue = get_queue_status('billing');
      const plan = buildFacilityNavigationPlan({
        name: 'Billing & Accounts',
        detail: 'Ground Floor, Main Block (Near Entrance)',
        floor: 0,
        building: 'Main Block',
        counter: 'B1 & B2',
        room: 'Finance Desk',
        requiredDocs: ['Hospital OPD Card / Patient ID', 'Prescription or Test Requisition'],
        optionalDocs: ['Insurance Card / Pre-auth form'],
        tips: ['UPI, Cards, Cash & Cashless Mediclaim accepted']
      }, context.accessibilityMode, queue?.currentWait || 22);

      return {
        message: `**Billing & Accounts** at NovaCare:\n\n📍 **Ground Floor, Main Block — Counter B1 & B2**\n⏰ **Hours:** 7:00 AM – 9:00 PM (weekdays), 8:00 AM – 6:00 PM (weekends)\n⏱️ **Current Wait:** ${formatQueueStatus(queue?.currentWait || 22, 'moderate')}\n\n**Payment modes accepted:**\n💳 Credit/Debit Card\n📱 UPI (Google Pay, PhonePe, Paytm)\n🏦 NEFT/RTGS\n💵 Cash\n🏥 Insurance/Mediclaim\n\n📋 **Bring:** Hospital ID, discharge papers (if applicable), all original bills`,
        navigationPlan: plan,
        suggestions: ['Show on Map', 'Insurance Desk', 'Discharge Process'],
        intent: intentResult.intent
      };
    }

    case 'pharmacy': {
      const queue = get_queue_status('pharmacy');
      const plan = buildFacilityNavigationPlan({
        name: 'Hospital Pharmacy',
        detail: 'Ground Floor, Main Block (24/7)',
        floor: 0,
        building: 'Main Block',
        counter: 'PH1 & PH2',
        room: 'Central Pharmacy',
        requiredDocs: ["Doctor's original prescription", 'Hospital ID / OPD Card'],
        optionalDocs: ['Insurance card (for cashless meds)'],
        tips: ['Open 24/7 including emergency night hours', 'Generic medicines available at Jan Aushadhi counter']
      }, context.accessibilityMode, queue?.currentWait || 8);

      return {
        message: `**NovaCare Hospital Pharmacy** 💊\n\n📍 **Ground Floor, Main Block — Counter PH1 & PH2**\n⏰ **Hours:** 24/7 (including nights and weekends)\n⏱️ **Current Wait:** ${queue ? formatQueueStatus(queue.currentWait, queue.status) : '~8 min'}\n\n📋 **What to bring:**\n✓ Doctor's prescription (original)\n✓ Hospital OPD card\n✓ Insurance card (for cashless medications)\n\n💡 **Tip:** For generic medicines at lower cost, ask for the **Jan Aushadhi** counter next to PH2.`,
        navigationPlan: plan,
        suggestions: ['Show on Map', 'Insurance Query', 'Mark Journey Step Complete'],
        intent: intentResult.intent
      };
    }

    case 'insurance': {
      const plan = buildFacilityNavigationPlan({
        name: 'Insurance & TPA Helpdesk',
        detail: 'Ground Floor, Main Block (Next to Billing)',
        floor: 0,
        building: 'Main Block',
        counter: 'I1 & I2',
        room: 'TPA Lounge',
        requiredDocs: ['Health Insurance Card / Policy Number', "Doctor's Recommendation / Admission Note", 'Patient Photo ID'],
        optionalDocs: ['Past 3 years policy copies', 'Initial Consultation Slip'],
        tips: ['Cashless claims processing: Star Health, HDFC ERGO, Bajaj, PMJAY, CGHS']
      }, context.accessibilityMode, 15);

      return {
        message: `**Insurance & TPA Desk** at NovaCare:\n\n📍 **Ground Floor, Main Block — Counter I1 & I2** (Adjacent to Billing)\n⏰ **Hours:** 8:00 AM – 7:00 PM (weekdays)\n\n**Accepted Insurance:**\n• Star Health Insurance\n• Bajaj Allianz\n• HDFC ERGO\n• New India Assurance\n• United India Insurance\n• CGHS / ESIC\n• Ayushman Bharat (PMJAY)\n\n📋 **Pre-authorization documents:**\n✓ Insurance policy card\n✓ Doctor's admission note\n✓ Hospital ID\n\n📞 **TPA Helpdesk:** +91 98765 43250`,
        navigationPlan: plan,
        suggestions: ['Show on Map', 'Billing Counter', 'Discharge Process'],
        intent: intentResult.intent
      };
    }

    case 'discharge': {
      const plan = buildFacilityNavigationPlan({
        name: 'Discharge Desk & Billing',
        detail: '1st Floor & Ground Floor Counter B1',
        floor: 1,
        building: 'Main Block',
        counter: 'D1 / Nursing Station',
        room: 'Discharge Coordination',
        requiredDocs: ['Discharge Summary Note', 'Hospital Clearance Card', 'All Pharmacy Slips'],
        optionalDocs: ['Insurance Pre-Auth Discharge Slip'],
        tips: ['Clear billing and pharmacy first before final security exit']
      }, context.accessibilityMode, 20);

      return {
        message: `**Discharge Process** at NovaCare:\n\n📋 **Step-by-step:**\n\n**Step 1** — Doctor issues discharge summary (from your ward/floor)\n**Step 2** — Collect discharge papers from the **Nursing Station** on your floor\n**Step 3** — Visit **Billing Counter (Ground Floor, B1)** to clear dues\n**Step 4** — If insured, visit **Insurance Desk (Counter I1)** for cashless settlement\n**Step 5** — Collect medicines from **Pharmacy (PH1)**\n**Step 6** — Exit via Main Entrance — Security will verify your discharge papers\n\n⏱️ **Typical discharge time:** 2–4 hours after doctor's order\n📞 **Discharge Helpdesk:** +91 98765 43260`,
        navigationPlan: plan,
        suggestions: ['Navigate to Billing', 'Navigate to Pharmacy', 'Insurance Settlement'],
        intent: intentResult.intent
      };
    }

    case 'hospital_facilities': {
      return {
        message: `**NovaCare Hospital Facilities:**\n\n🍽️ **Cafeteria** — Ground Floor, North Wing (7:00 AM – 10:00 PM)\n🚻 **Restrooms** — On every floor near elevator\n🏧 **ATM** — Main Entrance, Left Side (24/7)\n🅿️ **Parking** — Basement (B1 & B2) and Open Parking Area\n♿ **Wheelchair** — Available at Main Entrance (free of charge)\n🛗 **Elevators** — A, B, C, D, E (located near main corridor)\n📶 **Free Wi-Fi** — Available throughout the hospital (Network: NovaCare-Guest)\n🛒 **Medical Stores** — Pharmacy (24/7) and General Store (8 AM – 8 PM)\n🏥 **Help Desk** — Main Entrance, 24/7`,
        suggestions: ['Parking Information', 'Cafeteria Location', 'Wheelchair Request'],
        intent: intentResult.intent
      };
    }

    case 'medical_records': {
      return {
        message: `📄 **Medical Report Sharing & Records Portal**\n\nYou can securely upload your diagnostic reports (Blood tests, MRI/CT scans, X-rays, prescriptions) and share them directly with your attending doctor.\n\n**Features available:**\n• 📷 Take a photo or upload PDF/images\n• 🤖 Instant AI document understanding & parameter extraction\n• 👨‍⚕️ Select specific doctor to share with\n• 🔒 Patient-controlled consent & confidentiality\n\nClick **"Share Medical Report"** below to get started!`,
        suggestions: ['Share Medical Report', 'View My Shared Reports', 'View Appointments'],
        intent: intentResult.intent
      };
    }

    case 'patient_vitals': {
      try {
        const fs = require('fs');
        const path = require('path');
        const vitalsPath = path.join(__dirname, '../data/vitals.json');
        const patientsPath = path.join(__dirname, '../data/patients.json');

        let allVitals: any[] = [];
        let allPatients: any[] = [];

        if (fs.existsSync(vitalsPath)) {
          allVitals = JSON.parse(fs.readFileSync(vitalsPath, 'utf-8'));
        }
        if (fs.existsSync(patientsPath)) {
          allPatients = JSON.parse(fs.readFileSync(patientsPath, 'utf-8'));
        }

        // Determine target patient with strict authentication check
        let targetPatientId = context.user?.patientId;
        if (!targetPatientId && context.user?.email) {
          const matched = allPatients.find(p => p.email?.toLowerCase() === context.user?.email?.toLowerCase());
          if (matched) targetPatientId = matched.patientId;
        }

        if (!context.user || !targetPatientId) {
          return {
            message: "🔒 **Authentication Required**\n\nClinical vitals and measurements are protected personal medical health records. Please log in to your NovaCare patient account to view your clinical vitals and personalized BMI information.",
            suggestions: ['Log In to Patient Account', 'Calculate General BMI', 'Book OPD Consultation'],
            intent: intentResult.intent
          };
        }

        const patientRecord = allPatients.find(p => p.patientId === targetPatientId || p.legacyPatientId === targetPatientId);
        const patientVitals = allVitals
          .filter(v => v.patientId === targetPatientId || v.legacyPatientId === targetPatientId || (patientRecord && (v.patientId === patientRecord.patientId || v.legacyPatientId === patientRecord.legacyPatientId)))
          .sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime());

        const latest = patientVitals[0];

        if (!latest || !latest.height_cm || !latest.weight_kg) {
          return {
            message: "I don't have a recent height and weight record for you. Please visit our OPD nursing counter or consult your doctor to record your latest clinical measurements.",
            suggestions: ['Book Consultation', 'View OPD Counters', 'Find Nursing Station'],
            intent: intentResult.intent
          };
        }

        const recDate = new Date(latest.recorded_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        const pediatricNote = latest.is_pediatric ? "\n\n⚠️ *Pediatric record: Age-specific BMI interpretation required.*" : "";

        return {
          message: `Your latest recorded BMI is **${latest.bmi}**.\n\n📊 **Clinical Measurements:**\n• **Height:** ${latest.height_cm} cm\n• **Weight:** ${latest.weight_kg} kg\n• **BMI Category:** ${latest.bmi_category}\n• **Blood Pressure:** ${latest.blood_pressure_systolic}/${latest.blood_pressure_diastolic} mmHg\n• **Heart Rate:** ${latest.heart_rate} bpm\n• **SpO₂:** ${latest.spo2}%\n• **Temperature:** ${latest.temperature} °F\n\n🕒 *Last recorded on ${recDate} by ${latest.recorded_by_name || 'Attending Physician'}.*${pediatricNote}\n\nℹ️ *Note: BMI is a screening measure and should be interpreted by a qualified healthcare professional.*`,
          suggestions: ['View My Vitals', 'Book Doctor Consult', 'Check BP & Pulse'],
          intent: intentResult.intent
        };
      } catch (err) {
        return {
          message: "Unable to retrieve clinical vitals at this time. Please check your patient profile.",
          suggestions: ['View Profile', 'Hospital Help Desk'],
          intent: intentResult.intent
        };
      }
    }

    case 'follow_up': {
      return {
        message: `Welcome back to NovaCare! 😊 For a **follow-up visit:**\n\n**If you have an appointment:**\nGo directly to the department — no need to register again (your OPD card is valid for 3 months).\n\n**If you need a new slot:**\nVisit the **OPD Appointment Counter** on Ground Floor or call **+91 98765 43200**.\n\n**If you need to collect reports:**\nReport Collection is at the **Pathology Lab, Counter L1-C** (Ground Floor, Diagnostic Block).\n\nCurrent appointments show: **Dr. Ananya Sharma, Cardiology, Today 4:30 PM (Token: C-42)**`,
        suggestions: ['Share Medical Report', 'View My Appointments', 'Navigate to Appointment', 'Collect Reports'],
        intent: intentResult.intent
      };
    }

    case 'unclear':
    default: {
      // Try a fallback search
      const searchResults = search_all(userMessage);
      const hasResults = searchResults.departments.length > 0 || searchResults.services.length > 0 || searchResults.doctors.length > 0;

      if (hasResults) {
        const found = [
          ...searchResults.departments.map(d => `🏥 **${d.name}** — Floor ${d.floor}, ${d.building}`),
          ...searchResults.services.map(s => `🔬 **${s.name}** — Floor ${s.floor}, Counter ${s.counter}`),
          ...searchResults.doctors.map(d => `👨‍⚕️ **${d.name}** — ${d.title}`)
        ].slice(0, 4);

        return {
          message: `Here's what I found for "${userMessage}" at NovaCare:\n\n${found.join('\n')}`,
          suggestions: [searchResults.departments[0]?.name, searchResults.services[0]?.name, 'Show Hospital Map', 'Talk to Help Desk'].filter(Boolean) as string[],
          intent: intentResult.intent
        };
      }

      return {
        message: `I'm not completely sure what you need. Are you trying to:\n\n1. 🏥 **Find a department** (Cardiology, Radiology, etc.)\n2. 👨‍⚕️ **Find a doctor** by name or specialty\n3. 🔬 **Find a medical test** (MRI, ECG, Blood Test)\n4. 📅 **View your appointment**\n5. 💊 **Find the Pharmacy or Billing**\n6. 🚨 **Get emergency help**\n\nOr try describing your need in simple words like:\n*"I need an ECG"* or *"I have an appointment with Dr. Sharma"*`,
        suggestions: ['Find a Department', 'Find a Doctor', 'Find a Test', 'View Appointments', 'Emergency Help'],
        intent: intentResult.intent
      };
    }
  }
}
