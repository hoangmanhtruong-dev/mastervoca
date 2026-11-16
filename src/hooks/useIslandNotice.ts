'use client';

import { useCallback, useRef, useState } from 'react';
import type { IslandNotice } from '@/components/island/GameStatusIsland';

export function useIslandNotice(): {
  notice: IslandNotice | null;
  notify: (n: Omit<IslandNotice, 'id'>) => void;
} {
  const [notice, setNotice] = useState<IslandNotice | null>(null);
  const nextId = useRef(1);

  const notify = useCallback((n: Omit<IslandNotice, 'id'>) => {
    const id = nextId.current++;
    setNotice({ ...n, id });
  }, []);

  return { notice, notify };
}
