import React from 'react';
import { BrandPalette } from '../theme';

export type NodeIconKind =
  | 'browser'
  | 'server'
  | 'resolver'
  | 'db'
  | 'cache'
  | 'root'
  | 'com'
  | 'ns'
  | 'lb'
  | 'user';

export function resolveIconKind(id: string): NodeIconKind {
  const k = id.toLowerCase();
  if (k.includes('browser') || k.includes('client') || k.includes('web')) {
    return 'browser';
  }
  if (k.includes('resolver') || k.includes('dns')) {
    return 'resolver';
  }
  if (k === 'root' || k.includes('root')) {
    return 'root';
  }
  if (k === 'com' || k.includes('tld') || k.includes('.com')) {
    return 'com';
  }
  if (k === 'ns' || k.includes('nameserver') || k.includes('auth')) {
    return 'ns';
  }
  if (k.includes('db') || k.includes('database') || k.includes('sql') || k.includes('postgres')) {
    return 'db';
  }
  if (k.includes('cache') || k.includes('redis') || k.includes('cdn')) {
    return 'cache';
  }
  if (k.includes('lb') || k.includes('balancer') || k.includes('proxy') || k.includes('gateway')) {
    return 'lb';
  }
  if (k.includes('user') || k.includes('person')) {
    return 'user';
  }
  return 'server';
}

export function resolveNodeAccent(id: string, brand: BrandPalette): string {
  const kind = resolveIconKind(id);
  switch (kind) {
    case 'browser':
    case 'user':
      return brand.cyan;
    case 'resolver':
    case 'lb':
      return brand.blue;
    case 'cache':
      return brand.amber;
    case 'root':
    case 'com':
    case 'ns':
    case 'db':
      return brand.violet;
    case 'server':
    default:
      return brand.blue;
  }
}

interface IconProps {
  kind: NodeIconKind;
  color: string;
  size?: number;
}

export const NodeIcon: React.FC<IconProps> = ({ kind, color, size = 38 }) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 36 36',
    fill: 'none',
    stroke: color,
    strokeWidth: 2.3,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (kind) {
    case 'browser':
      return (
        <svg {...common}>
          <rect x="4" y="6" width="28" height="24" rx="4" />
          <line x1="4" y1="13" x2="32" y2="13" />
          <circle cx="8.5" cy="9.5" r="1" fill={color} stroke="none" />
          <circle cx="12.5" cy="9.5" r="1" fill={color} stroke="none" />
          <rect x="9" y="17.5" width="18" height="7.5" rx="2" strokeOpacity={0.7} />
        </svg>
      );
    case 'resolver':
      return (
        <svg {...common}>
          <circle cx="18" cy="18" r="13" />
          <ellipse cx="18" cy="18" rx="6" ry="13" />
          <line x1="5.5" y1="14" x2="30.5" y2="14" />
          <line x1="5.5" y1="22" x2="30.5" y2="22" />
        </svg>
      );
    case 'db':
      return (
        <svg {...common}>
          <ellipse cx="18" cy="9" rx="11" ry="4.5" />
          <path d="M7 9v18c0 2.5 4.9 4.5 11 4.5s11-2 11-4.5V9" />
          <path d="M7 18c0 2.5 4.9 4.5 11 4.5s11-2 11-4.5" />
        </svg>
      );
    case 'cache':
      return (
        <svg {...common}>
          <path d="M20 4L8 20h9l-1 12 12-16h-9l1-12z" />
        </svg>
      );
    case 'lb':
      return (
        <svg {...common}>
          <line x1="4" y1="18" x2="15" y2="18" />
          <path d="M15 18l8-8h7" />
          <path d="M15 18l8 8h7" />
          <polyline points="26,6 30,10 26,14" />
          <polyline points="26,22 30,26 26,30" />
        </svg>
      );
    case 'user':
      return (
        <svg {...common}>
          <circle cx="18" cy="12" r="5" />
          <path d="M7 30c0-5.5 4.9-9.5 11-9.5S29 24.5 29 30" />
        </svg>
      );
    case 'root':
      return (
        <svg {...common}>
          <rect x="6" y="6" width="24" height="10" rx="3" />
          <rect x="6" y="20" width="24" height="10" rx="3" />
          <circle cx="11" cy="11" r="1.4" fill={color} stroke="none" />
          <circle cx="11" cy="25" r="1.4" fill={color} stroke="none" />
          <circle cx="24" cy="11" r="2.2" fill={color} stroke="none" />
          <line x1="17" y1="25" x2="25" y2="25" />
        </svg>
      );
    case 'com':
      return (
        <svg {...common}>
          <rect x="6" y="6" width="24" height="10" rx="3" />
          <rect x="6" y="20" width="24" height="10" rx="3" />
          <circle cx="11" cy="11" r="1.3" fill={color} stroke="none" />
          <circle cx="11" cy="25" r="1.3" fill={color} stroke="none" />
          <polyline points="19,9 24,11 19,13" />
          <line x1="17" y1="25" x2="25" y2="25" />
        </svg>
      );
    case 'ns':
      return (
        <svg {...common}>
          <rect x="6" y="6" width="24" height="10" rx="3" />
          <rect x="6" y="20" width="24" height="10" rx="3" />
          <circle cx="11" cy="11" r="1.3" fill={color} stroke="none" />
          <circle cx="11" cy="25" r="1.3" fill={color} stroke="none" />
          <path d="M21 9l4 2-4 2V9z" fill={color} stroke="none" />
          <rect x="19" y="23" width="6" height="4" rx="1" />
        </svg>
      );
    case 'server':
    default:
      return (
        <svg {...common}>
          <rect x="6" y="5" width="24" height="8" rx="2.5" />
          <rect x="6" y="14" width="24" height="8" rx="2.5" />
          <rect x="6" y="23" width="24" height="8" rx="2.5" />
          <circle cx="10.5" cy="9" r="1.2" fill={color} stroke="none" />
          <circle cx="10.5" cy="18" r="1.2" fill={color} stroke="none" />
          <circle cx="10.5" cy="27" r="1.2" fill={color} stroke="none" />
        </svg>
      );
  }
};

export const LockIcon: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 20,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2.3}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="4" y="11" width="16" height="10" rx="3" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    <circle cx="12" cy="16" r="1.2" fill={color} stroke="none" />
  </svg>
);
