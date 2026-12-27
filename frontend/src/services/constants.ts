import type {
  CoachingClass,
  ComputerCourse,
  ContactSettings,
  WebsiteContentMap,
} from '../types';

/**
 * EXACT official institute information from TZP Master Specification.
 * Used as safe display defaults before backend/MySQL is connected.
 * NO fake reviews, fake results, fake fees, or fake durations!
 */
export const OFFICIAL_CONTACT: ContactSettings = {
  institute_name: 'Tech Zen पाठशाला',
  short_name: 'TZP',
  director_name: 'Navin Kumar',
  institute_type: 'Computer Technology & Coaching Institute',
  phone_number: '8581897198',
  whatsapp_number: '6207183991',
  email: 'techzenpathshala@gmail.com',
  address: 'Sherpur, Near Shiv Mandir, Muzaffarpur, Bihar, India.',
  google_maps_link: 'https://maps.app.goo.gl/iVcrHBkooGXk5vzf6?g_st=ac',
  google_maps_embed_url: null,
  social_links: {
    youtube: 'https://youtube.com/@tzp-z6q?si=qktDzeSEHdHxe05z',
    facebook: null,
    instagram: null,
  },
};

export const SECONDARY_PHONE = '6207183991';
export const YOUTUBE_URL = 'https://youtube.com/@tzp-z6q?si=qktDzeSEHdHxe05z';
export const INSTITUTE_TIMINGS = 'Mon – Sat: 8:00 AM – 7:00 PM';

export const DEFAULT_CONTENT: WebsiteContentMap = {
  hero_heading: 'Welcome to Tech Zen पाठशाला (TZP)',
  hero_subtitle: 'Computer Technology & Coaching Institute',
  hero_intro:
    'Build your knowledge, develop practical computer skills and prepare for a better future.',
  hero_image_url: '/images/tzp-logo.jpg',
  logo_url: '/images/tzp-logo.jpg',
  about_summary:
    'Tech Zen पाठशाला (TZP), Sherpur, Near Shiv Mandir, Muzaffarpur, is a Computer Technology & Coaching Institute led by Director Navin Kumar. We provide two dedicated, well-structured learning tracks: practical Computer Education and school Coaching Classes (Class 1–10, CBSE & Bihar Board).',
  why_choose_tzp: [
    {
      title: 'Two Separate Tracks',
      description: 'Dedicated teaching paths for Computer Courses and School Coaching Classes (Class 1–10).',
    },
    {
      title: 'Practical Learning',
      description: 'Hands-on computer lab practice and concept-first academic guidance.',
    },
    {
      title: 'CBSE & Bihar Board',
      description: 'Structured support for Foundation (1–5), Middle (6–8) and Board Prep (9–10).',
    },
    {
      title: 'Open Digital Library',
      description: 'Free PDF and PPT notes accessible anytime without requiring student login.',
    },
  ],
  achievements_list: [],
  footer_note: 'Computer Technology & Coaching Institute — Sherpur, Near Shiv Mandir, Muzaffarpur, Bihar.',
  privacy_policy_text:
    'DRAFT — कृपया संस्था द्वारा अंतिम समीक्षा के बाद अपडेट करें।\n\nTech Zen पाठशाला (TZP) वेबसाइट पर Online Admission Form के माध्यम से दी गई जानकारी केवल प्रवेश पूछताछ और संपर्क के उद्देश्य से सुरक्षित रूप से उपयोग की जाती है। हम बिना आवश्यकता Aadhaar या अत्यधिक संवेदनशील दस्तावेज़ नहीं माँगते। किसी भी प्रश्न या डेटा हटाने/अपडेट करने के अनुरोध के लिए techzenpathshala@gmail.com या 8581897198 पर संपर्क करें।',
  terms_text:
    'DRAFT — कृपया संस्था द्वारा अंतिम समीक्षा के बाद अपडेट करें।\n\n1. Online Admission Form जमा करने का अर्थ केवल आवेदन दर्ज होना है; अंतिम प्रवेश संस्था द्वारा सत्यापन और उपलब्धता पर निर्भर करता है।\n2. Public Library के संसाधन केवल शैक्षणिक उपयोग के लिए हैं।\n3. कोर्स शुल्क, अवधि और बैच समय संस्था द्वारा पुष्टि किए जाते हैं।',
};

export const FALLBACK_COMPUTER_COURSES: ComputerCourse[] = [
  {
    id: 1,
    title: 'ADCA (Advance Diploma in Computer Applications)',
    slug: 'adca',
    category: 'Diploma',
    short_description: 'Comprehensive diploma covering fundamentals, MS Office, Tally with GST, DTP and internet skills.',
    detailed_description:
      'ADCA is ideal for learners who want a strong practical foundation from computer basics to office automation. Final duration and fee are confirmed by the institute.',
    duration: null,
    eligibility: null,
    fee_display: null,
    fee_visible: false,
    syllabus: ['Computer Fundamentals & OS', 'MS Office (Word, Excel, PowerPoint)', 'Tally with GST Basics', 'Desktop Publishing & Internet'],
    highlights: ['Practical Lab Practice', 'Beginner Friendly', 'Updated Curriculum'],
    image_url: null,
    display_order: 1,
    is_featured: true,
  },
  {
    id: 2,
    title: 'DCA (Diploma in Computer Applications)',
    slug: 'dca',
    category: 'Diploma',
    short_description: 'Strong foundation in basic computer operations, typing, MS Office and safe internet use.',
    detailed_description: 'DCA is designed for students and beginners to build everyday confidence in office software and computer handling.',
    duration: null,
    eligibility: null,
    fee_display: null,
    fee_visible: false,
    syllabus: ['Computer Basics & Windows', 'MS Word & PowerPoint', 'MS Excel Fundamentals', 'Email & Safe Internet Use'],
    highlights: ['Step-by-step Guidance', 'Hands-on Exercises'],
    image_url: null,
    display_order: 2,
    is_featured: true,
  },
  {
    id: 3,
    title: 'Tally with GST',
    slug: 'tally-with-gst',
    category: 'Accounting',
    short_description: 'Practical accounting, voucher entries, inventory management and GST reporting fundamentals.',
    detailed_description: 'Focused practical training on business accounting and GST workflows using Tally.',
    duration: null,
    eligibility: null,
    fee_display: null,
    fee_visible: false,
    syllabus: ['Accounting Fundamentals', 'Company Creation & Ledgers', 'Voucher Entry & Inventory', 'GST Concepts & Reporting'],
    highlights: ['Practical Case Exercises', 'Business Accounting Focus'],
    image_url: null,
    display_order: 3,
    is_featured: true,
  },
  {
    id: 4,
    title: 'MS Office',
    slug: 'ms-office',
    category: 'Productivity',
    short_description: 'Create clean documents, spreadsheets and presentations with Word, Excel and PowerPoint.',
    detailed_description: 'Essential productivity skills for school projects, office reporting and everyday computer work.',
    duration: null,
    eligibility: null,
    fee_display: null,
    fee_visible: false,
    syllabus: ['Microsoft Word Formatting', 'Microsoft Excel Basics', 'Microsoft PowerPoint Slides', 'Printing & PDF Export'],
    highlights: ['Project-based Practice', 'Useful for Students & Professionals'],
    image_url: null,
    display_order: 4,
    is_featured: false,
  },
  {
    id: 5,
    title: 'Advanced Excel',
    slug: 'advanced-excel',
    category: 'Productivity',
    short_description: 'Formulas, data analysis, pivot tables, charts and spreadsheet automation skills.',
    detailed_description: 'Hands-on spreadsheet training focused on reporting, lookups, validation and data organization.',
    duration: null,
    eligibility: null,
    fee_display: null,
    fee_visible: false,
    syllabus: ['Lookup & Logical Formulas', 'Pivot Tables & Charts', 'Data Cleaning & Validation', 'Conditional Formatting'],
    highlights: ['Real-world Worksheets', 'Reporting Focused'],
    image_url: null,
    display_order: 5,
    is_featured: true,
  },
  {
    id: 6,
    title: 'Computer Typing',
    slug: 'computer-typing',
    category: 'Core Skills',
    short_description: 'Build speed and accuracy in English and Hindi typing with proper finger technique.',
    detailed_description: 'Regular practice-based typing training helpful for exams, office work and daily productivity.',
    duration: null,
    eligibility: null,
    fee_display: null,
    fee_visible: false,
    syllabus: ['Home Row & Finger Placement', 'Accuracy Drills', 'Speed Building Practice', 'Hindi & English Layouts'],
    highlights: ['Accuracy First Approach', 'Regular Speed Tests'],
    image_url: null,
    display_order: 6,
    is_featured: false,
  },
  {
    id: 7,
    title: 'Web Designing',
    slug: 'web-designing',
    category: 'Development',
    short_description: 'Learn HTML, CSS, JavaScript and responsive modern website layout fundamentals.',
    detailed_description: 'Practical introduction to building clean, mobile-friendly web pages from scratch.',
    duration: null,
    eligibility: null,
    fee_display: null,
    fee_visible: false,
    syllabus: ['HTML5 Semantic Structure', 'CSS3 & Responsive Layout', 'JavaScript Fundamentals', 'Mini Website Project'],
    highlights: ['Live Page Building', 'Mobile-first Concepts'],
    image_url: null,
    display_order: 7,
    is_featured: true,
  },
  {
    id: 8,
    title: 'Programming: C, C++, Java, Python',
    slug: 'programming-c-cpp-java-python',
    category: 'Programming',
    short_description: 'Logic building and strong coding fundamentals across C, C++, Java and Python.',
    detailed_description: 'Step-by-step programming practice covering logic, object-oriented principles and problem solving.',
    duration: null,
    eligibility: null,
    fee_display: null,
    fee_visible: false,
    syllabus: ['Logic & Flowcharts', 'C & C++ Foundations', 'Java OOP Concepts', 'Python Basics & Practice'],
    highlights: ['Concept Clarity', 'Problem Solving Practice'],
    image_url: null,
    display_order: 8,
    is_featured: true,
  },
  {
    id: 9,
    title: 'Artificial Intelligence (AI)',
    slug: 'artificial-intelligence-ai',
    category: 'Emerging Tech',
    short_description: 'Understand modern AI tools, effective prompting, productivity workflows and safe usage.',
    detailed_description: 'Practical AI literacy covering how modern AI works and how students can use it responsibly.',
    duration: null,
    eligibility: null,
    fee_display: null,
    fee_visible: false,
    syllabus: ['Introduction to AI', 'Modern AI Productivity Tools', 'Effective Prompting Skills', 'AI Ethics & Safety'],
    highlights: ['Future-ready Curriculum', 'Responsible Use Focus'],
    image_url: null,
    display_order: 9,
    is_featured: true,
  },
];

export const FALLBACK_COACHING_CLASSES: CoachingClass[] = [
  {
    id: 1,
    title: 'Pre-Foundation Classes (Class 1–5)',
    slug: 'pre-foundation-class-1-5',
    track: 'pre_foundation',
    class_range: 'Class 1, 2, 3, 4 & 5',
    boards: ['CBSE', 'Bihar Board'],
    short_description: 'बुनियादी समझ, पढ़ने-लिखने की कला और गणित व विज्ञान में मजबूत शुरुआती नींव।',
    detailed_description: 'छोटे विद्यार्थियों के लिए सरल, रोचक और व्यक्तिगत ध्यान आधारित शिक्षण।',
    highlights: ['Strong Basics Focus', 'Friendly Learning Environment', 'Regular Revision'],
    image_url: null,
    display_order: 1,
    subjects: [
      { id: 1, name: 'Mathematics' },
      { id: 2, name: 'English' },
      { id: 3, name: 'Hindi' },
      { id: 4, name: 'EVS / Science' },
      { id: 5, name: 'General Knowledge' },
    ],
  },
  {
    id: 2,
    title: 'Foundation Classes (Class 6–10)',
    slug: 'foundation-class-6-10',
    track: 'foundation',
    class_range: 'Class 6, 7, 8, 9 & 10',
    boards: ['CBSE', 'Bihar Board'],
    short_description: 'CBSE और Bihar Board विद्यार्थियों के लिए अवधारणा स्पष्टता और बोर्ड तैयारी की सुदृढ़ नींव।',
    detailed_description: 'माध्यमिक स्तर के छात्रों के लिए प्रत्येक विषय की व्यवस्थित समझ, नियमित अभ्यास और समय-समय पर मूल्यांकन।',
    highlights: ['CBSE & Bihar Board Support', 'Concept-based Teaching', 'Chapter-wise Notes'],
    image_url: null,
    display_order: 2,
    subjects: [
      { id: 6, name: 'Mathematics' },
      { id: 7, name: 'Science' },
      { id: 8, name: 'English' },
      { id: 9, name: 'Social Science' },
      { id: 10, name: 'Hindi / Sanskrit' },
    ],
  },
  {
    id: 3,
    title: 'Olympiad Preparation',
    slug: 'olympiad-preparation',
    track: 'olympiad',
    class_range: 'School Students (Optional Add-on)',
    boards: ['CBSE', 'Bihar Board'],
    short_description: 'तार्किक सोच, समस्या समाधान और प्रतियोगी दृष्टिकोण के लिए अतिरिक्त तैयारी।',
    detailed_description: 'नियमित स्कूल पाठ्यक्रम के साथ लॉजिकल रीज़निंग और एप्लिकेशन-आधारित प्रश्नों का विशेष अभ्यास।',
    highlights: ['Logical Reasoning', 'Analytical Practice', 'Problem Solving Drills'],
    image_url: null,
    display_order: 3,
    subjects: [
      { id: 11, name: 'Mathematics Olympiad' },
      { id: 12, name: 'Science Olympiad' },
      { id: 13, name: 'Logical Reasoning' },
    ],
  },
];

export const GALLERY_CATEGORIES = [
  'All',
  'Institute',
  'Classroom',
  'Computer Lab',
  'Students',
  'Events',
  'Achievements',
] as const;

export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildWhatsAppLink(phone: string, text?: string): string {
  const digits = phone.replace(/\D/g, '');
  const full = digits.length === 10 ? `91${digits}` : digits;
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${full}${query}`;
}
