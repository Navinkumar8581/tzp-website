import { pool, closeDbPool } from '../../config/db.js';

const COMPUTER_COURSES = [
  {
    title: 'ADCA (Advance Diploma in Computer Applications)',
    slug: 'adca',
    category: 'Diploma',
    short_description: 'कंप्यूटर फंडामेंटल्स, ऑफिस ऑटोमेशन, अकाउंटिंग, DTP और इंटरनेट का व्यापक डिप्लोमा कोर्स।',
    detailed_description:
      'ADCA उन विद्यार्थियों के लिए उपयुक्त है जो कंप्यूटर की बुनियादी से लेकर व्यावहारिक कार्यालयी समझ तक मजबूत आधार बनाना चाहते हैं। पाठ्यक्रम की अंतिम अवधि और शुल्क संस्था द्वारा पुष्टि किए जाते हैं।',
    syllabus: ['Computer Fundamentals & OS', 'MS Office (Word, Excel, PowerPoint)', 'Tally with GST Basics', 'Desktop Publishing & Internet'],
    highlights: ['Practical Lab Practice', 'Beginner Friendly', 'Updated Curriculum'],
    is_featured: true,
    display_order: 1,
  },
  {
    title: 'DCA (Diploma in Computer Applications)',
    slug: 'dca',
    category: 'Diploma',
    short_description: 'बेसिक कंप्यूटर, टाइपिंग, MS Office और इंटरनेट स्किल्स का मजबूत फ़ाउंडेशन कोर्स।',
    detailed_description:
      'DCA छात्रों और शुरुआती सीखने वालों के लिए डिज़ाइन किया गया है ताकि वे दैनिक कंप्यूटर उपयोग और ऑफिस कार्यों में आत्मविश्वास से काम कर सकें।',
    syllabus: ['Computer Basics & Windows', 'MS Word & PowerPoint', 'MS Excel Fundamentals', 'Email & Safe Internet Use'],
    highlights: ['Step-by-step Guidance', 'Hands-on Exercises'],
    is_featured: true,
    display_order: 2,
  },
  {
    title: 'Tally with GST',
    slug: 'tally-with-gst',
    category: 'Accounting',
    short_description: 'व्यावहारिक अकाउंटिंग, वाउचर एंट्री, इन्वेंटरी और GST रिटर्न की समझ।',
    detailed_description:
      'व्यवसाय और अकाउंटिंग क्षेत्र में रुचि रखने वाले विद्यार्थियों के लिए Tally और GST के व्यावहारिक पहलुओं पर केंद्रित प्रशिक्षण।',
    syllabus: ['Accounting Fundamentals', 'Company Creation & Ledgers', 'Voucher Entry & Inventory', 'GST Concepts & Reporting'],
    highlights: ['Practical Case Exercises', 'Business Accounting Focus'],
    is_featured: true,
    display_order: 3,
  },
  {
    title: 'MS Office',
    slug: 'ms-office',
    category: 'Productivity',
    short_description: 'Word, Excel और PowerPoint के साथ डॉक्यूमेंट, शीट और प्रेज़ेंटेशन बनाना सीखें।',
    detailed_description:
      'स्कूल प्रोजेक्ट, ऑफिस रिपोर्टिंग और दैनिक कामकाज के लिए ज़रूरी सभी MS Office टूल्स का व्यावहारिक प्रशिक्षण।',
    syllabus: ['Microsoft Word Formatting', 'Microsoft Excel Basics', 'Microsoft PowerPoint Slides', 'Printing & PDF Export'],
    highlights: ['Project-based Practice', 'Useful for Students & Professionals'],
    is_featured: false,
    display_order: 4,
  },
  {
    title: 'Advanced Excel',
    slug: 'advanced-excel',
    category: 'Productivity',
    short_description: 'फ़ॉर्मूला, डेटा एनालिसिस, पिवट टेबल, चार्ट्स और ऑटोमेशन स्किल्स।',
    detailed_description:
      'डेटा प्रबंधन और रिपोर्टिंग में निपुणता चाहने वाले विद्यार्थियों के लिए एडवांस्ड स्प्रेडशीट फ़ंक्शंस और डैशबोर्ड अभ्यास।',
    syllabus: ['Lookup & Logical Formulas', 'Pivot Tables & Charts', 'Data Cleaning & Validation', 'Conditional Formatting'],
    highlights: ['Real-world Worksheets', 'Reporting Focused'],
    is_featured: true,
    display_order: 5,
  },
  {
    title: 'Computer Typing',
    slug: 'computer-typing',
    category: 'Core Skills',
    short_description: 'सही उँगलियों की तकनीक के साथ अंग्रेज़ी और हिंदी टाइपिंग गति व सटीकता।',
    detailed_description:
      'परीक्षाओं, ऑफिस कार्यों और दैनिक कंप्यूटर उपयोग के लिए नियमित अभ्यास आधारित टाइपिंग प्रशिक्षण।',
    syllabus: ['Home Row & Finger Placement', 'Accuracy Drills', 'Speed Building Practice', 'Hindi & English Layouts'],
    highlights: ['Accuracy First Approach', 'Regular Speed Tests'],
    is_featured: false,
    display_order: 6,
  },
  {
    title: 'Web Designing',
    slug: 'web-designing',
    category: 'Development',
    short_description: 'HTML, CSS, JavaScript और रेस्पॉन्सिव वेबसाइट डिज़ाइनिंग की शुरुआत।',
    detailed_description:
      'आधुनिक और मोबाइल-फ़्रेंडली वेब पेज बनाने के लिए फ्रंटएंड तकनीकों का व्यावहारिक परिचय।',
    syllabus: ['HTML5 Semantic Structure', 'CSS3 & Responsive Layout', 'JavaScript Fundamentals', 'Mini Website Project'],
    highlights: ['Live Page Building', 'Mobile-first Concepts'],
    is_featured: true,
    display_order: 7,
  },
  {
    title: 'Programming: C, C++, Java, Python',
    slug: 'programming-c-cpp-java-python',
    category: 'Programming',
    short_description: 'लॉजिक बिल्डिंग और C, C++, Java व Python भाषाओं में कोडिंग की मजबूत नींव।',
    detailed_description:
      'स्कूल, कॉलेज और भविष्य के सॉफ्टवेयर करियर के लिए चरणबद्ध प्रोग्रामिंग प्रशिक्षण, जिसमें बेसिक से लेकर ऑब्जेक्ट-ओरिएंटेड और प्रॉब्लम-सॉल्विंग कॉन्सेप्ट शामिल हैं।',
    syllabus: ['Logic & Flowcharts', 'C & C++ Foundations', 'Java OOP Concepts', 'Python Basics & Practice'],
    highlights: ['Concept Clarity', 'Problem Solving Practice'],
    is_featured: true,
    display_order: 8,
  },
  {
    title: 'Artificial Intelligence (AI)',
    slug: 'artificial-intelligence-ai',
    category: 'Emerging Tech',
    short_description: 'आधुनिक AI टूल्स, प्रॉम्प्टिंग, ऑटोमेशन और ज़िम्मेदार AI उपयोग की समझ।',
    detailed_description:
      'आज की डिजिटल दुनिया के लिए व्यावहारिक AI साक्षरता—AI कैसे काम करता है, पढ़ाई व काम में इसके सही उपयोग और बुनियादी अवधारणाएँ।',
    syllabus: ['Introduction to AI', 'Modern AI Productivity Tools', 'Effective Prompting Skills', 'AI Ethics & Safety'],
    highlights: ['Future-ready Curriculum', 'Responsible Use Focus'],
    is_featured: true,
    display_order: 9,
  },
];

const COACHING_CLASSES = [
  {
    title: 'Pre-Foundation Classes (Class 1–5)',
    slug: 'pre-foundation-class-1-5',
    track: 'pre_foundation',
    class_range: 'Class 1, 2, 3, 4 & 5',
    boards: ['CBSE', 'Bihar Board'],
    short_description: 'बुनियादी समझ, पढ़ने-लिखने की कला और गणित व विज्ञान में मजबूत शुरुआती नींव।',
    detailed_description:
      'छोटे विद्यार्थियों के लिए सरल, रोचक और व्यक्तिगत ध्यान आधारित शिक्षण, ताकि वे रटने के बजाय अवधारणाओं को गहराई से समझें।',
    highlights: ['Strong Basics Focus', 'Friendly Learning Environment', 'Regular Revision'],
    subjects: ['Mathematics', 'English', 'Hindi', 'EVS / Science', 'General Knowledge'],
    display_order: 1,
  },
  {
    title: 'Foundation Classes (Class 6–10)',
    slug: 'foundation-class-6-10',
    track: 'foundation',
    class_range: 'Class 6, 7, 8, 9 & 10',
    boards: ['CBSE', 'Bihar Board'],
    short_description: 'CBSE और Bihar Board विद्यार्थियों के लिए अवधारणा स्पष्टता और बोर्ड तैयारी की सुदृढ़ नींव।',
    detailed_description:
      'माध्यमिक स्तर के छात्रों के लिए प्रत्येक विषय की व्यवस्थित समझ, नियमित अभ्यास और समय-समय पर मूल्यांकन।',
    highlights: ['CBSE & Bihar Board Support', 'Concept-based Teaching', 'Chapter-wise Notes'],
    subjects: ['Mathematics', 'Science', 'English', 'Social Science', 'Hindi / Sanskrit'],
    display_order: 2,
  },
  {
    title: 'Olympiad Preparation',
    slug: 'olympiad-preparation',
    track: 'olympiad',
    class_range: 'School Students (Optional Add-on)',
    boards: ['CBSE', 'Bihar Board'],
    short_description: 'तार्किक सोच, समस्या समाधान और प्रतियोगी दृष्टिकोण के लिए अतिरिक्त तैयारी।',
    detailed_description:
      'नियमित स्कूल पाठ्यक्रम के साथ-साथ लॉजिकल रीज़निंग, गणितीय सोच और एप्लिकेशन-आधारित प्रश्नों का विशेष अभ्यास।',
    highlights: ['Logical Reasoning', 'Analytical Practice', 'Problem Solving Drills'],
    subjects: ['Mathematics Olympiad', 'Science Olympiad', 'Logical Reasoning'],
    display_order: 3,
  },
];

const LIBRARY_CLASSES = [
  ...Array.from({ length: 10 }, (_, idx) => ({
    track: 'school' as const,
    name: `Class ${idx + 1}`,
    slug: `class-${idx + 1}`,
    description: `Class ${idx + 1} notes and study resources (PDF / PPT).`,
    display_order: idx + 1,
  })),
  { track: 'computer' as const, name: 'ADCA', slug: 'comp-adca', description: 'ADCA chapter-wise learning notes.', display_order: 1 },
  { track: 'computer' as const, name: 'DCA', slug: 'comp-dca', description: 'DCA chapter-wise learning notes.', display_order: 2 },
  { track: 'computer' as const, name: 'Tally with GST', slug: 'comp-tally-gst', description: 'Tally & GST practice guides.', display_order: 3 },
  { track: 'computer' as const, name: 'MS Office', slug: 'comp-ms-office', description: 'Word, Excel, PowerPoint notes.', display_order: 4 },
  { track: 'computer' as const, name: 'Advanced Excel', slug: 'comp-advanced-excel', description: 'Formulas & analysis notes.', display_order: 5 },
  { track: 'computer' as const, name: 'Web Designing', slug: 'comp-web-designing', description: 'HTML, CSS, JS study guides.', display_order: 6 },
  { track: 'computer' as const, name: 'Programming (C, C++, Java, Python)', slug: 'comp-programming', description: 'Coding notes & examples.', display_order: 7 },
  { track: 'computer' as const, name: 'Artificial Intelligence (AI)', slug: 'comp-ai', description: 'AI fundamentals & guides.', display_order: 8 },
];

async function seed() {
  console.log('[seed] Seeding official TZP defaults (idempotent)...');

  // 1. Official contact settings (EXACT values from TZP master specification)
  await pool.query(
    `INSERT INTO contact_settings
      (id, institute_name, short_name, director_name, institute_type, phone_number, whatsapp_number, email, address, google_maps_link, google_maps_embed_url, social_links_json)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
     ON DUPLICATE KEY UPDATE
      institute_name = VALUES(institute_name),
      short_name = VALUES(short_name),
      director_name = VALUES(director_name),
      institute_type = VALUES(institute_type)`,
    [
      'Tech Zen पाठशाला',
      'TZP',
      'Navin Kumar',
      'Computer Technology & Coaching Institute',
      '8581897198',
      '6207183991',
      'techzenpathshala@gmail.com',
      'Sherpur, Near Shiv Mandir, Muzaffarpur, Bihar, India.',
      'https://maps.app.goo.gl/iVcrHBkooGXk5vzf6?g_st=ac',
      JSON.stringify({
        facebook: null,
        instagram: null,
        youtube: 'https://youtube.com/@tzp-z6q?si=qktDzeSEHdHxe05z',
        telegram: null,
      }),
    ]
  );

  // 2. Website content defaults
  const defaultContent: Array<{ key: string; value?: string; json?: unknown }> = [
    { key: 'hero_heading', value: 'Welcome to Tech Zen पाठशाला (TZP)' },
    { key: 'hero_subtitle', value: 'Computer Technology & Coaching Institute' },
    {
      key: 'hero_intro',
      value: 'Build your knowledge, develop practical computer skills and prepare for a better future.',
    },
    { key: 'hero_image_url', value: '/images/tzp-logo.jpg' },
    { key: 'logo_url', value: '/images/tzp-logo.jpg' },
    {
      key: 'about_summary',
      value:
        'Tech Zen पाठशाला (TZP), Sherpur, Near Shiv Mandir, Muzaffarpur is a Computer Technology & Coaching Institute led by Director Navin Kumar. We offer two clear, structured learning tracks: practical Computer Courses and school Coaching Classes (Class 1–10, CBSE & Bihar Board).',
    },
    {
      key: 'why_choose_tzp',
      json: [
        {
          title: 'Two Clear Learning Tracks',
          description: 'Computer Courses and School Coaching Classes are organized and taught separately.',
        },
        {
          title: 'Practical & Clear Teaching',
          description: 'Focus on strong conceptual clarity and hands-on practice rather than rote learning.',
        },
        {
          title: 'CBSE & Bihar Board Support',
          description: 'Structured guidance for Class 1–5 (Pre-Foundation) and Class 6–10 (Foundation).',
        },
        {
          title: 'Free Open Digital Library',
          description: 'PDF and PPT study notes accessible directly on the website without student login.',
        },
      ],
    },
    {
      // Intentionally empty! Only Admin-verified achievements may appear here.
      key: 'achievements_list',
      json: [],
    },
    {
      key: 'footer_note',
      value: 'Computer Technology & Coaching Institute — Sherpur, Near Shiv Mandir, Muzaffarpur, Bihar.',
    },
    {
      key: 'privacy_policy_text',
      value:
        'DRAFT — कृपया संस्था द्वारा अंतिम समीक्षा के बाद अपडेट करें।\n\nTech Zen पाठशाला (TZP) वेबसाइट पर Online Admission Form के माध्यम से दी गई जानकारी (जैसे विद्यार्थी का नाम, संपर्क नंबर, अभिभावक का नाम, पता और चुना गया कोर्स/क्लास) केवल प्रवेश पूछताछ और संपर्क के उद्देश्य से सुरक्षित रूप से उपयोग की जाती है। हम बिना आवश्यकता Aadhaar या अत्यधिक संवेदनशील दस्तावेज़ नहीं माँगते। किसी भी प्रश्न या जानकारी हटाने/अपडेट करने के अनुरोध के लिए techzenpathshala@gmail.com या 8581897198 पर संपर्क करें।',
    },
    {
      key: 'terms_text',
      value:
        'DRAFT — कृपया संस्था द्वारा अंतिम समीक्षा के बाद अपडेट करें।\n\n1. Online Admission Form जमा करने का अर्थ केवल आवेदन/पूछताछ दर्ज होना है; अंतिम प्रवेश संस्था के सत्यापन और उपलब्धता पर निर्भर करता है।\n2. वेबसाइट की Public Library में उपलब्ध नोट्स केवल शैक्षणिक उपयोग के लिए हैं।\n3. कोर्स की अवधि, बैच समय और शुल्क से संबंधित अंतिम जानकारी संस्था द्वारा पुष्टि की जाएगी।',
    },
  ];

  for (const item of defaultContent) {
    await pool.query(
      `INSERT IGNORE INTO website_content (content_key, content_value, content_json)
       VALUES (?, ?, ?)`,
      [item.key, item.value ?? null, item.json !== undefined ? JSON.stringify(item.json) : null]
    );
  }

  // 3. Computer Courses (no invented fees or durations!)
  for (const course of COMPUTER_COURSES) {
    await pool.query(
      `INSERT IGNORE INTO computer_courses
        (title, slug, category, short_description, detailed_description, duration, eligibility, fee_display, fee_visible, syllabus_json, highlights_json, display_order, status, is_featured)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, 0, ?, ?, ?, 'published', ?)`,
      [
        course.title,
        course.slug,
        course.category,
        course.short_description,
        course.detailed_description,
        JSON.stringify(course.syllabus),
        JSON.stringify(course.highlights),
        course.display_order,
        course.is_featured ? 1 : 0,
      ]
    );
  }

  // 4. Coaching Classes & Editable Subjects
  for (const cls of COACHING_CLASSES) {
    await pool.query(
      `INSERT IGNORE INTO coaching_classes
        (title, slug, track, class_range, boards_json, short_description, detailed_description, highlights_json, display_order, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')`,
      [
        cls.title,
        cls.slug,
        cls.track,
        cls.class_range,
        JSON.stringify(cls.boards),
        cls.short_description,
        cls.detailed_description,
        JSON.stringify(cls.highlights),
        cls.display_order,
      ]
    );

    const [classRows] = await pool.query('SELECT id FROM coaching_classes WHERE slug = ? LIMIT 1', [
      cls.slug,
    ]);
    const classId = (classRows as Array<{ id: number }>)[0]?.id;
    if (classId) {
      const [existingSubjects] = await pool.query(
        'SELECT COUNT(*) as cnt FROM coaching_subjects WHERE coaching_class_id = ?',
        [classId]
      );
      if ((existingSubjects as Array<{ cnt: number }>)[0].cnt === 0) {
        for (let i = 0; i < cls.subjects.length; i++) {
          await pool.query(
            `INSERT INTO coaching_subjects (coaching_class_id, name, display_order, is_active)
             VALUES (?, ?, ?, 1)`,
            [classId, cls.subjects[i], i + 1]
          );
        }
      }
    }
  }

  // 5. Library Classes & Default School Subjects
  for (const lc of LIBRARY_CLASSES) {
    await pool.query(
      `INSERT IGNORE INTO library_classes (track, name, slug, description, display_order, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [lc.track, lc.name, lc.slug, lc.description, lc.display_order]
    );
  }

  console.log('[seed] Completed successfully. No fake data, fees, or reviews inserted.');
}

seed()
  .then(() => closeDbPool())
  .catch(async (err) => {
    console.error('[seed] FAILED:', err);
    await closeDbPool();
    process.exit(1);
  });
