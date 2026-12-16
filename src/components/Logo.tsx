/** A marca do MyParking, como no design. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="var(--accent)" />
        <path
          d="M11 23V9h6a4.5 4.5 0 0 1 0 9h-6"
          fill="none"
          stroke="white"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className={size >= 32 ? 'text-xl font-semibold' : 'text-base font-semibold'}>MyParking</span>
    </div>
  );
}
