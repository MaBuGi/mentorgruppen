// Billeder skaleres ned i browseren før upload: længste side højst 1800 px, JPEG kvalitet 0,8.
// Et mobilfoto af en håndskrevet side (typisk 3–6 MB) bliver dermed ≈ 0,2–0,5 MB og er stadig let at læse.
// <img> respekterer mobilens EXIF-rotation, så siden står rigtigt.
export const MAX_SIDE = 1800;
export const MAX_PAGES = 6;

export async function compressImage(file: File, maxSide = MAX_SIDE, quality = 0.8): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw new Error(`"${file.name}" kan ikke læses som billede. Brug JPG eller PNG. (iPhone-billeder i HEIC: send dem fra telefonen, eller tag et skærmbillede.)`);
    }
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#ffffff'; // gennemsigtige PNG'er får hvid baggrund
    g.fillRect(0, 0, w, h);
    g.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality));
    if (!blob) throw new Error(`"${file.name}" kunne ikke komprimeres.`);
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const fmtBytes = (b: number) => (b < 1024 * 1024 ? `${Math.round(b / 1024)} kB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
