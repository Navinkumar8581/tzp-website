import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { z } from 'zod';
import { ArrowRight, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { apiRequest, ApiError } from '../../services/apiClient';
import { FALLBACK_COACHING_CLASSES, FALLBACK_COMPUTER_COURSES } from '../../services/constants';
import { useSite } from '../../context/SiteContext';
import type { CoachingClass, ComputerCourse } from '../../types';
import { ErrorBanner } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

const admissionFormSchema = z.object({
  admission_category: z.enum(['computer_course', 'coaching_class']),
  selected_program_name: z.string().trim().min(1, 'कृपया कोर्स या क्लास चुनें'),
  board_selection: z.enum(['CBSE', 'Bihar Board', 'Not applicable']),
  student_full_name: z.string().trim().min(2, 'विद्यार्थी का पूरा नाम आवश्यक है'),
  date_of_birth: z.string().optional(),
  gender: z.enum(['', 'Male', 'Female', 'Other', 'Prefer not to say']).optional(),
  student_mobile: z.string().trim().regex(/^[0-9+\-\s]{10,15}$/, 'सही 10 अंकों का मोबाइल नंबर दर्ज करें'),
  whatsapp_number: z
    .string()
    .trim()
    .refine((v) => !v || /^[0-9+\-\s]{10,15}$/.test(v), 'सही WhatsApp नंबर दर्ज करें'),
  email: z
    .string()
    .trim()
    .refine((v) => !v || z.string().email().safeParse(v).success, 'सही ईमेल पता दर्ज करें'),
  father_guardian_name: z.string().trim().min(2, 'पिता / अभिभावक का नाम आवश्यक है'),
  mother_name: z.string().trim().optional(),
  parent_mobile: z.string().trim().regex(/^[0-9+\-\s]{10,15}$/, 'अभिभावक का सही मोबाइल नंबर दर्ज करें'),
  full_address: z.string().trim().min(5, 'कृपया पूरा पता लिखें'),
  previous_qualification: z.string().trim().optional(),
  school_or_board_name: z.string().trim().optional(),
  additional_message: z.string().trim().optional(),
  consent_accepted: z.boolean().refine((v) => v === true, {
    message: 'कृपया जानकारी उपयोग की सहमति बॉक्स चुनें।',
  }),
  website: z.string().optional(), // honeypot
});

export function AdmissionPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { apiConnected } = useSite();

  const initialCat =
    searchParams.get('category') === 'coaching_class' ? 'coaching_class' : 'computer_course';
  const initialCourseSlug = searchParams.get('course') || '';

  const [courses, setCourses] = useState<ComputerCourse[]>(FALLBACK_COMPUTER_COURSES);
  const [coaching, setCoaching] = useState<CoachingClass[]>(FALLBACK_COACHING_CLASSES);

  const [category, setCategory] = useState<'computer_course' | 'coaching_class'>(initialCat);
  const [selectedProgramName, setSelectedProgramName] = useState('');
  const [boardSelection, setBoardSelection] = useState<'CBSE' | 'Bihar Board' | 'Not applicable'>(
    initialCat === 'coaching_class' ? 'CBSE' : 'Not applicable'
  );
  const [studentName, setStudentName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<'' | 'Male' | 'Female' | 'Other' | 'Prefer not to say'>('');
  const [studentMobile, setStudentMobile] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [email, setEmail] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [parentMobile, setParentMobile] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [previousQualification, setPreviousQualification] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [message, setMessage] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  usePageMeta(
    'Online Admission Form',
    'Tech Zen पाठशाला (TZP) में Computer Course या Coaching Class के लिए ऑनलाइन प्रवेश आवेदन जमा करें।'
  );

  useEffect(() => {
    if (!apiConnected) return;
    apiRequest<ComputerCourse[]>('/public/computer-courses')
      .then((res) => {
        if (res.data.length > 0) setCourses(res.data);
      })
      .catch(() => {});
    apiRequest<CoachingClass[]>('/public/coaching-classes')
      .then((res) => {
        if (res.data.length > 0) setCoaching(res.data);
      })
      .catch(() => {});
  }, [apiConnected]);

  useEffect(() => {
    if (initialCourseSlug && courses.length > 0 && category === 'computer_course') {
      const found = courses.find((c) => c.slug === initialCourseSlug);
      if (found) setSelectedProgramName(found.title);
    }
  }, [initialCourseSlug, courses, category]);

  const coachingOptions = useMemo(
    () => [
      ...Array.from({ length: 10 }, (_, i) => ({
        id: i + 1,
        label: `Class ${i + 1}`,
      })),
      ...coaching
        .filter((c) => c.track === 'olympiad')
        .map((c) => ({ id: c.id + 100, label: c.title })),
    ],
    [coaching]
  );

  const handleCategoryChange = (next: 'computer_course' | 'coaching_class') => {
    setCategory(next);
    setSelectedProgramName('');
    setBoardSelection(next === 'coaching_class' ? 'CBSE' : 'Not applicable');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFieldErrors({});
    setFormError('');

    const parsed = admissionFormSchema.safeParse({
      admission_category: category,
      selected_program_name: selectedProgramName,
      board_selection: boardSelection,
      student_full_name: studentName,
      date_of_birth: dob,
      gender,
      student_mobile: studentMobile,
      whatsapp_number: whatsappNumber,
      email,
      father_guardian_name: fatherName,
      mother_name: motherName,
      parent_mobile: parentMobile,
      full_address: fullAddress,
      previous_qualification: previousQualification,
      school_or_board_name: schoolName,
      additional_message: message,
      consent_accepted: consentAccepted,
      website: honeypot,
    });

    if (!parsed.success) {
      const errors: Record<string, string> = {};
      const flat = parsed.error.flatten().fieldErrors;
      for (const [k, v] of Object.entries(flat)) {
        if (v && v[0]) errors[k] = v[0];
      }
      setFieldErrors(errors);
      setFormError('कृपया हाइलाइट किए गए आवश्यक फ़ील्ड सही से भरें।');
      return;
    }

    setSubmitting(true);
    try {
      const matchedCourse =
        category === 'computer_course'
          ? courses.find((c) => c.title === selectedProgramName)
          : undefined;

      const res = await apiRequest<{
        application_number: string;
        student_full_name: string;
        admission_category: string;
        selected_program_name: string;
        board_selection: string;
        submitted_at: string;
        message: string;
      }>('/public/admissions', {
        method: 'POST',
        body: JSON.stringify({
          student_full_name: studentName.trim(),
          date_of_birth: dob || null,
          gender: gender || null,
          student_mobile: studentMobile.trim(),
          whatsapp_number: whatsappNumber.trim() || null,
          email: email.trim() || null,
          father_guardian_name: fatherName.trim(),
          mother_name: motherName.trim() || null,
          parent_mobile: parentMobile.trim(),
          full_address: fullAddress.trim(),
          previous_qualification: previousQualification.trim() || null,
          school_or_board_name: schoolName.trim() || null,
          admission_category: category,
          selected_program_id: matchedCourse?.id ?? null,
          selected_program_name: selectedProgramName,
          board_selection: boardSelection,
          additional_message: message.trim() || null,
          consent_accepted: true,
          website: honeypot,
        }),
      });

      sessionStorage.setItem('tzp_last_admission', JSON.stringify(res.data));
      navigate(`/admission/acknowledgement/${encodeURIComponent(res.data.application_number)}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NETWORK_ERROR') {
        setFormError(
          'अभी backend API / MySQL सर्वर चालू नहीं है, इसलिए आवेदन डेटाबेस में सेव नहीं हो सका। सर्वर चालू होने पर दोबारा सबमिट करें या सीधे 8581897198 पर संपर्क करें।'
        );
      } else {
        setFormError(err instanceof Error ? err.message : 'आवेदन जमा करने में समस्या आई।');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <section className="bg-[#FFF8EB] text-[#171717] border-b border-[#F2E2C4] py-8 sm:py-12">
        <div className="tzp-container">
          <span className="inline-block rounded-full bg-[#F4510B] px-3 py-1 text-xs font-bold text-white">
            Online Admission Form
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold">Apply for Admission</h1>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-neutral-700">
            अपनी श्रेणी चुनें (Computer Course या Coaching Classes) और केवल आवश्यक विवरण भरें। कोई Aadhaar या संवेदनशील दस्तावेज़ नहीं माँगा जाता है।
          </p>
        </div>
      </section>

      <section className="py-12 sm:py-16">
        <div className="tzp-container max-w-3xl">
          {!apiConnected && (
            <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <strong>ध्यान दें:</strong> अभी लोकल backend API/MySQL सर्वर जुड़ा नहीं है। फ़ॉर्म का पूरा वैलिडेशन और UI तैयार है; वास्तविक सबमिशन के लिए MySQL और backend सर्वर चालू करें।
            </div>
          )}

          {formError && (
            <div className="mb-6">
              <ErrorBanner message={formError} />
            </div>
          )}

          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-9 shadow-sm"
            noValidate
          >
            {/* Honeypot anti-spam field */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor="website">Website</label>
              <input
                id="website"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            {/* Step 1: Admission Category */}
            <div>
              <h2 className="text-lg font-extrabold text-[#171717] mb-3">
                1. Admission Category चुनें <span className="text-red-600">*</span>
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handleCategoryChange('computer_course')}
                  className={`rounded-2xl border-2 p-4 text-left transition-all ${
                    category === 'computer_course'
                      ? 'border-[#F4510B] bg-[#FFF8EB]'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <p className="font-extrabold text-[#171717]">Computer Course</p>
                  <p className="text-xs text-slate-600 mt-0.5">ADCA, DCA, Tally, Web, Coding, AI</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleCategoryChange('coaching_class')}
                  className={`rounded-2xl border-2 p-4 text-left transition-all ${
                    category === 'coaching_class'
                      ? 'border-[#F4510B] bg-[#FFF8EB]'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <p className="font-extrabold text-[#171717]">Coaching Classes</p>
                  <p className="text-xs text-slate-600 mt-0.5">Class 1–10 (CBSE / Bihar Board), Olympiad</p>
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    {category === 'computer_course' ? 'कोर्स चुनें' : 'क्लास चुनें'}{' '}
                    <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={selectedProgramName}
                    onChange={(e) => setSelectedProgramName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                  >
                    <option value="">-- चुनें --</option>
                    {category === 'computer_course'
                      ? courses.map((c) => (
                          <option key={c.id} value={c.title}>
                            {c.title}
                          </option>
                        ))
                      : coachingOptions.map((opt) => (
                          <option key={opt.id} value={opt.label}>
                            {opt.label}
                          </option>
                        ))}
                  </select>
                  {fieldErrors.selected_program_name && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.selected_program_name}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    Board Selection
                  </label>
                  <select
                    value={boardSelection}
                    onChange={(e) =>
                      setBoardSelection(e.target.value as 'CBSE' | 'Bihar Board' | 'Not applicable')
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                  >
                    <option value="CBSE">CBSE</option>
                    <option value="Bihar Board">Bihar Board</option>
                    <option value="Not applicable">Not applicable</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Step 2: Student Details */}
            <div className="border-t border-slate-100 pt-6">
              <h2 className="text-lg font-extrabold text-[#171717] mb-4">2. विद्यार्थी की जानकारी</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    Student Full Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="विद्यार्थी का पूरा नाम"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {fieldErrors.student_full_name && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.student_full_name}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    Date of Birth (वैकल्पिक)
                  </label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    Gender (वैकल्पिक)
                  </label>
                  <select
                    value={gender}
                    onChange={(e) =>
                      setGender(
                        e.target.value as '' | 'Male' | 'Female' | 'Other' | 'Prefer not to say'
                      )
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                  >
                    <option value="">-- चुनें --</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    Student Mobile Number <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="tel"
                    value={studentMobile}
                    onChange={(e) => setStudentMobile(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {fieldErrors.student_mobile && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.student_mobile}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    WhatsApp Number (वैकल्पिक)
                  </label>
                  <input
                    type="tel"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="अगर अलग हो तो दर्ज करें"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {fieldErrors.whatsapp_number && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.whatsapp_number}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    Email (वैकल्पिक)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="example@email.com"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {fieldErrors.email && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Step 3: Guardian Details */}
            <div className="border-t border-slate-100 pt-6">
              <h2 className="text-lg font-extrabold text-[#171717] mb-4">3. अभिभावक की जानकारी</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    Father's / Guardian's Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {fieldErrors.father_guardian_name && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.father_guardian_name}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    Mother's Name (वैकल्पिक)
                  </label>
                  <input
                    type="text"
                    value={motherName}
                    onChange={(e) => setMotherName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    Parent / Guardian Mobile Number <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="tel"
                    value={parentMobile}
                    onChange={(e) => setParentMobile(e.target.value)}
                    placeholder="10-digit parent/guardian mobile number"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {fieldErrors.parent_mobile && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.parent_mobile}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Step 4: Address & Academic Details */}
            <div className="border-t border-slate-100 pt-6">
              <h2 className="text-lg font-extrabold text-[#171717] mb-4">4. पता और शैक्षणिक जानकारी</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    Full Address <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={fullAddress}
                    onChange={(e) => setFullAddress(e.target.value)}
                    placeholder="गाँव/मोहल्ला, पोस्ट, जिला"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {fieldErrors.full_address && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.full_address}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    Previous Class / Qualification (वैकल्पिक)
                  </label>
                  <input
                    type="text"
                    value={previousQualification}
                    onChange={(e) => setPreviousQualification(e.target.value)}
                    placeholder="जैसे: Class 9, 10th Pass, 12th"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    School / Board Name (वैकल्पिक)
                  </label>
                  <input
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-bold text-[#171717] mb-1.5">
                    Additional Message (वैकल्पिक)
                  </label>
                  <textarea
                    rows={2}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="कोई प्रश्न या पसंदीदा बैच समय..."
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Consent */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#F4510B]"
                />
                <span className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  मैं सहमत हूँ कि इस फ़ॉर्म में दी गई जानकारी केवल Tech Zen पाठशाला के प्रवेश आवेदन/पूछताछ और संपर्क के लिए उपयोग की जाएगी। (
                  <Link to="/privacy-policy" className="text-[#F4510B] font-semibold underline">
                    Privacy Policy
                  </Link>
                  )
                </span>
              </label>
              {fieldErrors.consent_accepted && (
                <p className="mt-2 text-xs font-semibold text-red-600">
                  {fieldErrors.consent_accepted}
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                सुरक्षित सबमिशन • सार्वजनिक रूप से साझा नहीं किया जाता
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F4510B] px-7 py-3.5 text-sm sm:text-base font-bold text-white shadow-sm hover:bg-[#D94506] disabled:opacity-60 transition-colors"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    जमा हो रहा है...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Submit Admission Application
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
