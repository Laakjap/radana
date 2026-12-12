// Pages here answer in seconds; anything slower is a fault, so stop at 30 s, not Vercel's 300 s.
export const maxDuration = 30;

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
