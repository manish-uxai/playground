import { create } from 'zustand';

export interface TokenFinding {
  line: number;
  raw: string;
  kind: string;
  suggestion: string | null;
  severity: 'high' | 'medium';
}

interface AuditState {
  open: boolean;
  loading: boolean;
  path: string | null;
  tokenFindings: TokenFinding[];
  critique: string;
  openAudit: (path: string) => void;
  closeAudit: () => void;
  setResults: (tokenFindings: TokenFinding[], critique: string) => void;
  setLoading: (loading: boolean) => void;
}

export const useAudit = create<AuditState>((set) => ({
  open: false,
  loading: false,
  path: null,
  tokenFindings: [],
  critique: '',
  openAudit: (path) => set({ open: true, path, tokenFindings: [], critique: '', loading: true }),
  closeAudit: () => set({ open: false, path: null, loading: false }),
  setResults: (tokenFindings, critique) => set({ tokenFindings, critique, loading: false }),
  setLoading: (loading) => set({ loading }),
}));
