// Navigation Engine — builds personalized step-by-step navigation plans
import { Department, Service } from './hospitalTools';
import routes from '../data/routes.json';

export interface NavigationStep {
  stepNumber: number;
  location: string;
  instruction: string;
  type: 'entrance' | 'walk' | 'elevator' | 'stairs' | 'counter' | 'destination' | 'emergency';
  floor?: number;
  building?: string;
  estimatedTime: number;
  icon?: string;
}

export interface NavigationPlan {
  destination: string;
  destinationDetail: string;
  floor: number;
  building: string;
  room: string;
  counter: string;
  steps: NavigationStep[];
  totalWalkTime: number;
  queueWaitTime: number;
  totalEstimatedTime: number;
  requiredDocuments: string[];
  optionalDocuments: string[];
  appointmentRequired: boolean;
  emergencyRoute: boolean;
  accessibilityMode: string;
  tips: string[];
}

export function buildNavigationPlan(
  destination: Department | Service,
  type: 'department' | 'service',
  accessibilityMode: string = 'standard',
  queueWaitTime: number = 0
): NavigationPlan {
  const isWheelchair = accessibilityMode === 'wheelchair' || accessibilityMode === 'elderly';
  
  let steps: NavigationStep[] = [];
  let requiredDocs: string[] = [];
  let optionalDocs: string[] = [];
  let totalWalkTime = 0;

  // Base registration step for non-emergency
  const isEmergency = 'id' in destination && destination.id === 'emergency';
  
  if (!isEmergency) {
    steps.push({
      stepNumber: 1,
      location: 'Main Entrance',
      instruction: 'Enter through the main entrance. Proceed to Registration.',
      type: 'entrance',
      floor: 0,
      building: 'Main Block',
      estimatedTime: 1,
      icon: 'entrance'
    });
    
    steps.push({
      stepNumber: 2,
      location: 'Registration Counter — Ground Floor',
      instruction: 'Complete registration and obtain your OPD card and token number.',
      type: 'counter',
      floor: 0,
      building: 'Main Block',
      estimatedTime: 3,
      icon: 'registration'
    });
    totalWalkTime += 4;
  }

  // Build route to destination
  const dept = type === 'department' ? destination as Department : null;
  const svc = type === 'service' ? destination as Service : null;
  
  const floor = dept ? dept.floor : (svc ? svc.floor : 0);
  const building = dept ? dept.building : (svc ? svc.building : 'Main Block');
  const room = dept ? dept.room : (svc ? svc.room : '');
  const counter = dept ? dept.counter : (svc ? svc.counter : '');
  const name = dept ? dept.name : (svc ? svc.name : '');

  if (isEmergency) {
    steps = [
      {
        stepNumber: 1,
        location: 'EMERGENCY — Turn Left at Main Entrance',
        instruction: '⚠️ Do NOT go to Registration. Turn LEFT immediately at the entrance.',
        type: 'emergency',
        floor: 0,
        building: 'Main Block',
        estimatedTime: 0,
        icon: 'emergency'
      },
      {
        stepNumber: 2,
        location: 'Emergency Department — Ground Floor, Left Wing',
        instruction: 'Alert emergency staff immediately. State your symptoms clearly. Call 98765-00000 if you need assistance outside.',
        type: 'destination',
        floor: 0,
        building: 'Main Block',
        estimatedTime: 1,
        icon: 'emergency'
      }
    ];
    totalWalkTime = 1;
    requiredDocs = [];
  } else if (floor === 0 || floor === 1) {
    // Ground/1st floor - direct walk
    steps.push({
      stepNumber: 3,
      location: `${name} — Floor ${floor === 0 ? 'G' : floor}`,
      instruction: `From Registration, ${floor === 0 ? 'walk straight to' : 'walk to staircase or take Elevator to Floor ' + floor + ' then head to'} ${name}. Counter ${counter}.`,
      type: 'walk',
      floor,
      building,
      estimatedTime: 3,
      icon: 'walk'
    });
    steps.push({
      stepNumber: 4,
      location: `${name} Reception — Counter ${counter}`,
      instruction: `Report at Counter ${counter} with your documents. Get your token number.`,
      type: 'destination',
      floor,
      building,
      estimatedTime: 1,
      icon: 'counter'
    });
    totalWalkTime += 4;
  } else {
    // Upper floor — elevator or stairs
    const nearestElevator = dept ? dept.nearestElevator : 'Elevator B';
    const movementType = isWheelchair || accessibilityMode === 'elevator' ? 'elevator' : 'elevator';
    const movementInstruction = isWheelchair
      ? `♿ Accessible route: Take ${nearestElevator} (wheelchair accessible) to Floor ${floor}.`
      : `Take ${nearestElevator} to Floor ${floor}.`;

    steps.push({
      stepNumber: 3,
      location: nearestElevator,
      instruction: movementInstruction,
      type: movementType as 'elevator' | 'stairs',
      floor,
      building,
      estimatedTime: 2,
      icon: 'elevator'
    });
    steps.push({
      stepNumber: 4,
      location: `Floor ${floor} — ${building}`,
      instruction: `Exit elevator and follow signs to ${name}. ${dept?.wing ? `Located in ${dept.wing}.` : ''}`,
      type: 'walk',
      floor,
      building,
      estimatedTime: 3,
      icon: 'walk'
    });
    steps.push({
      stepNumber: 5,
      location: `${name} — Counter ${counter}`,
      instruction: `Report at Counter ${counter} with your prescription and OPD card.`,
      type: 'destination',
      floor,
      building,
      estimatedTime: 1,
      icon: 'counter'
    });
    totalWalkTime += 6;
  }

  // Documents
  if (svc) {
    requiredDocs = svc.requiredDocuments;
    optionalDocs = svc.optionalDocuments;
  } else if (dept) {
    requiredDocs = ['Doctor\'s prescription', 'Hospital OPD Card / ID'];
    optionalDocs = ['Insurance card', 'Previous reports'];
  }

  // Tips
  const tips: string[] = [];
  if (isWheelchair) tips.push('♿ Wheelchair-friendly route selected. All elevators are wheelchair accessible.');
  if (dept?.hours) tips.push(`⏰ Department Hours: ${dept.hours.weekdays}`);
  if (svc?.preparation) tips.push(`📋 Preparation: ${svc.preparation}`);
  if ((dept as Department)?.appointmentRequired || (svc as Service)?.appointmentRequired) {
    tips.push('📅 Appointment required. Please confirm booking at the counter or via the helpdesk.');
  }

  return {
    destination: name,
    destinationDetail: dept ? `${dept.building}, ${dept.wing}` : (svc ? `${svc.building}` : ''),
    floor,
    building,
    room,
    counter,
    steps,
    totalWalkTime,
    queueWaitTime,
    totalEstimatedTime: totalWalkTime + queueWaitTime,
    requiredDocuments: requiredDocs,
    optionalDocuments: optionalDocs,
    appointmentRequired: dept ? dept.appointmentRequired : (svc ? svc.appointmentRequired : false),
    emergencyRoute: isEmergency,
    accessibilityMode,
    tips
  };
}

export function buildFacilityNavigationPlan(
  facility: {
    name: string;
    detail: string;
    floor: number;
    building: string;
    counter: string;
    room: string;
    requiredDocs: string[];
    optionalDocs?: string[];
    tips?: string[];
  },
  accessibilityMode: string = 'standard',
  queueWaitTime: number = 0
): NavigationPlan {
  const isWheelchair = accessibilityMode === 'wheelchair' || accessibilityMode === 'elderly';
  const steps: NavigationStep[] = [
    {
      stepNumber: 1,
      location: 'Main Entrance',
      instruction: 'Enter through the main hospital entrance.',
      type: 'entrance',
      floor: 0,
      building: 'Main Block',
      estimatedTime: 1,
      icon: 'entrance'
    },
    {
      stepNumber: 2,
      location: `${facility.name} — Floor ${facility.floor === 0 ? 'G' : facility.floor}`,
      instruction: `Proceed along the main corridor towards ${facility.name} (${facility.detail}).`,
      type: 'walk',
      floor: facility.floor,
      building: facility.building,
      estimatedTime: 2,
      icon: 'walk'
    },
    {
      stepNumber: 3,
      location: `${facility.name} — Counter ${facility.counter}`,
      instruction: `Report to Counter ${facility.counter}. Present your ID and required paperwork.`,
      type: 'destination',
      floor: facility.floor,
      building: facility.building,
      estimatedTime: 1,
      icon: 'counter'
    }
  ];

  const totalWalkTime = 4;
  const tips: string[] = facility.tips || [];
  if (isWheelchair) tips.push('♿ Ground level and wide corridors — fully accessible.');

  return {
    destination: facility.name,
    destinationDetail: facility.detail,
    floor: facility.floor,
    building: facility.building,
    room: facility.room,
    counter: facility.counter,
    steps,
    totalWalkTime,
    queueWaitTime,
    totalEstimatedTime: totalWalkTime + queueWaitTime,
    requiredDocuments: facility.requiredDocs,
    optionalDocuments: facility.optionalDocs || [],
    appointmentRequired: false,
    emergencyRoute: false,
    accessibilityMode,
    tips
  };
}

