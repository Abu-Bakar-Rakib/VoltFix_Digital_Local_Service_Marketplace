import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { ShieldCheck, FileText, HelpCircle, Info, ArrowLeft } from 'lucide-react';

interface InfoPageProps {
  topic: 'about' | 'terms' | 'privacy' | 'help';
}

export const InfoPage: React.FC<InfoPageProps> = ({ topic }) => {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const content = {
    about: {
      icon: Info,
      title: isBn ? 'VoltFix সম্পর্কে' : 'About VoltFix',
      subtitle: isBn
        ? 'ঢাকার বিশ্বস্ত স্থানীয় সার্ভিস মার্কেটপ্লেস'
        : 'Dhaka’s trusted local home & commercial service marketplace',
      sections: [
        {
          heading: isBn ? 'আমাদের লক্ষ্য' : 'Our Mission',
          body: isBn
            ? 'VoltFix গ্রাহকদের সাথে এনআইডি-ভেরিফায়েড ইলেকট্রিশিয়ান, প্লাম্বার, এসি টেকনিশিয়ান এবং হোম রিপেয়ার বিশেষজ্ঞদের দ্রুত ও স্বচ্ছভাবে যুক্ত করে।'
            : 'VoltFix connects homeowners and businesses with NID-verified electricians, plumbers, AC technicians, and home-repair specialists with transparent upfront rates and real-time tracking.',
        },
        {
          heading: isBn ? 'নিরাপত্তা ও গুণমান' : 'Safety & Quality',
          body: isBn
            ? 'প্রতিটি সার্ভিস প্রোভাইডার প্ল্যাটফর্মে যুক্ত হওয়ার আগে অ্যাডমিন কর্তৃক পরিচয় ও দক্ষতা যাচাইকৃত হন।'
            : 'Every specialist is reviewed and approved by an admin before appearing in search results, and all bookings include itemized invoices and dispute support.',
        },
      ],
    },
    terms: {
      icon: FileText,
      title: isBn ? 'ব্যবহারের শর্তাবলি' : 'Terms of Service',
      subtitle: isBn ? 'VoltFix প্ল্যাটফর্ম ব্যবহারের নীতিমালা' : 'Guidelines for using the VoltFix platform',
      sections: [
        {
          heading: isBn ? 'বুকিং ও মূল্য' : 'Bookings & Pricing',
          body: isBn
            ? 'সকল বুকিংয়ে কাজ শুরুর আগে নির্ধারিত বেস রেট বা অনুমোদিত কোট প্রযোজ্য। কাজ শেষে ইনভয়েস অনুমোদনের পর পেমেন্ট সম্পন্ন হয়।'
            : 'All bookings reflect the specialist’s listed rate or an accepted quote. Payment is completed after itemized invoice review upon job completion.',
        },
        {
          heading: isBn ? 'বাতিল ও বিরোধ নিষ্পত্তি' : 'Cancellations & Disputes',
          body: isBn
            ? 'কারিগর রওনা হওয়ার আগে বুকিং বাতিল করা যায়। যেকোনো সমস্যায় প্রমাণসহ ডিসপিউট দাখিল করলে অ্যাডমিন টিম সমাধান করে।'
            : 'Bookings can be cancelled before the specialist is on the way. If an issue arises, either party may file a dispute with evidence for admin review.',
        },
      ],
    },
    privacy: {
      icon: ShieldCheck,
      title: isBn ? 'গোপনীয়তা নীতি' : 'Privacy Policy',
      subtitle: isBn ? 'আপনার ব্যক্তিগত তথ্যের সুরক্ষা' : 'How VoltFix protects your personal information',
      sections: [
        {
          heading: isBn ? 'ঠিকানা ও ফোন সুরক্ষা' : 'Address & Phone Masking',
          body: isBn
            ? 'পাবলিক প্রোফাইল ও সার্চ কার্ডে কেবল এলাকা ও শহর দেখানো হয়। বুকিং গৃহীত হওয়ার আগ পর্যন্ত সম্পূর্ণ ঠিকানা ও ফোন নম্বর গোপন থাকে।'
            : 'Public profiles and search cards only display area and city. Exact street addresses and phone numbers remain private until a booking is accepted.',
        },
        {
          heading: isBn ? 'তথ্য ব্যবহার' : 'Data Usage',
          body: isBn
            ? 'আপনার তথ্য শুধুমাত্র সার্ভিস ডিসপ্যাচ, ইনভয়েসিং, পেমেন্ট ভেরিফিকেশন এবং সাপোর্ট সেবার জন্য ব্যবহৃত হয়।'
            : 'Your account details are used strictly for service dispatch, invoicing, payment verification, and customer support.',
        },
      ],
    },
    help: {
      icon: HelpCircle,
      title: isBn ? 'সহায়তা কেন্দ্র' : 'Help & Support',
      subtitle: isBn ? 'সাধারণ প্রশ্ন ও যোগাযোগ' : 'Frequently asked questions and support',
      sections: [
        {
          heading: isBn ? 'কীভাবে বুক করবেন?' : 'How do I book a specialist?',
          body: isBn
            ? 'সেবা খুঁজুন পেজে গিয়ে আপনার প্রয়োজনীয় ক্যাটাগরি বেছে নিন, কারিগরের প্রোফাইল দেখুন এবং সরাসরি বুকিং অথবা কাস্টম রিকোয়েস্ট পাঠান।'
            : 'Visit Find Services, choose your category, review verified specialist profiles, and book directly or post an open service request for bids.',
        },
        {
          heading: isBn ? 'পেমেন্ট ও সাপোর্ট' : 'Payments & Support',
          body: isBn
            ? 'কাজ শেষে SSLCommerz (বিকাশ, নগদ, কার্ড) বা ক্যাশের মাধ্যমে পেমেন্ট করতে পারবেন। জরুরি সহায়তায় কল করুন: +৮৮০ ১৪০০-৩৩৪-৯৬০।'
            : 'Pay via SSLCommerz (bKash, Nagad, Card) or Cash after job completion. For urgent help, call +880 1400-334-960.',
        },
      ],
    },
  }[topic];

  const Icon = content.icon;

  return (
    <div className="min-h-[70vh] bg-slate-50 dark:bg-[#090D16] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {isBn ? 'হোমপেজে ফিরে যান' : 'Back to Home'}
        </Link>

        <div className="rounded-3xl bg-white dark:bg-[#0E1525] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-950 dark:text-white">{content.title}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{content.subtitle}</p>
            </div>
          </div>

          <div className="space-y-5 pt-2 border-t border-slate-200 dark:border-slate-800">
            {content.sections.map((sec) => (
              <div key={sec.heading} className="space-y-1.5">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">{sec.heading}</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{sec.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
