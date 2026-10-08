import Link from 'next/link';
import { Wordmark } from '@/components/Wordmark';
import { ThemeToggle } from '@/components/ThemeToggle';

const ROOMS = ['101', '201', '301', '401'];

export default function Home() {
  return (
    <main className="poster-bg min-h-screen flex items-center justify-center p-6">
      <div className="nb-card w-full max-w-xl p-8 space-y-8">
        <div className="space-y-3">
          <Wordmark size="md" />
          <p className="nb-label">Round 2 · Evaluation hub</p>
        </div>
        <Link href="/evaluator" className="nb-btn bg-red text-white w-full text-xl py-4">Evaluator login →</Link>
        <div className="space-y-3">
          <p className="nb-label">Live queue boards (LED screens)</p>
          <div className="grid grid-cols-2 gap-3">
            {ROOMS.map((r, i) => (
              <Link key={r} href={`/board/${r}`}
                className={`nb-btn text-lg ${['bg-green text-white', 'bg-mustard', 'bg-blue text-white', 'bg-sage'][i]}`}>
                AB3 {r}
              </Link>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between">
          <Link href="/admin" className="text-sm font-bold underline">Admin</Link>
          <ThemeToggle />
        </div>
      </div>
    </main>
  );
}
