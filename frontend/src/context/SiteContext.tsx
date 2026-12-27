import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { AnnouncementItem, ContactSettings, WebsiteContentMap } from '../types';
import { DEFAULT_CONTENT, OFFICIAL_CONTACT } from '../services/constants';
import { apiRequest } from '../services/apiClient';

interface SiteContextValue {
  contact: ContactSettings;
  content: WebsiteContentMap;
  announcements: AnnouncementItem[];
  loading: boolean;
  apiConnected: boolean;
  refreshSiteData: () => Promise<void>;
}

const SiteContext = createContext<SiteContextValue>({
  contact: OFFICIAL_CONTACT,
  content: DEFAULT_CONTENT,
  announcements: [],
  loading: false,
  apiConnected: false,
  refreshSiteData: async () => {},
});

export function SiteProvider({ children }: { children: React.ReactNode }) {
  const [contact, setContact] = useState<ContactSettings>(OFFICIAL_CONTACT);
  const [content, setContent] = useState<WebsiteContentMap>(DEFAULT_CONTENT);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiConnected, setApiConnected] = useState(false);

  const refreshSiteData = useCallback(async () => {
    try {
      const res = await apiRequest<{
        contact: ContactSettings | null;
        content: WebsiteContentMap;
        announcements: AnnouncementItem[];
      }>('/public/site-data');

      if (res.data.contact) {
        setContact({ ...OFFICIAL_CONTACT, ...res.data.contact });
      }
      setContent({ ...DEFAULT_CONTENT, ...(res.data.content || {}) });
      setAnnouncements(res.data.announcements || []);
      setApiConnected(true);
    } catch {
      // Keep safe official defaults while backend/MySQL isn't running
      setApiConnected(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSiteData();
  }, [refreshSiteData]);

  return (
    <SiteContext.Provider
      value={{ contact, content, announcements, loading, apiConnected, refreshSiteData }}
    >
      {children}
    </SiteContext.Provider>
  );
}

export function useSite() {
  return useContext(SiteContext);
}
