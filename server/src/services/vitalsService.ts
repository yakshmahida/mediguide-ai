/**
 * Clinical Vitals & BMI Calculation and Validation Service
 * 
 * Rules:
 * 1. BMI = weight_kg / (height_m)^2, rounded to 1 decimal place.
 * 2. Adult BMI Categories (Age >= 18):
 *    - Underweight: BMI < 18.5
 *    - Normal: 18.5 <= BMI <= 24.9
 *    - Overweight: 25.0 <= BMI <= 29.9
 *    - Obesity: BMI >= 30.0
 * 3. Pediatric Handling (Age < 18):
 *    - Calculate BMI number.
 *    - Do NOT apply adult category labels.
 *    - Category: "Pediatric (Age-specific BMI interpretation required)"
 * 4. Medical Safety:
 *    - BMI is a screening measurement, not a clinical diagnosis.
 */

export interface VitalsRecord {
  id: string;
  patientId: string;
  legacyPatientId?: string;
  height_cm: number;
  weight_kg: number;
  bmi: number;
  bmi_category: string;
  is_pediatric: boolean;
  blood_pressure_systolic: number;
  blood_pressure_diastolic: number;
  heart_rate: number;
  temperature: number;
  spo2: number;
  recorded_by: string;
  recorded_by_name: string;
  recorded_at: string;
  notes?: string;
}

export interface VitalsValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
  calculatedBmi?: number;
  calculatedCategory?: string;
  isPediatric?: boolean;
}

/**
 * Calculate BMI from height in cm and weight in kg
 */
export function calculateBMI(height_cm: number, weight_kg: number): number {
  if (!height_cm || height_cm <= 0 || !weight_kg || weight_kg <= 0) {
    return 0;
  }
  const height_m = height_cm / 100;
  const bmi = weight_kg / (height_m * height_m);
  return Math.round(bmi * 10) / 10;
}

/**
 * Determine BMI Category with Pediatric Safety Rules
 */
export function getBMICategory(bmi: number, age: number): { category: string; isPediatric: boolean } {
  if (!bmi || bmi <= 0) {
    return { category: 'Unknown', isPediatric: false };
  }

  // Age check: If patient is under 18, do NOT apply adult categories!
  if (typeof age === 'number' && age > 0 && age < 18) {
    return {
      category: 'Pediatric (Age-specific BMI interpretation required)',
      isPediatric: true
    };
  }

  if (bmi < 18.5) {
    return { category: 'Underweight', isPediatric: false };
  } else if (bmi <= 24.9) {
    return { category: 'Normal', isPediatric: false };
  } else if (bmi <= 29.9) {
    return { category: 'Overweight', isPediatric: false };
  } else {
    return { category: 'Obesity', isPediatric: false };
  }
}

/**
 * Validate Clinical Vitals Input
 */
export function validateVitalsInput(data: any, patientAge: number = 30): VitalsValidationResult {
  const errors: Record<string, string> = {};

  const height = Number(data.height_cm);
  const weight = Number(data.weight_kg);
  const systolic = Number(data.blood_pressure_systolic);
  const diastolic = Number(data.blood_pressure_diastolic);
  const heartRate = Number(data.heart_rate);
  const temperature = Number(data.temperature);
  const spo2 = Number(data.spo2);

  // Height Validation
  if (data.height_cm === undefined || data.height_cm === null || isNaN(height)) {
    errors.height_cm = 'Height is required and must be a valid number.';
  } else if (height <= 0) {
    errors.height_cm = 'Height must be a positive number greater than zero.';
  } else if (height < 30 || height > 300) {
    errors.height_cm = 'Height must be between 30 cm and 300 cm.';
  }

  // Weight Validation
  if (data.weight_kg === undefined || data.weight_kg === null || isNaN(weight)) {
    errors.weight_kg = 'Weight is required and must be a valid number.';
  } else if (weight <= 0) {
    errors.weight_kg = 'Weight must be a positive number greater than zero.';
  } else if (weight < 1 || weight > 500) {
    errors.weight_kg = 'Weight must be between 1 kg and 500 kg.';
  }

  // Systolic Blood Pressure Validation
  if (data.blood_pressure_systolic !== undefined && data.blood_pressure_systolic !== '') {
    if (isNaN(systolic) || systolic < 50 || systolic > 260) {
      errors.blood_pressure_systolic = 'Systolic blood pressure must be between 50 and 260 mmHg.';
    }
  }

  // Diastolic Blood Pressure Validation
  if (data.blood_pressure_diastolic !== undefined && data.blood_pressure_diastolic !== '') {
    if (isNaN(diastolic) || diastolic < 30 || diastolic > 160) {
      errors.blood_pressure_diastolic = 'Diastolic blood pressure must be between 30 and 160 mmHg.';
    }
  }

  // Heart Rate Validation
  if (data.heart_rate !== undefined && data.heart_rate !== '') {
    if (isNaN(heartRate) || heartRate < 30 || heartRate > 250) {
      errors.heart_rate = 'Heart rate must be between 30 and 250 bpm.';
    }
  }

  // Temperature Validation
  if (data.temperature !== undefined && data.temperature !== '') {
    if (isNaN(temperature) || temperature < 90 || temperature > 110) {
      errors.temperature = 'Body temperature must be between 90.0 °F and 110.0 °F.';
    }
  }

  // SpO2 Validation
  if (data.spo2 !== undefined && data.spo2 !== '') {
    if (isNaN(spo2) || spo2 < 50 || spo2 > 100) {
      errors.spo2 = 'SpO₂ percentage must be between 50% and 100%.';
    }
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors };
  }

  const calculatedBmi = calculateBMI(height, weight);
  const { category, isPediatric } = getBMICategory(calculatedBmi, patientAge);

  return {
    isValid: true,
    errors: {},
    calculatedBmi,
    calculatedCategory: category,
    isPediatric
  };
}
