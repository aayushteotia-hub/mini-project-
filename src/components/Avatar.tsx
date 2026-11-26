import React from 'react';

interface AvatarProps {
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  faceRegistered?: boolean;
}

const PALETTES = [
  'bg-indigo-100 text-indigo-800 border-indigo-200',
  'bg-sky-100 text-sky-800 border-sky-200',
  'bg-amber-100 text-amber-800 border-amber-200',
  'bg-emerald-100 text-emerald-800 border-emerald-200',
  'bg-blue-100 text-blue-800 border-blue-200',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function pickPalette(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % PALETTES.length;
  }
  return PALETTES[Math.abs(hash) % PALETTES.length];
}

export const Avatar: React.FC<AvatarProps> = ({ name, size = 'md', faceRegistered }) => {
  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9 text-xs rounded-lg'
      : size === 'lg'
        ? 'w-14 h-14 text-base rounded-xl'
        : size === 'xl'
          ? 'w-16 h-16 text-lg rounded-2xl'
          : 'w-11 h-11 text-sm rounded-xl';

  return (
    <div className="relative shrink-0 inline-flex">
      <div
        className={`${sizeClass} ${pickPalette(name)} border font-bold flex items-center justify-center select-none shadow-xs`}
        aria-label={name}
      >
        {getInitials(name)}
      </div>
      {faceRegistered !== undefined && (
        <span
          title={faceRegistered ? 'Face Template Registered' : 'Face Not Registered'}
          className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full ring-2 ring-white flex items-center justify-center ${
            faceRegistered ? 'bg-emerald-500' : 'bg-amber-400'
          }`}
        />
      )}
    </div>
  );
};
