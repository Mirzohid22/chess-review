import type { ReactNode } from "react";

function Icon({ children, className = "w-6 h-6" }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

type Props = { className?: string };

export const BackIcon = (p: Props) => <Icon {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></Icon>;
export const CloseIcon = (p: Props) => <Icon {...p}><path d="M6 6l12 12M18 6L6 18" /></Icon>;
export const AddIcon = (p: Props) => <Icon {...p}><path d="M12 5v14M5 12h14" /></Icon>;
export const LeftIcon = (p: Props) => <Icon {...p}><path d="M15 5l-7 7 7 7" /></Icon>;
export const RightIcon = (p: Props) => <Icon {...p}><path d="M9 5l7 7-7 7" /></Icon>;
export const DownIcon = (p: Props) => <Icon {...p}><path d="M5 9l7 7 7-7" /></Icon>;
export const LinesIcon = (p: Props) => <Icon {...p}><path d="M4 6.5h16M4 12h16M4 17.5h9" /></Icon>;
export const FlipIcon = (p: Props) => <Icon {...p}><path d="M7 4v15M3.5 15.5L7 19l3.5-3.5M17 20V5M13.5 8.5L17 5l3.5 3.5" /></Icon>;
export const SoundOnIcon = (p: Props) => <Icon {...p}><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /></Icon>;
export const SoundOffIcon = (p: Props) => <Icon {...p}><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5" /></Icon>;
export const SettingsIcon = (p: Props) => <Icon {...p}><path d="M4 7h7M17 7h3M4 17h3M13 17h7" /><circle cx="14" cy="7" r="2.5" /><circle cx="10" cy="17" r="2.5" /></Icon>;
export const DeviceIcon = (p: Props) => <Icon {...p}><path d="M3.5 5h17v11h-17zM9 20h6M12 16v4" /></Icon>;
export const SunIcon = (p: Props) => <Icon {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></Icon>;
export const MoonIcon = (p: Props) => <Icon {...p}><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" /></Icon>;
export const RetryIcon = (p: Props) => <Icon {...p}><path d="M4 5v5h5M4.5 10a8 8 0 1 1-.5 4" /></Icon>;
export const BestIcon = (p: Props) => (
  <Icon {...p}><path d="M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.7L7 19l1.1-5.5L4 9.7 9.6 9z" /></Icon>
);

/** How fast the game was: bullet, blitz, rapid or daily. */
export function TimeClassIcon({ timeClass }: { timeClass: string }) {
  if (timeClass === "daily") {
    return (
      <Icon className="w-5 h-5 text-amber-600 dark:text-amber-300">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" />
      </Icon>
    );
  }
  if (timeClass === "rapid" || timeClass === "classical") {
    return (
      <Icon className="w-5 h-5 text-emerald-600 dark:text-emerald-400">
        <circle cx="12" cy="13.5" r="7.5" />
        <path d="M12 9.5v4M9.5 2.5h5" />
      </Icon>
    );
  }
  if (timeClass === "bullet") {
    return (
      <Icon className="w-5 h-5 text-orange-600 dark:text-orange-300">
        <path d="M3 9h10c4 0 7 1.5 8 3-1 1.5-4 3-8 3H3zM8 9v6" />
      </Icon>
    );
  }
  return (
    <Icon className="w-5 h-5 text-yellow-600 dark:text-yellow-300">
      <path d="M13 2L5 13.5h6L10 22l9-12h-6.5z" fill="currentColor" />
    </Icon>
  );
}
