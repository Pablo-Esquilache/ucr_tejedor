import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_SITE_CONTENT } from '../data/defaultSiteContent';
import { loadSiteData, type DataSourceMode } from '../lib/repository';
import type { PublishedSnapshot } from '../types/site';

interface SiteDataContextValue {
  snapshot: PublishedSnapshot;
  setSnapshot: React.Dispatch<React.SetStateAction<PublishedSnapshot>>;
  loading: boolean;
  sourceMode: DataSourceMode;
  refresh: () => Promise<void>;
}

const EMPTY_SNAPSHOT: PublishedSnapshot = {
  version: 1,
  generatedAt: '',
  siteContent: DEFAULT_SITE_CONTENT,
  authorities: [],
  projects: [],
  years: {},
};

const SiteDataContext = createContext<SiteDataContextValue>({
  snapshot: EMPTY_SNAPSHOT,
  setSnapshot: () => {},
  loading: true,
  sourceMode: 'snapshot',
  refresh: async () => {},
});

export function SiteDataProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<PublishedSnapshot>(EMPTY_SNAPSHOT);
  const [loading, setLoading] = useState(true);
  const [sourceMode, setSourceMode] = useState<DataSourceMode>('snapshot');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await loadSiteData();
      setSnapshot(res.snapshot);
      setSourceMode(res.mode);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <SiteDataContext.Provider value={{ snapshot, setSnapshot, loading, sourceMode, refresh }}>
      {children}
    </SiteDataContext.Provider>
  );
}

export function useSiteData() {
  return useContext(SiteDataContext);
}
