import type { BillingCycle, PlanId } from '../types/journal';

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  labelId: string;
  labelEn: string;
  color: string;
  checks: {
    minLen: boolean;
    hasLetter: boolean;
    hasNumber: boolean;
    hasUpperOrSymbol: boolean;
  };
}

export function calcPasswordStrength(password: string): PasswordStrengthResult {
  const pw = password || '';
  const checks = {
    minLen: pw.length >= 8,
    hasLetter: /[a-zA-Z]/.test(pw),
    hasNumber: /\d/.test(pw),
    hasUpperOrSymbol: /[A-Z!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pw),
  };

  if (!pw) {
    return {
      score: 0,
      labelId: 'Masukkan password',
      labelEn: 'Enter password',
      color: 'var(--mu)',
      checks,
    };
  }

  let score = 0;
  if (pw.length >= 6) score++;
  if (checks.minLen) score++;
  if (checks.hasLetter && checks.hasNumber) score++;
  if (checks.hasUpperOrSymbol && pw.length >= 8) score++;

  const capped = Math.min(4, Math.max(1, score)) as 1 | 2 | 3 | 4;
  const labels: Record<1 | 2 | 3 | 4, { id: string; en: string; color: string }> = {
    1: { id: 'Lemah', en: 'Weak', color: 'var(--rd)' },
    2: { id: 'Cukup', en: 'Fair', color: 'var(--yl)' },
    3: { id: 'Bagus', en: 'Good', color: 'var(--blue)' },
    4: { id: 'Kuat', en: 'Strong', color: 'var(--gn)' },
  };

  return {
    score: capped,
    labelId: labels[capped].id,
    labelEn: labels[capped].en,
    color: labels[capped].color,
    checks,
  };
}

export interface PromoValidationResult {
  valid: boolean;
  code: string;
  discountAmount: number;
  finalAmount: number;
  reasonId?: string;
  reasonEn?: string;
}

interface PromoRule {
  type: 'percentage' | 'fixed';
  value: number;
  minAmount: number;
  plans: PlanId[];
  cycles: BillingCycle[];
}

const BUILTIN_PROMOS: Record<string, PromoRule> = {
  RTJHEMAT20: {
    type: 'percentage',
    value: 20,
    minAmount: 0,
    plans: ['plus', 'pro'],
    cycles: ['month', 'year', 'life'],
  },
  PROPFIRM50K: {
    type: 'fixed',
    value: 50000,
    minAmount: 100000,
    plans: ['plus', 'pro'],
    cycles: ['year', 'life'],
  },
};

export function validatePromoDiscount(
  rawCode: string,
  originalAmount: number,
  planId: PlanId,
  bill: BillingCycle
): PromoValidationResult {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return {
      valid: false,
      code: '',
      discountAmount: 0,
      finalAmount: originalAmount,
      reasonId: 'Masukkan kode promo terlebih dahulu.',
      reasonEn: 'Please enter a promo code first.',
    };
  }

  const rule = BUILTIN_PROMOS[code];
  if (!rule) {
    return {
      valid: false,
      code,
      discountAmount: 0,
      finalAmount: originalAmount,
      reasonId: 'Kode promo tidak ditemukan atau sudah berakhir.',
      reasonEn: 'Promo code not found or expired.',
    };
  }

  if (!rule.plans.includes(planId) || !rule.cycles.includes(bill)) {
    return {
      valid: false,
      code,
      discountAmount: 0,
      finalAmount: originalAmount,
      reasonId: 'Kode promo ini tidak berlaku untuk paket atau siklus yang dipilih.',
      reasonEn: 'This promo code does not apply to the selected plan or billing cycle.',
    };
  }

  if (originalAmount < rule.minAmount) {
    return {
      valid: false,
      code,
      discountAmount: 0,
      finalAmount: originalAmount,
      reasonId: `Minimal transaksi Rp${rule.minAmount.toLocaleString('id-ID')} untuk promo ini.`,
      reasonEn: `Minimum amount Rp${rule.minAmount.toLocaleString('id-ID')} required for this promo.`,
    };
  }

  const discountAmount =
    rule.type === 'percentage'
      ? Math.round((originalAmount * rule.value) / 100)
      : Math.min(originalAmount, rule.value);

  return {
    valid: true,
    code,
    discountAmount,
    finalAmount: Math.max(0, originalAmount - discountAmount),
  };
}

export function formatInvoiceNumber(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `RTJ-INV-${yy}${p(date.getMonth() + 1)}${p(date.getDate())}-${rand}`;
}
