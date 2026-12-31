// Hospital Tools — the AI agent calls these to query the knowledge base
import departments from '../data/departments.json';
import doctors from '../data/doctors.json';
import services from '../data/services.json';
import routes from '../data/routes.json';
import appointments from '../data/appointments.json';
import queueStatus from '../data/queueStatus.json';

export type Department = typeof departments[0];
export type Doctor = typeof doctors[0];
export type Service = typeof services[0];

export function find_department(query: string): Department | null {
  const q = query.toLowerCase();
  return departments.find(d =>
    d.id.toLowerCase().includes(q) ||
    d.name.toLowerCase().includes(q) ||
    d.shortName.toLowerCase().includes(q) ||
    d.services.some(s => s.toLowerCase().includes(q))
  ) || null;
}

export function find_departments_by_keyword(keyword: string): Department[] {
  const q = keyword.toLowerCase();
  return departments.filter(d =>
    d.id.toLowerCase().includes(q) ||
    d.name.toLowerCase().includes(q) ||
    d.shortName.toLowerCase().includes(q) ||
    d.services.some(s => s.toLowerCase().includes(q))
  );
}

export function find_doctor(query: string): Doctor | null {
  const q = query.toLowerCase();
  return doctors.find(d =>
    d.id.toLowerCase().includes(q) ||
    d.name.toLowerCase().includes(q) ||
    d.specialization.toLowerCase().includes(q) ||
    d.department.toLowerCase().includes(q)
  ) || null;
}

export function find_doctors_by_department(departmentId: string): Doctor[] {
  return doctors.filter(d => d.department === departmentId);
}

export function find_service(query: string): Service | null {
  const q = query.toLowerCase();
  return services.find(s =>
    s.id.toLowerCase().includes(q) ||
    s.name.toLowerCase().includes(q) ||
    s.aliases.some(a => a.toLowerCase().includes(q)) ||
    s.category.toLowerCase().includes(q)
  ) || null;
}

export function find_services_by_department(departmentId: string): Service[] {
  return services.filter(s => s.department === departmentId);
}

export function get_route(from: string, to: string): typeof routes[keyof typeof routes] | null {
  const key = `${from}_to_${to}` as keyof typeof routes;
  return routes[key] || null;
}

export function get_queue_status(locationId: string): { currentWait: number; status: string } | null {
  const dept = (queueStatus.departments as Record<string, { currentWait: number; peopleInQueue: number; status: string; countersOpen: number }>)[locationId];
  if (dept) return { currentWait: dept.currentWait, status: dept.status };
  const svc = (queueStatus.services as Record<string, { currentWait: number; slotsToday: number; nextAvailable: string }>)[locationId];
  if (svc) return { currentWait: svc.currentWait, status: 'available' };
  return null;
}

export function get_all_queue_status() {
  return queueStatus;
}

export function get_appointment(patientId: string = 'DEMO_PATIENT') {
  return appointments.filter(a => a.patientId === patientId);
}

export function check_documents(serviceId: string): { required: string[]; optional: string[] } | null {
  const svc = services.find(s => s.id === serviceId);
  if (svc) return { required: svc.requiredDocuments, optional: svc.optionalDocuments };
  const dept = departments.find(d => d.id === serviceId);
  if (dept) return { required: ['Doctor\'s prescription', 'Hospital ID'], optional: ['Insurance card', 'Previous reports'] };
  return null;
}

export function search_all(query: string): { departments: Department[]; doctors: Doctor[]; services: Service[] } {
  const q = query.toLowerCase();
  const matchedDepts = departments.filter(d =>
    d.name.toLowerCase().includes(q) ||
    d.services.some(s => s.toLowerCase().includes(q))
  );
  const matchedDoctors = doctors.filter(d =>
    d.name.toLowerCase().includes(q) ||
    d.specialization.toLowerCase().includes(q) ||
    d.department.toLowerCase().includes(q)
  );
  const matchedServices = services.filter(s =>
    s.name.toLowerCase().includes(q) ||
    s.aliases.some(a => a.toLowerCase().includes(q))
  );
  return { departments: matchedDepts, doctors: matchedDoctors, services: matchedServices };
}

export function get_hospital_hours(locationId: string): string | null {
  const dept = departments.find(d => d.id === locationId);
  if (dept) return `Weekdays: ${dept.hours.weekdays}, Weekends: ${dept.hours.weekends}`;
  const svc = services.find(s => s.id === locationId);
  if (svc) return svc.hours;
  return null;
}
