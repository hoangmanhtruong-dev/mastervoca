'use client';

import React from 'react';
import { FallingWordsArena } from '@/components/FallingWordsArena';
import type { GameProps } from './types';

/** Sinh tồn vô tận = Chữ rơi chạy ở chế độ vô tận */
const EndlessGame: React.FC<GameProps> = (props) => <FallingWordsArena {...props} endless />;

export default EndlessGame;
