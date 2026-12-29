interface Fts26LogoProps {
  className?: string;
}

/**
 * Crisp typographic FTS / 26 • brand mark matching the official FTSDUAENAM identity.
 * Automatically adapts between Light Mode and Dark Mode via Tailwind classes.
 */
export function Fts26Logo({ className = "" }: Fts26LogoProps) {
  return (
    <span
      className={`inline-flex items-baseline gap-1 select-none leading-none text-slate-900 dark:text-white ${className}`}
      aria-label="FTSDUAENAM"
    >
      <span className="font-sans text-[13px] font-black tracking-[0.04em]">FTS</span>
      <span
        className="mx-[1px] inline-block h-[13px] w-[2.5px] -skew-x-[18deg] translate-y-[1.5px] rounded-[0.5px] bg-[#2563EB] dark:bg-[#3B82F6]"
        aria-hidden="true"
      />
      <span className="font-serif text-[15px] italic font-normal tracking-tight">26</span>
      <span
        className="ml-[1px] inline-block h-[4.5px] w-[4.5px] translate-y-[-0.5px] rounded-full bg-[#2563EB] dark:bg-[#3B82F6]"
        aria-hidden="true"
      />
    </span>
  );
}
