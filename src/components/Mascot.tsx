import React from 'react';

export type MascotMood = 'happy' | 'cheer' | 'wave' | 'sleep' | 'sad';

export interface MascotProps {
  mood?: MascotMood;
  size?: number;
  className?: string;
  label?: string;
}

export const Mascot: React.FC<MascotProps> = ({
  mood = 'happy',
  size = 96,
  className,
  label,
}) => {
  const classes = className ? `select-none ${className}` : 'select-none';

  return (
    // eslint-disable-next-line @next/next/no-img-element -- SVG tĩnh nội bộ, không dùng qua Next Image optimization
    <img
      src={`/mascot/mo-${mood}.svg`}
      width={size}
      height={size}
      alt={label ?? ''}
      aria-hidden={label ? undefined : true}
      draggable={false}
      className={classes}
    />
  );
};
