'use client';

import React, { useSyncExternalStore } from 'react';
import { SPEECH_IDLE, speechStore, type SpeechActivity } from '@/lib/core/speechActivity';

export const useSpeechActivity = (): SpeechActivity => useSyncExternalStore(speechStore.subscribe, speechStore.get, () => SPEECH_IDLE);

const BARS = [0, 1, 2, 3, 4, 5, 6];

/** Sóng âm mô phỏng; đổi `beat` thì cả cụm nhún một nhịp */
export const Waveform: React.FC<{ beat: number; className?: string }> = ({ beat, className = '' }) => (
  <span data-testid="island-wave" aria-hidden className={`island-wave ${className}`}>
    <span key={beat} className={beat > 0 ? 'island-wave-beat' : 'island-wave-group'}>
      {BARS.map((i) => (
        <i key={i} style={{ animationDelay: `${(i * 137) % 600}ms` }} />
      ))}
    </span>
  </span>
);
