'use client';

import dynamic from 'next/dynamic';

const MelodyApp = dynamic(() => import('@/components/MelodyApp'), { ssr: false });

export default function ChatPage(){return <MelodyApp/>}
