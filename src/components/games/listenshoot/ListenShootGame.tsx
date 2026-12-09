'use client';

import React from 'react';
import { FallingWordsArena } from '@/components/games/falling/FallingWordsArena';
import type { GameProps } from '@/games/types';

/** Nghe rồi bắn = Chữ rơi ở chế độ nghe: không hiện chữ, chỉ phát âm */
const ListenShootGame: React.FC<GameProps> = (props) => <FallingWordsArena {...props} listen />;

export default ListenShootGame;
