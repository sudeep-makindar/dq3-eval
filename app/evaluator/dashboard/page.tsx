import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { Dashboard } from '@/components/Dashboard';

async function Gate() {
  if (!(await getSession())) redirect('/evaluator');
  return <Dashboard />;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center font-display text-3xl uppercase">Loading panel…</div>}>
      <Gate />
    </Suspense>
  );
}
