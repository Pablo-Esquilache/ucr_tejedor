export interface SiteContent {
  committeeName: string;
  heroSubtitle: string;
  heroDescription: string;
  bolsaEmpleoUrl: string;
  bolsaEmpleoDescription: string;
  quienesSomosIntro: string;
  quienesSomosBody: string[];
  quienesSomosValues: { title: string; description: string }[];
  contactAddress: string;
  contactHours: string;
  contactEmail: string;
  contactPhone: string;
  contactInstagram: string;
  contactFacebook?: string;
  contactMapEmbedUrl: string;
  updatedAt: string;
}

export interface AuthorityMember {
  id: string;
  category: 'mesa_directiva' | 'concejales';
  fullName: string;
  roleTitle: string;
  termPeriod?: string;
  commissions?: string;
  bio?: string;
  photoUrl?: string;
  sortOrder: number;
  active: boolean;
}

export interface BlockProject {
  id: string;
  title: string;
  summary: string;
  category: string;
  presentedDate: string;
  status: string;
  pdfUrl?: string;
  pdfFilename?: string;
  published: boolean;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone?: string;
  locality: string;
  message: string;
  consentPrivacy: boolean;
  read: boolean;
  createdAt: string;
}

export interface PublishedSnapshot {
  version: number;
  generatedAt: string;
  siteContent: SiteContent;
  authorities: AuthorityMember[];
  projects: BlockProject[];
  years: Record<number, import('./budget').PublishedYearBundle>;
}
