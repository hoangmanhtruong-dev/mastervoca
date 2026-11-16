'use client';

import React from 'react';
import type { KidsWord } from '@/data/kidsData';
import { KIDS_IMAGES } from '@/data/kidsImages';

/** Hình của một từ: ảnh minh hoạ nếu có (public/kids), nếu không thì emoji. Tự co theo khung cha. */
export const KidsPicture: React.FC<{ word: KidsWord }> = ({ word }) => {
  const src = KIDS_IMAGES[word.slug];
  return (
    <span className="flex h-full w-full items-center justify-center" style={{ containerType: 'size' }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- xuất tĩnh (output: export), ảnh cục bộ
        <img src={src} alt="" draggable={false} className="h-full w-full select-none object-contain" />
      ) : (
        <span aria-hidden style={{ fontSize: '68cqmin', lineHeight: 1 }}>
          {word.emoji}
        </span>
      )}
    </span>
  );
};
