import { useCallback, useState } from "react";
import { http } from "@/lib/api";

/**
 * Mask + reveal for sensitive fields (README Step 10 row 7).
 * Values arrive masked; revealing calls the audited API endpoint.
 */
export function useMaskedValue(participantId: string, masked: { email: string; phone: string }) {
  const [revealed, setRevealed] = useState<{ email: string; phone: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reveal = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await http.get<{ email: string; phone: string }>(`/participants/${participantId}/reveal`);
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
    isRevealed: revealed !== null,
    reveal,
    mask,
    loading,
    error,
  };
}
