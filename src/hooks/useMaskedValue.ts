import { useCallback, useState } from "react";
import { http } from "@/lib/api";

/**
 * Mask + reveal for sensitive fields (README Step 10 row 7).
 * Values arrive masked; revealing calls the audited API endpoint once and
 * returns every revealable field together.
 */
export interface MaskedContact {
  email: string;
  phone: string;
  birthday: string;
  facebook_url: string;
}

export function useMaskedValue(participantId: string, masked: MaskedContact) {
  const [revealed, setRevealed] = useState<MaskedContact | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reveal = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await http.get<MaskedContact>(`/participants/${participantId}/reveal`);
      setRevealed(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Reveal failed");
    } finally {
      setLoading(false);
    }
  }, [participantId]);

  const mask = useCallback(() => setRevealed(null), []);

  return {
    email: revealed?.email ?? masked.email,
    phone: revealed?.phone ?? masked.phone,
    birthday: revealed?.birthday ?? masked.birthday,
    facebook_url: revealed?.facebook_url ?? masked.facebook_url,
    isRevealed: revealed !== null,
    reveal,
    mask,
    loading,
    error,
  };
}
