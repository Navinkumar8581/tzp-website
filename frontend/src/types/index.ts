export interface ContactSettings {
  institute_name: string;
  short_name: string;
  director_name: string;
  institute_type: string;
  phone_number: string;
  whatsapp_number: string;
  email: string;
  address: string;
  google_maps_link: string;
  google_maps_embed_url: string | null;
  social_links?: {
    facebook?: string | null;
    instagram?: string | null;
    youtube?: string | null;
    telegram?: string | null;
  };
}

export interface AnnouncementItem {
  id: number;
  title: string;
  message: string | null;
  link_url: string | null;
  display_order: number;
}

export interface WhyChooseItem {
  title: string;
  description: string;
}

export interface AchievementItem {
  title: string;
  subtitle?: string;
  year?: string;
  description?: string;
}

export interface YouTubeVideoItem {
  title: string;
  url: string;
  category?: string;
}

export interface WebsiteContentMap {
  hero_heading?: string;
  hero_subtitle?: string;
  hero_intro?: string;
  hero_image_url?: string;
  logo_url?: string;
  about_summary?: string;
  why_choose_tzp?: WhyChooseItem[];
  achievements_list?: AchievementItem[];
  youtube_videos?: YouTubeVideoItem[];
  footer_note?: string;
  privacy_policy_text?: string;
  terms_text?: string;
  [key: string]: unknown;
}

export interface ComputerCourse {
  id: number;
  title: string;
  slug: string;
  category: string;
  short_description: string;
  detailed_description: string;
  duration: string | null;
  eligibility: string | null;
  fee_display: string | null;
  fee_visible: boolean;
  syllabus: string[];
  highlights: string[];
  image_url: string | null;
  display_order: number;
  status?: 'draft' | 'published';
  is_featured: boolean;
}

export interface CoachingSubject {
  id: number;
  name: string;
}

export interface CoachingClass {
  id: number;
  title: string;
  slug: string;
  track: 'pre_foundation' | 'foundation' | 'olympiad' | 'other';
  class_range: string;
  boards: string[];
  short_description: string;
  detailed_description: string | null;
  highlights: string[];
  image_url: string | null;
  display_order: number;
  status?: 'draft' | 'published';
  subjects: Array<CoachingSubject | string>;
}

export type GalleryCategory =
  | 'Institute'
  | 'Classroom'
  | 'Computer Lab'
  | 'Students'
  | 'Events'
  | 'Achievements';

export interface GalleryItem {
  id: number;
  title: string;
  caption: string | null;
  category: GalleryCategory;
  alt_text: string;
  media_type: 'image' | 'video';
  url: string;
  mime_type?: string;
  status?: 'draft' | 'published';
  sort_order?: number;
  created_at?: string;
}

export interface LibraryClass {
  id: number;
  track: 'school' | 'computer';
  name: string;
  slug: string;
  description: string | null;
  display_order: number;
  is_active?: number | boolean;
  resource_count?: number;
}

export interface LibrarySubject {
  id: number;
  library_class_id: number;
  name: string;
  slug: string;
  display_order: number;
  is_active?: number | boolean;
  resource_count?: number;
}

export interface LibraryChapter {
  id: number;
  library_class_id: number;
  library_subject_id: number | null;
  title: string;
  chapter_number: number | null;
  display_order: number;
  is_active?: number | boolean;
  resource_count?: number;
}

export interface LibraryStats {
  total_resources: number;
  total_pdf: number;
  total_ppt: number;
  total_downloads: number;
}

export interface LibrarySearchResult {
  kind: 'class' | 'course' | 'subject' | 'chapter' | 'module' | 'material';
  id: number;
  track: 'school' | 'computer';
  title: string;
  detail: string;
  class_id: number;
  subject_id: number | null;
  chapter_id: number | null;
  file_type?: 'PDF' | 'PPT' | 'PPTX';
  file_size_bytes?: number;
  download_count?: number;
  class_name?: string;
  subject_name?: string | null;
  chapter_title?: string | null;
  original_filename?: string;
}

export interface LibraryResource {
  id: number;
  title: string;
  description: string | null;
  track: 'school' | 'computer';
  file_type: 'PDF' | 'PPT' | 'PPTX';
  file_size_bytes: number;
  library_class_id: number;
  library_subject_id: number | null;
  library_chapter_id: number | null;
  class_name: string;
  subject_name: string | null;
  chapter_title: string | null;
  chapter_number?: number | null;
  original_filename?: string | null;
  download_count: number;
  status?: 'draft' | 'published';
  published_at: string | null;
  created_at: string;
}

export type AdmissionStatus = 'New' | 'Contacted' | 'Under Review' | 'Approved' | 'Rejected';

export interface AdmissionRecord {
  id: number;
  application_number: string;
  student_full_name: string;
  date_of_birth: string | null;
  gender: string | null;
  student_mobile: string;
  whatsapp_number: string | null;
  email: string | null;
  father_guardian_name: string;
  mother_name: string | null;
  parent_mobile: string;
  full_address: string;
  previous_qualification: string | null;
  school_or_board_name: string | null;
  admission_category: 'computer_course' | 'coaching_class';
  selected_program_id: number | null;
  selected_program_name: string;
  board_selection: 'CBSE' | 'Bihar Board' | 'Not applicable';
  additional_message: string | null;
  status: AdmissionStatus;
  admin_notes: string | null;
  created_at: string;
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: 'admin';
  last_login_at?: string | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type ImsRole = 'ADMIN' | 'TEACHER' | 'STUDENT' | 'PARENT';

export interface ImsUser {
  id: number;
  username: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  role: ImsRole;
  mustChangePassword: boolean;
  legacyAdminId: number | null;
}

export interface ImsUserRow {
  id: number;
  username: string;
  email: string | null;
  phone: string | null;
  full_name: string;
  role: ImsRole;
  is_active: number;
  must_change_password: number;
  last_login_at: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface UserPermissionMatrixItem {
  id: number;
  permKey: string;
  moduleName: string;
  label: string;
  description: string | null;
  isTeacherConfigurable: boolean;
  defaultGranted: boolean;
  overrideGranted: boolean | null;
  effectiveGranted: boolean;
}

export interface ImsAuditLogRow {
  id: number;
  actor_user_id: number | null;
  actor_role: string | null;
  actor_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_values_json: Record<string, unknown> | null;
  new_values_json: Record<string, unknown> | null;
  outcome: 'success' | 'failure';
  ip_address: string | null;
  created_at: string;
}
