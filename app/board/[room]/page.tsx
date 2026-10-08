import { Suspense } from 'react';
import { Board } from '@/components/Board';

async function RoomBoard({ params }: { params: Promise<{ room: string }> }) {
  const { room } = await params;
  return <Board room={room.replace(/\D/g, '')} />;
}

export default function BoardPage({ params }: { params: Promise<{ room: string }> }) {
  return (
    <Suspense fallback={<div className="poster-bg grid h-screen place-items-center font-display text-[6vh] uppercase">Loading queue…</div>}>
      <RoomBoard params={params} />
    </Suspense>
  );
}
