import { useEffect, useState } from 'react';

// Et midlertidigt link (blob:) til en fil i browseren. Laves og frigives i samme effekt, så linket aldrig er frigivet,
// mens det er i brug (en useMemo med oprydning ved siden af gik galt i StrictMode).
export function useObjektUrl(b: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!b) { setUrl(null); return; }
    const u = URL.createObjectURL(b);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [b]);
  return url;
}
