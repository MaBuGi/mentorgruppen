// For sig selv, så mediabunny (komprimer.ts) først hentes, når en mentor lægger en video op.
export const MAX_VIDEO = 50 * 1024 * 1024; // skal passe med file_size_limit på bucket 'koncept_video' (schema.sql)
export class KanIkkeKomprimere extends Error {
  constructor() { super('Denne browser kan ikke komprimere video.'); }
}
