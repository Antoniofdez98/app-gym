/** Por qué se denuncia algo. Los mismos que admite `content_reports.reason`. */
export const REASONS = [
  { value: 'offensive', label: 'Es ofensivo o de odio' },
  { value: 'sexual', label: 'Es sexual o violento' },
  { value: 'harassment', label: 'Acosa a alguien' },
  { value: 'impersonation', label: 'Se hace pasar por otra persona' },
  { value: 'other', label: 'Otro motivo' },
] as const;
export type Reason = (typeof REASONS)[number]['value'];
export const reasonLabel = (reason: string) => REASONS.find((r) => r.value === reason)?.label ?? reason;

/** Qué se denuncia: una persona, un aviso, un entrenamiento o cualquier otra cosa del centro. */
export type ReportKind = 'person' | 'announcement' | 'workout' | 'centre';
