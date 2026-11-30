import React from 'react';
import { cn } from '../lib/utils';

export type WebHeaderNavId = 'home' | 'explore' | 'events' | 'guides' | 'marketplace';

interface WebHeaderNavIconProps {
  id: string;
  active: boolean;
  className?: string;
}

/**
 * Distinct, crafted duotone SVG icons exclusively for the desktop web header navigation.
 * Keeps each section visually unmistakable and differentiated from the mobile bottom tab bar.
 */
export const WebHeaderNavIcon: React.FC<WebHeaderNavIconProps> = ({
  id,
  active,
  className,
}) => {
  const strokeWidth = active ? 2 : 1.7;

  switch (id as WebHeaderNavId) {
    // Home: Sunlit City Horizon / Valencia Hub (distinct from mobile House icon)
    case 'home':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={cn('w-[22px] h-[22px] transition-transform duration-200 group-hover:-translate-y-0.5', className)}
        >
          {/* Soft duotone sun & skyline fill */}
          <circle
            cx="17.5"
            cy="6.5"
            r="2.75"
            className={cn(
              'transition-colors duration-200',
              active
                ? 'fill-amber-300/80 stroke-amber-500'
                : 'fill-amber-200/50 stroke-current group-hover:fill-amber-200/80'
            )}
            strokeWidth={strokeWidth}
          />
          <path
            d="M4 20V11.5L9 8.5L14 11.5V20H4Z"
            className={cn(
              'transition-colors duration-200',
              active ? 'fill-brand-blue/15' : 'fill-slate-200/50 group-hover:fill-brand-blue/10'
            )}
          />
          <path
            d="M3 20H21"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <path
            d="M4.5 20V11.4a.8.8 0 0 1 .4-.69l4.1-2.46a.8.8 0 0 1 .82 0l4.1 2.46a.8.8 0 0 1 .4.69V20"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M14.3 13.5h4.2a1 1 0 0 1 1 1V20"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M9.4 20v-3.5"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </svg>
      );

    // Find Pro: Verified Trusted Professional Badge (distinct from mobile Magnifying Glass)
    case 'explore':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={cn('w-[22px] h-[22px] transition-transform duration-200 group-hover:-translate-y-0.5', className)}
        >
          <path
            d="M12 2.75l2.2 1.25 2.55-.1 1.2 2.25 2.25 1.2-.1 2.55L21.35 12l-1.25 2.2.1 2.55-2.25 1.2-1.2 2.25-2.55-.1L12 21.35l-2.2-1.25-2.55.1-1.2-2.25-2.25-1.2.1-2.55L2.65 12l1.25-2.2-.1-2.55 2.25-1.2 1.2-2.25 2.55.1L12 2.75z"
            className={cn(
              'transition-colors duration-200',
              active
                ? 'fill-brand-blue/15 stroke-current'
                : 'fill-slate-100/80 stroke-current group-hover:fill-brand-blue/10'
            )}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <path
            d="M8.75 12.25l2.2 2.2 4.4-4.6"
            stroke="currentColor"
            strokeWidth={active ? 2.2 : 1.85}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    // Events: Event Ticket Pass with Star (distinct from mobile Calendar grid)
    case 'events':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={cn('w-[22px] h-[22px] transition-transform duration-200 group-hover:-translate-y-0.5', className)}
        >
          <path
            d="M3.5 7.5A2 2 0 0 1 5.5 5.5h13a2 2 0 0 1 2 2v2.2a2.3 2.3 0 0 0 0 4.6v2.2a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-2.2a2.3 2.3 0 0 0 0-4.6V7.5z"
            className={cn(
              'transition-colors duration-200',
              active
                ? 'fill-brand-blue/15 stroke-current'
                : 'fill-slate-100/80 stroke-current group-hover:fill-brand-blue/10'
            )}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <path
            d="M9.5 6v2M9.5 11v2M9.5 16v2"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <path
            d="M15 9.25l.7 1.42 1.56.23-1.13 1.1.27 1.55L15 12.82l-1.4.73.27-1.55-1.13-1.1 1.56-.23L15 9.25z"
            className={cn(
              'transition-colors duration-200',
              active ? 'fill-amber-400 stroke-amber-500' : 'fill-current/20 stroke-current'
            )}
            strokeWidth={1.35}
            strokeLinejoin="round"
          />
        </svg>
      );

    // Guides: Folded City Map & Compass Pin (distinct from mobile BookOpen icon)
    case 'guides':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={cn('w-[22px] h-[22px] transition-transform duration-200 group-hover:-translate-y-0.5', className)}
        >
          <path
            d="M3.5 6.4L9 4.5l6 2 5.5-1.9v13L15 19.5l-6-2-5.5 1.9v-13z"
            className={cn(
              'transition-colors duration-200',
              active
                ? 'fill-brand-blue/15 stroke-current'
                : 'fill-slate-100/80 stroke-current group-hover:fill-brand-blue/10'
            )}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <path
            d="M9 4.5v13M15 6.5v13"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <circle
            cx="12"
            cy="11.2"
            r="1.4"
            className={cn(
              'transition-colors duration-200',
              active ? 'fill-brand-blue' : 'fill-current'
            )}
          />
        </svg>
      );

    // Stuff / Marketplace: Local Market Tote Bag with Price Tag Accent (distinct from mobile Shirt icon)
    case 'marketplace':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={cn('w-[22px] h-[22px] transition-transform duration-200 group-hover:-translate-y-0.5', className)}
        >
          <path
            d="M5.2 8.5h13.6l1.1 10.2a2 2 0 0 1-2 2.2H6.1a2 2 0 0 1-2-2.2L5.2 8.5z"
            className={cn(
              'transition-colors duration-200',
              active
                ? 'fill-brand-blue/15 stroke-current'
                : 'fill-slate-100/80 stroke-current group-hover:fill-brand-blue/10'
            )}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <path
            d="M8.75 8.5V6.75a3.25 3.25 0 0 1 6.5 0V8.5"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <path
            d="M9.5 13.25h5"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </svg>
      );

    default:
      return null;
  }
};
