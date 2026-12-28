/**
 * Validates an Indian mobile number (10 digits starting with 6-9) and checks
 * against fake/dummy digit patterns (all same, consecutive repeats, sequences, loops).
 */
export function validateIndianMobileRisk(number: string): { isValid: boolean; reason?: string } {
  let cleanNumber = number.replace(/\D/g, '');

  if (cleanNumber.startsWith('91') && cleanNumber.length === 12) {
    cleanNumber = cleanNumber.substring(2);
  } else if (cleanNumber.startsWith('0') && cleanNumber.length === 11) {
    cleanNumber = cleanNumber.substring(1);
  }

  if (cleanNumber.length !== 10) {
    return { isValid: true };
  }

  if (/^(\d)\1{9}$/.test(cleanNumber)) {
    return { isValid: false, reason: 'Number cannot consist of all identical digits' };
  }

  const consecutiveMatch = /(\d)\1{6,}/.exec(cleanNumber);
  if (consecutiveMatch) {
    return {
      isValid: false,
      reason: `Number contains too many consecutive identical digits (${consecutiveMatch[0]})`,
    };
  }

  const digitCounts: Record<string, number> = {};
  for (const digit of cleanNumber) {
    digitCounts[digit] = (digitCounts[digit] || 0) + 1;
    if (digitCounts[digit] >= 8) {
      return { isValid: false, reason: `Digit '${digit}' appears too many times in the number` };
    }
  }

  const sequentialSequences = [
    '0123456789',
    '1234567890',
    '9876543210',
    '8765432109',
    '0987654321',
  ];
  if (sequentialSequences.includes(cleanNumber)) {
    return { isValid: false, reason: 'Sequential digits are not allowed' };
  }

  let isSeqAsc = true;
  let isSeqDesc = true;
  for (let i = 0; i < cleanNumber.length - 1; i++) {
    const diff = Number(cleanNumber[i + 1]) - Number(cleanNumber[i]);
    if (diff !== 1 && !(cleanNumber[i] === '9' && cleanNumber[i + 1] === '0')) {
      isSeqAsc = false;
    }
    if (diff !== -1 && !(cleanNumber[i] === '0' && cleanNumber[i + 1] === '9')) {
      isSeqDesc = false;
    }
  }
  if (isSeqAsc || isSeqDesc) {
    return { isValid: false, reason: 'Number sequence is too predictable' };
  }

  if (/^(\d{2})\1{4}$/.test(cleanNumber)) {
    return { isValid: false, reason: 'Repeating pattern (ABABABABAB) is not allowed' };
  }

  if (/^(\d{5})\1$/.test(cleanNumber)) {
    return { isValid: false, reason: 'Repeating pattern (ABCDEABCDE) is not allowed' };
  }

  return { isValid: true };
}

export function validateIndianMobile(
  raw: string,
  label = 'mobile number',
): { valid: true; clean: string } | { valid: false; message: string } {
  const clean = raw.replace(/\D/g, '');
  if (!/^[6-9]\d{9}$/.test(clean)) {
    return {
      valid: false,
      message: `Please enter a valid 10-digit ${label} starting with 6, 7, 8, or 9.`,
    };
  }
  const risk = validateIndianMobileRisk(clean);
  if (!risk.isValid) {
    return {
      valid: false,
      message: risk.reason ?? `Please enter a valid ${label}.`,
    };
  }
  return { valid: true, clean };
}
