import { usernameAvatar, type AvatarCollar, type AvatarHead } from '@/lib/username-avatar';
import { cn } from '@/lib/utils';
import { memo, type CSSProperties } from 'react';

// Shapes live in a 44-unit square, around the middle of the head. The classes (`avatar-*`,
// styles.css) carry the colours, so switching the theme repaints without rendering. Nothing of
// the username reaches the markup.
//
// ⛔ Subpaths drawn in one <path> must all run the same way round: heads clockwise like FACE,
// collars counter-clockwise like NECK_AND_SHOULDERS. One that runs the other way punches a hole
// where it overlaps the rest.

/** Hair and headwear, added to the outline of the face. */
const HEAD: Record<AvatarHead, string> = {
  bare: '',
  crop: 'M-7.4 .8C-8.8 -7.6 -5.4 -11.8 .8 -11.7C6.6 -11.7 9.2 -7.4 7.4 .8L6 -2H-6Z',
  quiff: 'M-7.2 .6C-9 -6 -8 -10.4 -4.4 -11.4C-1.4 -14.8 6.6 -15 9.8 -11.4C10.6 -8.4 8.6 -4 7.2 .6Z',
  parting:
    'M-7.6 2.6C-10 -5 -7.6 -11.6 -2.4 -12.2C-1.6 -11.8 -1.2 -11.6 -.8 -11.2C5 -13.4 9.8 -8.4 8.6 -2C8.2 .4 7.8 1.8 7.4 2.6L6 -1H-6Z',
  curls:
    'M-11.2 -4.3a3.3 3.3 0 1 1 6.6 0a3.3 3.3 0 1 1 -6.6 0ZM-10.7 -7a3.7 3.7 0 1 1 7.4 0a3.7 3.7 0 1 1 -7.4 0ZM-8.3 -9.3a3.1 3.1 0 1 1 6.2 0a3.1 3.1 0 1 1 -6.2 0ZM-6.3 -10.7a3.6 3.6 0 1 1 7.2 0a3.6 3.6 0 1 1 -7.2 0ZM-3.2 -11.2a3.3 3.3 0 1 1 6.6 0a3.3 3.3 0 1 1 -6.6 0ZM-0.9 -10.7a3.7 3.7 0 1 1 7.4 0a3.7 3.7 0 1 1 -7.4 0ZM2.2 -9.2a3.1 3.1 0 1 1 6.2 0a3.1 3.1 0 1 1 -6.2 0ZM3.4 -6.9a3.6 3.6 0 1 1 7.2 0a3.6 3.6 0 1 1 -7.2 0ZM4.6 -4.2a3.3 3.3 0 1 1 6.6 0a3.3 3.3 0 1 1 -6.6 0ZM-7.4 -4a7.4 7.4 0 1 1 14.8 0a7.4 7.4 0 1 1 -14.8 0Z',
  afro: 'M-12 -3.4C-12 -10.6 -6.6 -15 0 -15S12 -10.6 12 -3.4C12 2 9.6 6.4 6 7.4H-6C-9.6 6.4 -12 2 -12 -3.4Z',
  bob: 'M-10.6 7.6C-8.4 3.4 -9 -.4 -8.4 -4C-7.4 -9.6 -4 -11.9 .6 -11.8C5.6 -11.7 8.2 -8.8 8.7 -4C9 0 8.6 3.4 10.4 6.8C8.4 9.2 6 9 4.4 6.6H-4.6C-6.2 9.2 -8.8 9.4 -10.6 7.6Z',
  waves:
    'M-8 -3C-8.4 -9.4 -4.6 -12 .4 -11.9C6 -11.9 9 -8.6 8.7 -3.4C8.4 -.8 10.8 .6 10.4 3.4C10.1 5.4 12.2 7 11.4 9.8C10.8 12 8.4 13 6 12.8H-6.2C-8.6 13 -11 11.8 -11.6 9.4C-12 7.2 -9.8 6 -10.2 3.4C-10.5 1 -7.8 -.4 -8 -3Z',
  bun: 'M-7.3 .4C-8.5 -7.6 -5 -11 -1.2 -11C-3 -12.4 -2 -16.4 1.6 -16.4S6.2 -12.4 4.4 -10.4C7.6 -8.8 8.2 -5 7.3 .4L5.6 -3H-5.6Z',
  ponytail:
    'M-7.3 .4C-8.5 -7.8 -5 -11.5 0 -11.5C3.6 -11.5 6 -9.8 7 -7.4C11.4 -9.2 14.4 -4.4 13.2 2C12.4 6.4 12.8 9 10.6 11.8C9.6 9 9.8 3.6 7.2 .4L5.6 -3H-5.6Z',
  beanie: 'M-8.4 -2.6C-9 -10 -5.4 -14.2 0 -14.2S9 -10 8.4 -2.6C8.4 -1.2 -8.4 -1.2 -8.4 -2.6Z',
  cap: 'M-7.8 -3.6C-8 -10.4 -4.8 -13 0 -13S7.8 -10.4 8 -5.4C11.8 -5.2 14.8 -4.2 15.4 -2.4C11 -1.8 -4 -1.8 -7.8 -3.6Z',
  hat: 'M-13.4 -4.6C-10 -5.6 -7.4 -5.6 -7.2 -7C-7 -12 -5.2 -14.4 -2.6 -14C-1 -13.6 1 -13.6 2.6 -14C5.2 -14.4 7 -12 7.2 -7C7.4 -5.6 10 -5.6 13.4 -4.6C11 -1.8 5 -1.2 0 -1.2S-11 -1.8 -13.4 -4.6Z',
};

/** Added to the outline of the shoulders. */
const COLLAR: Record<AvatarCollar, string> = {
  none: '',
  sweater: 'M5 8.6C3 9.8 -3 9.8 -5 8.6L-6 17H6Z',
  shirt: 'M-4.4 9.4L-8.6 14.4L-4.6 19.4L0 15.4L4.6 19.4L8.6 14.4L4.4 9.4Z',
  hoodie: 'M10 17.5C11.4 11.6 6.6 9 3.4 10H-3.4C-6.6 9 -11.4 11.6 -10 17.5Z',
};

const FACE = [
  'M-6.4 -2C-6.4 -7.4 -4 -9.8 0 -9.8S6.4 -7.4 6.4 -2C6.4 3 4.4 8.8 0 8.8S-6.4 3 -6.4 -2Z',
  'M-6.9 -2C-6.9 -7.4 -4 -9.8 0 -9.8S6.9 -7.4 6.9 -2C6.9 3 5.2 9 0 9S-6.9 3 -6.9 -2Z',
  'M-6.6 -2C-6.6 -7.4 -4 -9.8 0 -9.8S6.6 -7.4 6.6 -2C6.6 3 4.4 9.8 0 9.8S-6.6 3 -6.6 -2Z',
] as const;

const NECK_AND_SHOULDERS = [
  'M-3.5 4V11C-3.8 13.4 -9.6 13.8 -12.6 19.5C-14 24 -14.2 32 -14.2 44H14.2C14.2 32 14 24 12.6 19.5C9.6 13.8 3.8 13.4 3.5 11V4Z',
  'M-3.5 4V11C-3.8 13.4 -11.6 13.8 -14.6 19.5C-16 24 -16.2 32 -16.2 44H16.2C16.2 32 16 24 14.6 19.5C11.6 13.8 3.8 13.4 3.5 11V4Z',
  'M-3.5 4V11C-3.8 13.4 -13.6 13.8 -16.6 19.5C-18 24 -18.2 32 -18.2 44H18.2C18.2 32 18 24 16.6 19.5C13.6 13.8 3.8 13.4 3.5 11V4Z',
] as const;

interface UsernameAvatarProps {
  username: string;
  /** Size and corners: the tile itself has none. */
  className?: string;
}

/** Decoration: the name is always written beside it, so screen readers skip it. */
export const UsernameAvatar = memo(function UsernameAvatar({
  username,
  className,
}: UsernameAvatarProps) {
  const spec = usernameAvatar(username);
  const side = spec.lightFromRight ? 1 : -1;
  const x = 22 + (spec.shift - 1) * 1.6 + side * 1.1;

  const figure = (
    <>
      <path d={`${NECK_AND_SHOULDERS[spec.shoulders]}${COLLAR[spec.collar]}`} />
      <path
        d={`${FACE[spec.face]}${HEAD[spec.head]}`}
        transform={`rotate(${(spec.tilt - 2) * 4} 0 8)${spec.flip ? ' scale(-1 1)' : ''}`}
      />
    </>
  );

  return (
    <span
      aria-hidden="true"
      data-slot="username-avatar"
      className={cn('username-avatar block overflow-hidden', className)}
      style={
        {
          '--avatar-hue': spec.hue.hue - 264,
          '--avatar-chroma': spec.hue.chroma,
        } as CSSProperties
      }
    >
      <svg viewBox="0 0 44 44" className="block size-full">
        {/* The light is the same figure behind, showing on one side: no clip path, so no ids. */}
        <g transform={`translate(${x.toFixed(1)} 20.6) scale(1.1)`}>
          <g className="avatar-light">{figure}</g>
          <g className="avatar-figure" transform={`translate(${side * -2.2} 1.1)`}>
            {figure}
          </g>
        </g>
      </svg>
    </span>
  );
});
