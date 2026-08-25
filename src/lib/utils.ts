import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format phone number string into either US (XXX) XXX-XXXX or BR (XX) XXXXX-XXXX format.
 */
export function formatPhoneNumber(value: string, countryCode: string = '+1'): string {
  if (!value) return '';
  let digits = value.replace(/\D/g, '');
  
  const isUS = countryCode === '+1' || countryCode === '1' || countryCode === 'US';

  if (isUS) {
    // If starts with country code '1' and has 11 digits, strip leading 1
    if (digits.length === 11 && digits.startsWith('1')) {
      digits = digits.slice(1);
    }
    if (digits.length > 10) digits = digits.slice(0, 10);
    
    if (digits.length > 6) {
      return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
    } else if (digits.length > 3) {
      return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
    } else if (digits.length > 0) {
      return `(${digits}`;
    }
    return '';
  } else {
    // Brazil (+55)
    if (digits.length > 11) digits = digits.slice(0, 11);
    if (digits.length > 7) {
      return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
    } else if (digits.length > 2) {
      return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    } else if (digits.length > 0) {
      return `(${digits}`;
    }
    return '';
  }
}
