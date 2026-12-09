'use client';

import React from 'react';
import './gamekit.css';

export type VoxelButtonVariant = 'go' | 'warn' | 'brand' | 'danger' | 'alt';
export type VoxelButtonSize = 'sm' | 'md' | 'lg';

export interface VoxelButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: VoxelButtonVariant;
  size?: VoxelButtonSize;
  fullWidth?: boolean;
}

const VARIANT_CLASS: Record<VoxelButtonVariant, string> = {
  go: 'gk-btn-go',
  warn: 'gk-btn-warn',
  brand: 'gk-btn-brand',
  danger: 'gk-btn-danger',
  alt: 'gk-btn-alt',
};

const SIZE_CLASS: Record<VoxelButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs gap-1.5',
  md: 'px-4 py-2.5 text-sm gap-2',
  lg: 'px-5 py-3.5 text-base gap-2',
};

export const VoxelButton: React.FC<VoxelButtonProps> = ({
  variant = 'alt',
  size = 'md',
  fullWidth = false,
  type = 'button',
  className = '',
  children,
  ...rest
}) => {
  return (
    <button
      type={type}
      className={`gk-btn inline-flex items-center justify-center tracking-wide ${VARIANT_CLASS[variant]} ${SIZE_CLASS[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};
