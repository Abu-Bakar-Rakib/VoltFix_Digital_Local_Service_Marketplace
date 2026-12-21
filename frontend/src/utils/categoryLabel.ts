import { Language } from '../i18n/translations';

const CATEGORY_BN_BY_SLUG: Record<string, string> = {
  '24-7-emergency-repairs': '২৪/৭ জরুরি মেরামত',
  'emergency-repairs': '২৪/৭ জরুরি মেরামত',
  'ac-refrigeration': 'এসি ও রেফ্রিজারেশন (HVAC)',
  'appliance-hvac-circuits': 'অ্যাপ্লায়েন্স ও এইচভিএসি সার্কিট',
  'carpentry-woodwork': 'কাঠমিস্ত্রি ও কাঠের কাজ',
  'commercial-3-phase': 'কমার্শিয়াল ও ৩-ফেজ',
  'ev-charger-installation': 'ইভি চার্জার ইনস্টলেশন',
  'electrical-services': 'ইলেকট্রিক্যাল ও ওয়্যারিং',
  'handyman-repairs': 'হ্যান্ডিম্যান ও সাধারণ মেরামত',
  'appliance-repair': 'হোম অ্যাপ্লায়েন্স মেরামত',
  'house-cleaning': 'হোম ডিপ ক্লিনিং',
  'lighting-ceiling-fans': 'লাইটিং ও সিলিং ফ্যান',
  'painting-wall-care': 'পেইন্টিং ও দেয়ালের কাজ',
  'panel-breaker-upgrades': 'প্যানেল ও ব্রেকার আপগ্রেড',
  'pest-control': 'পেস্ট কন্ট্রোল সেবা',
  'plumbing-sanitary': 'প্লাম্বিং ও স্যানিটারি',
  'residential-wiring': 'আবাসিক ওয়্যারিং',
  'solar-inverter-setup': 'সোলার ও ইনভার্টার সেটআপ',
};

const CATEGORY_BN_BY_NAME: Record<string, string> = {
  '24/7 Emergency Repairs': '২৪/৭ জরুরি মেরামত',
  'AC & Refrigeration (HVAC)': 'এসি ও রেফ্রিজারেশন (HVAC)',
  'Appliance & HVAC Circuits': 'অ্যাপ্লায়েন্স ও এইচভিএসি সার্কিট',
  'Carpentry & Woodwork': 'কাঠমিস্ত্রি ও কাঠের কাজ',
  'Commercial & 3-Phase': 'কমার্শিয়াল ও ৩-ফেজ',
  'EV Charger Installation': 'ইভি চার্জার ইনস্টলেশন',
  'Electrical Services & Wiring': 'ইলেকট্রিক্যাল ও ওয়্যারিং',
  'Handyman & General Fixes': 'হ্যান্ডিম্যান ও সাধারণ মেরামত',
  'Home Appliance Repair': 'হোম অ্যাপ্লায়েন্স মেরামত',
  'House Deep Cleaning': 'হোম ডিপ ক্লিনিং',
  'Lighting & Ceiling Fans': 'লাইটিং ও সিলিং ফ্যান',
  'Painting & Wall Care': 'পেইন্টিং ও দেয়ালের কাজ',
  'Panel & Breaker Upgrades': 'প্যানেল ও ব্রেকার আপগ্রেড',
  'Pest Control Services': 'পেস্ট কন্ট্রোল সেবা',
  'Plumbing & Sanitary': 'প্লাম্বিং ও স্যানিটারি',
  'Residential Wiring': 'আবাসিক ওয়্যারিং',
  'Solar & Inverter Setup': 'সোলার ও ইনভার্টার সেটআপ',
};

/**
 * Returns the localized display name for a service category.
 */
export function getLocalizedCategoryName(
  category: { slug?: string; name: string },
  language: Language
): string {
  if (language !== 'bn') return category.name;
  if (category.slug && CATEGORY_BN_BY_SLUG[category.slug]) {
    return CATEGORY_BN_BY_SLUG[category.slug];
  }
  return CATEGORY_BN_BY_NAME[category.name] || category.name;
}
