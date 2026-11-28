import { Category, CategoryId } from '../types/finance';

export const CATEGORIES: Record<CategoryId, Category> = {
  canteen: {
    id: 'canteen',
    name: 'Campus Canteen & Adda',
    iconName: 'Coffee',
    color: '#D97706',
    bgColor: '#FEF3C7',
  },
  tuition_income: {
    id: 'tuition_income',
    name: 'Tuition Earnings (টিউশন)',
    iconName: 'GraduationCap',
    color: '#059669',
    bgColor: '#D1FAE5',
  },
  transit: {
    id: 'transit',
    name: 'Rickshaw & Campus Bus',
    iconName: 'Compass',
    color: '#2563EB',
    bgColor: '#DBEAFE',
  },
  mess: {
    id: 'mess',
    name: 'Mess Meal & Bazaar',
    iconName: 'Utensils',
    color: '#DC2626',
    bgColor: '#FEE2E2',
  },
  academics: {
    id: 'academics',
    name: 'Books, Prints & Fees',
    iconName: 'BookOpen',
    color: '#7C3AED',
    bgColor: '#EDE9FE',
  },
  allowance: {
    id: 'allowance',
    name: 'Pocket Allowance (পরিবার)',
    iconName: 'HeartHandshake',
    color: '#0D9488',
    bgColor: '#CCFBF1',
  },
  utilities: {
    id: 'utilities',
    name: 'Mess WiFi & Utilities',
    iconName: 'Wifi',
    color: '#EA580C',
    bgColor: '#FFEDD5',
  },
  entertainment: {
    id: 'entertainment',
    name: 'Outing & Campus Events',
    iconName: 'Film',
    color: '#DB2777',
    bgColor: '#FCE7F3',
  },
  transfer: {
    id: 'transfer',
    name: 'Wallet Transfer / Cash Out',
    iconName: 'ArrowRightLeft',
    color: '#4B5563',
    bgColor: '#F3F4F6',
  },
  savings: {
    id: 'savings',
    name: 'Savings Goal Transfer',
    iconName: 'Target',
    color: '#059669',
    bgColor: '#D1FAE5',
  },
  other: {
    id: 'other',
    name: 'Other Student Expense',
    iconName: 'MoreHorizontal',
    color: '#64748B',
    bgColor: '#F1F5F9',
  },
};

export function formatTaka(amount: number): string {
  // Use en-IN locale which groups in lakhs/thousands common in Bangladesh & South Asia
  return `৳\u00A0${Math.abs(amount).toLocaleString('en-IN')}`;
}

export function formatTakaPlain(amount: number): string {
  return `${Math.abs(amount).toLocaleString('en-IN')}`;
}

export function calculateCashOutFee(amount: number, provider: 'bkash' | 'nagad' | 'rocket'): number {
  if (provider === 'bkash') {
    // bKash app cashout is ~14.90 Tk per 1000 (1.49%), agent is 1.85%
    return Math.round((amount * 0.0149) * 10) / 10;
  }
  if (provider === 'nagad') {
    // Nagad app cashout is ~1.25% (or 0.999% + VAT)
    return Math.round((amount * 0.0125) * 10) / 10;
  }
  // Rocket is ~1.8%
  return Math.round((amount * 0.018) * 10) / 10;
}
