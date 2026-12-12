export function Mark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="9" fill="#9d3b2c" />
      <path
        d="M16 7.5a8.5 8.5 0 1 0 7.7 5"
        fill="none"
        stroke="#fffdf8"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M21.8 6.6v5.8h-5.8"
        fill="none"
        stroke="#fffdf8"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
