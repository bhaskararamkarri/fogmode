export function RouteMark({ className = "h-4 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 12"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <line
        x1="4"
        y1="6"
        x2="24"
        y2="6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeOpacity="0.45"
      />
      <circle cx="4" cy="6" r="2.2" fill="currentColor" />
      <rect
        x="11.5"
        y="3.5"
        width="5"
        height="5"
        transform="rotate(45 14 6)"
        fill="#e5942d"
      />
      <circle cx="24" cy="6" r="2.2" fill="currentColor" />
    </svg>
  );
}
