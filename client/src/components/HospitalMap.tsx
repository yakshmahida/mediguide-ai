import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MapPin, Navigation, Info, Clock, User, ArrowRight,
  Accessibility, Building2, Stethoscope, AlertTriangle,
  ChevronRight, Sparkles, CheckCircle2, Compass
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAgentStore } from '../store/agentStore';

interface RoomData {
  id: string;
  roomCode: string;
  label: string;
  doctorName?: string;
  category: 'opd' | 'diagnostic' | 'emergency' | 'lounge' | 'elevator' | 'facility';
  x: number;
  y: number;
  w: number;
  h: number;
  floor: number;
  description: string;
}

const CATEGORY_STYLES = {
  opd: {
    fill: '#F0FDF4',
    stroke: '#16A34A',
    text: '#14532D',
    badge: 'OPD Clinic',
    badgeBg: '#DCFCE7',
    badgeText: '#15803D'
  },
  diagnostic: {
    fill: '#EFF6FF',
    stroke: '#2563EB',
    text: '#1E3A8A',
    badge: 'Diagnostic Lab',
    badgeBg: '#DBEAFE',
    badgeText: '#1D4ED8'
  },
  emergency: {
    fill: '#FFF1F2',
    stroke: '#E11D48',
    text: '#881337',
    badge: 'Critical Care / ICU',
    badgeBg: '#FFE4E6',
    badgeText: '#BE123C'
  },
  lounge: {
    fill: '#FEF3C7',
    stroke: '#D97706',
    text: '#78350F',
    badge: 'Waiting Lounge',
    badgeBg: '#FDE68A',
    badgeText: '#B45309'
  },
  elevator: {
    fill: '#F8FAFC',
    stroke: '#64748B',
    text: '#334155',
    badge: 'Transit Lift',
    badgeBg: '#E2E8F0',
    badgeText: '#475569'
  },
  facility: {
    fill: '#F5F3FF',
    stroke: '#7C3AED',
    text: '#4C1D95',
    badge: 'Hospital Service',
    badgeBg: '#EDE9FE',
    badgeText: '#6D28D9'
  }
};

const ARCHITECTURAL_FLOORS: Record<number, {
  name: string;
  subtitle: string;
  wing: string;
  rooms: RoomData[];
}> = {
  0: {
    name: 'Ground Floor (G)',
    subtitle: 'Emergency Trauma, Central Registration & Pathology',
    wing: 'Main Hospital Atrium',
    rooms: [
      { id: 'main_entrance', roomCode: 'GATE 1', label: 'Main Entrance & Reception', category: 'facility', x: 210, y: 355, w: 180, h: 45, floor: 0, description: 'Hospital main lobby, inquiry counter, security & wheelchair pickup' },
      { id: 'registration', roomCode: 'R1-R8', label: 'Central Registration Desks', category: 'facility', x: 40, y: 220, w: 150, h: 90, floor: 0, description: 'Patient registration, OPD appointment check-in and token generation' },
      { id: 'billing', roomCode: 'B1-B4', label: 'Billing & Cashier', category: 'facility', x: 40, y: 325, w: 150, h: 75, floor: 0, description: 'Consultation payments, insurance clearance, and discharge billing' },
      { id: 'emergency', roomCode: 'ER-01', label: 'Emergency Trauma Center', category: 'emergency', x: 410, y: 50, w: 150, h: 140, floor: 0, description: '24/7 acute trauma care, triage resuscitation unit, and ambulance dock' },
      { id: 'gen_med', roomCode: 'G-10', label: 'General Medicine OPD', doctorName: 'Dr. Vivek Sharma', category: 'opd', x: 40, y: 50, w: 150, h: 140, floor: 0, description: 'Primary health consultations, preventive check-ups, and internal medicine' },
      { id: 'pharmacy', roomCode: 'PH-01', label: 'Central Pharmacy (24/7)', category: 'facility', x: 410, y: 220, w: 150, h: 90, floor: 0, description: 'Hospital dispensary for outpatient prescriptions and medical supplies' },
      { id: 'pathology', roomCode: 'LAB-G', label: 'Pathology Specimen Lab', doctorName: 'Dr. Neha Patel', category: 'diagnostic', x: 410, y: 325, w: 150, h: 75, floor: 0, description: 'Blood sampling, urine collection, and automated hematology analyzers' },
      { id: 'lounge_g', roomCode: 'LOUNGE', label: 'Atrium Waiting Lounge', category: 'lounge', x: 230, y: 150, w: 140, h: 100, floor: 0, description: 'Seating capacity: 60 patients with live queue display monitors' },
      { id: 'lift_a_0', roomCode: 'LIFT A', label: 'Elevator Bank A', category: 'elevator', x: 230, y: 60, w: 65, h: 65, floor: 0, description: 'High-speed passenger & wheelchair accessible elevator to Floors G–4' },
      { id: 'lift_b_0', roomCode: 'LIFT B', label: 'Elevator Bank B', category: 'elevator', x: 305, y: 60, w: 65, h: 65, floor: 0, description: 'Stretcher & bed transfer elevator to all critical care floors' },
    ]
  },
  1: {
    name: '1st Floor — Pediatrics & Outpatient Care',
    subtitle: 'Children’s Health, Vaccination & Sample Collection',
    wing: 'Children & Family Block',
    rooms: [
      { id: 'pediatrics_opd', roomCode: 'Room 101', label: 'Pediatrics OPD Clinic', doctorName: 'Dr. Meera Iyer', category: 'opd', x: 40, y: 50, w: 160, h: 140, floor: 1, description: 'Comprehensive healthcare for infants, toddlers, children and adolescents' },
      { id: 'vaccination', roomCode: 'Room 104', label: 'Pediatric Immunization', category: 'facility', x: 40, y: 220, w: 160, h: 90, floor: 1, description: 'Childhood vaccines, growth tracking, and wellness records' },
      { id: 'pediatric_icu', roomCode: 'PICU', label: 'Pediatric ICU & NICU', category: 'emergency', x: 40, y: 325, w: 160, h: 75, floor: 1, description: 'Intensive monitoring and neonatal incubators' },
      { id: 'insurance_desk', roomCode: 'TPA-1', label: 'Insurance & TPA Helpdesk', category: 'facility', x: 400, y: 50, w: 160, h: 110, floor: 1, description: 'Cashless claims pre-authorization and government scheme processing' },
      { id: 'sample_suite', roomCode: 'Room 108', label: 'Sample Collection Suite', category: 'diagnostic', x: 400, y: 180, w: 160, h: 100, floor: 1, description: 'Fast-track blood draws and pediatric sample processing' },
      { id: 'xray_1', roomCode: 'XRAY-1', label: 'Digital X-Ray Suite', category: 'diagnostic', x: 400, y: 300, w: 160, h: 100, floor: 1, description: 'Low-dose pediatric and chest radiography' },
      { id: 'lounge_1', roomCode: 'LOUNGE', label: 'Kids & Family Play Area', category: 'lounge', x: 230, y: 160, w: 140, h: 120, floor: 1, description: 'Child-friendly waiting lounge with games and feeding room' },
      { id: 'lift_a_1', roomCode: 'LIFT A', label: 'Elevator Bank A', category: 'elevator', x: 230, y: 60, w: 65, h: 65, floor: 1, description: 'Passenger lift connecting to Ground and upper clinical floors' },
      { id: 'lift_b_1', roomCode: 'LIFT B', label: 'Elevator Bank B', category: 'elevator', x: 305, y: 60, w: 65, h: 65, floor: 1, description: 'Bed & wheelchair accessible elevator' },
    ]
  },
  2: {
    name: '2nd Floor — Radiology, Orthopedics & ENT',
    subtitle: 'Diagnostic Imaging, Bone Joint Center & Dermatology',
    wing: 'Diagnostic & Surgical Wing',
    rooms: [
      { id: 'orthopedics', roomCode: 'Room 201', label: 'Orthopedics & Joint Clinic', doctorName: 'Dr. Rajiv Mehta', category: 'opd', x: 40, y: 50, w: 160, h: 140, floor: 2, description: 'Bone fractures, joint replacements, sports injury, and spine assessment' },
      { id: 'ent_clinic', roomCode: 'Room 205', label: 'ENT & Audiology Clinic', doctorName: 'Dr. Sanjay Gupta', category: 'opd', x: 40, y: 220, w: 160, h: 90, floor: 2, description: 'Ear examination, endoscopic sinus care, and hearing assessment' },
      { id: 'dermatology', roomCode: 'Room 208', label: 'Dermatology & Skin Clinic', doctorName: 'Dr. Pooja Reddy', category: 'opd', x: 40, y: 325, w: 160, h: 75, floor: 2, description: 'Skin disorders, allergy diagnostics, and clinical dermatology' },
      { id: 'mri_suite', roomCode: 'MRI-3T', label: '3 Tesla MRI Scanner Suite', category: 'diagnostic', x: 400, y: 50, w: 160, h: 120, floor: 2, description: 'High-definition neuro, spine, and musculoskeletal MRI imaging' },
      { id: 'ct_suite', roomCode: 'CT-128', label: '128-Slice CT Scanner Suite', category: 'diagnostic', x: 400, y: 190, w: 160, h: 100, floor: 2, description: 'Full body computed tomography, contrast studies & angiograms' },
      { id: 'usg_suite', roomCode: 'USG-02', label: 'Ultrasound & Doppler Lab', category: 'diagnostic', x: 400, y: 310, w: 160, h: 90, floor: 2, description: 'Abdominal sonography and color vascular doppler evaluation' },
      { id: 'lounge_2', roomCode: 'LOUNGE', label: 'Radiology Waiting Area', category: 'lounge', x: 230, y: 160, w: 140, h: 120, floor: 2, description: 'Comfortable waiting area with gown change rooms' },
      { id: 'lift_a_2', roomCode: 'LIFT A', label: 'Elevator Bank A', category: 'elevator', x: 230, y: 60, w: 65, h: 65, floor: 2, description: 'High-speed elevator' },
      { id: 'lift_b_2', roomCode: 'LIFT B', label: 'Elevator Bank B', category: 'elevator', x: 305, y: 60, w: 65, h: 65, floor: 2, description: 'Stretcher transfer elevator' },
    ]
  },
  3: {
    name: '3rd Floor — Cardiology Center & Cardiac ICU',
    subtitle: 'Heart Specialist Clinics, ECG, Echo & Cath Lab',
    wing: 'Cardiac Sciences Block',
    rooms: [
      { id: 'cardiology_opd', roomCode: 'Room 305', label: 'Cardiology Specialist Clinic', doctorName: 'Dr. Suresh Kumar', category: 'opd', x: 40, y: 50, w: 160, h: 140, floor: 3, description: 'Hypertension, coronary artery disease, heart rhythm, and preventive cardiology' },
      { id: 'cicu', roomCode: 'CICU', label: 'Cardiac Intensive Care (CICU)', category: 'emergency', x: 40, y: 220, w: 160, h: 90, floor: 3, description: '24/7 post-angioplasty and acute coronary syndrome intensive care' },
      { id: 'cardio_ward', roomCode: 'Ward 3B', label: 'Cardiology Inpatient Ward', category: 'facility', x: 40, y: 325, w: 160, h: 75, floor: 3, description: 'Private recovery suites and post-procedure telemetry monitoring' },
      { id: 'ecg_room', roomCode: 'Room 302', label: '12-Lead ECG Diagnostics', category: 'diagnostic', x: 400, y: 50, w: 160, h: 80, floor: 3, description: 'Digital resting ECG and arrhythmia rhythm rhythm strip analysis' },
      { id: 'echo_suite', roomCode: 'Room 304', label: '2D/3D Echocardiography', category: 'diagnostic', x: 400, y: 145, w: 160, h: 80, floor: 3, description: 'Color Doppler heart ultrasound and valve function assessment' },
      { id: 'stress_suite', roomCode: 'TMT Lab', label: 'Treadmill Stress Test (TMT)', category: 'diagnostic', x: 400, y: 240, w: 160, h: 75, floor: 3, description: 'Exercise stress test and Holter rhythm recorder fitting' },
      { id: 'cath_lab', roomCode: 'CATH-1', label: 'Advanced Cath Lab Unit', category: 'emergency', x: 400, y: 330, w: 160, h: 70, floor: 3, description: 'Coronary angiography, angioplasty, and pacemaker implants' },
      { id: 'lounge_3', roomCode: 'LOUNGE', label: 'Cardiac Waiting Lounge', category: 'lounge', x: 230, y: 160, w: 140, h: 120, floor: 3, description: 'Quiet waiting lounge with blood pressure screening station' },
      { id: 'lift_a_3', roomCode: 'LIFT A', label: 'Elevator Bank A', category: 'elevator', x: 230, y: 60, w: 65, h: 65, floor: 3, description: 'Direct lift to Cardiology, ICU and Ground floor' },
      { id: 'lift_b_3', roomCode: 'LIFT B', label: 'Elevator Bank B', category: 'elevator', x: 305, y: 60, w: 65, h: 65, floor: 3, description: 'Emergency stretcher transport elevator' },
    ]
  },
  4: {
    name: '4th Floor — Neurology & Gynecology',
    subtitle: 'Brain & Spine Institute, Obstetrics & Maternity Suite',
    wing: 'Neuro & Women’s Health Block',
    rooms: [
      { id: 'neurology_opd', roomCode: 'Room 402', label: 'Neurology & Stroke Clinic', doctorName: 'Dr. Ananya Sharma', category: 'opd', x: 40, y: 50, w: 160, h: 140, floor: 4, description: 'Migraine, epilepsy, neuropathy, Parkinson’s, and neuro-rehabilitation' },
      { id: 'neuro_icu', roomCode: 'NICU-4', label: 'Neuro Intensive Care Unit', category: 'emergency', x: 40, y: 220, w: 160, h: 90, floor: 4, description: 'Acute stroke management, intracranial pressure and neuro monitoring' },
      { id: 'eeg_lab', roomCode: 'EEG-01', label: 'Digital Video EEG Suite', category: 'diagnostic', x: 40, y: 325, w: 160, h: 75, floor: 4, description: 'Brain wave electroencephalography and sleep study diagnostics' },
      { id: 'gynae_opd', roomCode: 'Room 410', label: 'Gynecology & Maternity Clinic', doctorName: 'Dr. Sunita Rao', category: 'opd', x: 400, y: 50, w: 160, h: 110, floor: 4, description: 'Antenatal care, women’s wellness, and high-risk pregnancy management' },
      { id: 'labour_ward', roomCode: 'LDR-Suite', label: 'Labour & Delivery Suite', category: 'emergency', x: 400, y: 180, w: 160, h: 100, floor: 4, description: 'Private birthing suites, baby warmers, and neonatal resuscitation' },
      { id: 'maternity_ward', roomCode: 'Ward 4B', label: 'Postnatal Maternity Suites', category: 'facility', x: 400, y: 300, w: 160, h: 100, floor: 4, description: 'Post-delivery mother & child recovery rooms' },
      { id: 'lounge_4', roomCode: 'LOUNGE', label: 'Visitor Waiting Lounge', category: 'lounge', x: 230, y: 160, w: 140, h: 120, floor: 4, description: 'Family waiting area with coffee counter and consult rooms' },
      { id: 'lift_a_4', roomCode: 'LIFT A', label: 'Elevator Bank A', category: 'elevator', x: 230, y: 60, w: 65, h: 65, floor: 4, description: 'Passenger elevator' },
      { id: 'lift_b_4', roomCode: 'LIFT B', label: 'Elevator Bank B', category: 'elevator', x: 305, y: 60, w: 65, h: 65, floor: 4, description: 'Service and bed elevator' },
    ]
  }
};

export default function HospitalMap() {
  const { activeFloor, setActiveFloor, setHighlightedDepartment } = useAgentStore();
  const [hoveredRoom, setHoveredRoom] = useState<RoomData | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<RoomData | null>(null);
  const navigate = useNavigate();

  const currentFloorData = ARCHITECTURAL_FLOORS[activeFloor] || ARCHITECTURAL_FLOORS[0];
  const rooms = currentFloorData.rooms;

  const handleRoomClick = (room: RoomData) => {
    setSelectedRoom(room);
  };

  const handleRouteToRoom = (room: RoomData) => {
    navigate('/assistant', {
      state: {
        initialMessage: `How do I get to ${room.label} (${room.roomCode}) on Floor ${room.floor === 0 ? 'G' : room.floor}?`
      }
    });
  };

  return (
    <div className="space-y-5 font-sans">
      {/* 1. Floor Selector Segmented Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
        {[0, 1, 2, 3, 4].map(floor => {
          const isSelected = activeFloor === floor;
          const floorMeta = ARCHITECTURAL_FLOORS[floor];
          return (
            <button
              key={floor}
              onClick={() => {
                setActiveFloor(floor);
                setSelectedRoom(null);
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border shadow-xs ${
                isSelected
                  ? 'bg-[#125B50] text-white border-[#125B50] shadow-sm font-extrabold ring-2 ring-[#125B50]/20'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Building2 className={`w-3.5 h-3.5 ${isSelected ? 'text-teal-200' : 'text-slate-400'}`} />
              <span>{floorMeta.name}</span>
            </button>
          );
        })}
      </div>

      {/* 2. Interactive Architectural Map Card */}
      <div className="card bg-white border border-slate-200 rounded-3xl p-5 sm:p-7 shadow-xs space-y-4">
        {/* Floor Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-[#125B50] border border-teal-200 text-[10px] font-extrabold uppercase tracking-wider">
                {currentFloorData.wing}
              </span>
              <h3 className="font-extrabold text-base text-slate-900">{currentFloorData.name}</h3>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">{currentFloorData.subtitle}</p>
          </div>

          <div className="text-[11px] text-slate-400 font-semibold flex items-center gap-1 self-start sm:self-auto">
            <Compass className="w-3.5 h-3.5 text-[#125B50]" />
            <span>Interactive Floor Plan · Click any room to route</span>
          </div>
        </div>

        {/* SVG Architectural Canvas */}
        <div className="relative bg-[#F8FAFC] rounded-2xl border border-slate-200/80 p-4 sm:p-6 flex items-center justify-center overflow-hidden">
          <svg
            viewBox="0 0 600 420"
            className="w-full max-w-2xl h-auto select-none"
          >
            {/* Outer Hospital Building Shell */}
            <rect
              x="20"
              y="20"
              width="560"
              height="380"
              rx="20"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="2"
            />

            {/* Central Main Hospital Corridors */}
            {/* North-South Central Corridor */}
            <rect x="210" y="25" width="180" height="370" fill="#F1F5F9" />
            <line x1="300" y1="30" x2="300" y2="390" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="6 6" />

            {/* East-West Cross Corridor */}
            <rect x="25" y="200" width="550" height="40" fill="#F1F5F9" />
            <line x1="30" y1="220" x2="570" y2="220" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="6 6" />

            {/* Corridor Directional Arrows / Walkway Labels */}
            <text x="300" y="40" textAnchor="middle" fill="#94A3B8" fontSize="9" fontWeight="bold" letterSpacing="2">▲ NORTH WING ▲</text>
            <text x="300" y="395" textAnchor="middle" fill="#94A3B8" fontSize="9" fontWeight="bold" letterSpacing="2">▼ MAIN ENTRANCE / SOUTH ▼</text>
            <text x="50" y="224" textAnchor="middle" fill="#94A3B8" fontSize="8" fontWeight="bold">◀ WEST</text>
            <text x="550" y="224" textAnchor="middle" fill="#94A3B8" fontSize="8" fontWeight="bold">EAST ▶</text>

            {/* Render Architectural Rooms */}
            {rooms.map(room => {
              const style = CATEGORY_STYLES[room.category] || CATEGORY_STYLES.opd;
              const isHovered = hoveredRoom?.id === room.id;
              const isSelected = selectedRoom?.id === room.id;

              return (
                <g
                  key={room.id}
                  onClick={() => handleRoomClick(room)}
                  onMouseEnter={() => setHoveredRoom(room)}
                  onMouseLeave={() => setHoveredRoom(null)}
                  className="cursor-pointer transition-all duration-150"
                >
                  {/* Room Box */}
                  <rect
                    x={room.x}
                    y={room.y}
                    width={room.w}
                    height={room.h}
                    rx="12"
                    fill={isSelected ? '#E0F2FE' : isHovered ? '#FFFFFF' : style.fill}
                    stroke={isSelected ? '#0284C7' : isHovered ? '#0F172A' : style.stroke}
                    strokeWidth={isSelected ? 3 : isHovered ? 2.5 : 1.5}
                    className="transition-all"
                  />

                  {/* Room Code Badge */}
                  <rect
                    x={room.x + 8}
                    y={room.y + 8}
                    width={Math.min(room.w - 16, 68)}
                    height="18"
                    rx="5"
                    fill={style.badgeBg}
                  />
                  <text
                    x={room.x + 12}
                    y={room.y + 20}
                    fill={style.badgeText}
                    fontSize="9"
                    fontWeight="800"
                    className="pointer-events-none font-mono"
                  >
                    {room.roomCode}
                  </text>

                  {/* Room Label (Multiline support) */}
                  <text
                    x={room.x + 10}
                    y={room.y + 40}
                    fill={style.text}
                    fontSize="11"
                    fontWeight="700"
                    className="pointer-events-none"
                  >
                    {room.label.length > 22 ? room.label.slice(0, 20) + '..' : room.label}
                  </text>

                  {/* Optional Doctor Subtitle */}
                  {room.doctorName && (
                    <text
                      x={room.x + 10}
                      y={room.y + 56}
                      fill="#64748B"
                      fontSize="9"
                      fontWeight="600"
                      className="pointer-events-none"
                    >
                      {room.doctorName}
                    </text>
                  )}

                  {/* Hover / Selected Pulse Dot */}
                  {(isHovered || isSelected) && (
                    <circle
                      cx={room.x + room.w - 14}
                      cy={room.y + 14}
                      r="4"
                      fill="#125B50"
                      className="animate-pulse"
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* 3. Selected / Hovered Room Inspector Panel */}
        <AnimatePresence mode="wait">
          {(selectedRoom || hoveredRoom) && (
            <motion.div
              key={selectedRoom?.id || hoveredRoom?.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-white border border-slate-200 text-[#125B50]">
                    {(selectedRoom || hoveredRoom)?.roomCode}
                  </span>
                  <span className="font-extrabold text-sm text-slate-900 truncate">
                    {(selectedRoom || hoveredRoom)?.label}
                  </span>
                  {(selectedRoom || hoveredRoom)?.doctorName && (
                    <span className="text-xs text-slate-500 font-semibold hidden md:inline">
                      · {(selectedRoom || hoveredRoom)?.doctorName}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 leading-snug">
                  {(selectedRoom || hoveredRoom)?.description}
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto flex-shrink-0">
                <button
                  onClick={() => handleRouteToRoom((selectedRoom || hoveredRoom)!)}
                  className="btn-primary text-xs py-2 px-4 font-bold flex items-center gap-1.5 shadow-xs"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Navigate Here</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 4. Legend & Floor Amenities Row */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-slate-600">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-md bg-[#DCFCE7] border border-[#16A34A]" />
              <span>OPD Clinics</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-md bg-[#DBEAFE] border border-[#2563EB]" />
              <span>Diagnostic Labs</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-md bg-[#FFE4E6] border border-[#E11D48]" />
              <span>ICU & Critical Care</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-md bg-[#FDE68A] border border-[#D97706]" />
              <span>Waiting Lounge</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-md bg-[#E2E8F0] border border-[#64748B]" />
              <span>Elevators / Lifts</span>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 font-bold">
            {rooms.length} facilities on this floor
          </div>
        </div>
      </div>
    </div>
  );
}
