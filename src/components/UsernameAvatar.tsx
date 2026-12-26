import {
  usernameAvatar,
  type AvatarBody,
  type AvatarEyes,
  type AvatarMark,
  type AvatarMouth,
  type AvatarTop,
} from '@/lib/username-avatar';
import { cn } from '@/lib/utils';
import { memo, type CSSProperties, type ReactElement, type ReactNode } from 'react';

// Shapes live in a 44-unit square. The classes (`avatar-*`, styles.css) carry the colours, so
// switching the theme repaints without rendering. Nothing of the username reaches the markup.

interface BodyShape {
  d: string;
  /** Where the top of the head is. */
  crown: number;
  /** The line the eyes sit on. */
  eyeLine: number;
  halfWidth: number;
  /** Centre of the head; the middle of the tile unless given. */
  x?: number;
}

const BODY: Record<AvatarBody, BodyShape> = {
  pip: {
    crown: 15,
    eyeLine: 27,
    halfWidth: 13,
    d: 'M9 46V28C9 18.5 13 15 22 15S35 18.5 35 28V46Z',
  },
  dome: { crown: 14, eyeLine: 27, halfWidth: 14, d: 'M8 46V28A14 14 0 0 1 36 28V46Z' },
  ball: {
    crown: 15,
    eyeLine: 28,
    halfWidth: 15,
    d: 'M22 15A16 16 0 0 1 22 47A16 16 0 0 1 22 15Z',
  },
  bun: {
    crown: 20,
    eyeLine: 30,
    halfWidth: 15,
    d: 'M3 46V34C3 24 10 20 22 20S41 24 41 34V46Z',
  },
  pear: {
    crown: 13,
    eyeLine: 24.5,
    halfWidth: 10.5,
    d: 'M5 46C6 38 11.5 34.5 11.5 24.5C11.5 17 15.5 13 22 13S32.5 17 32.5 24.5C32.5 34.5 38 38 39 46Z',
  },
  pebble: {
    crown: 15,
    eyeLine: 28,
    halfWidth: 13,
    d: 'M16 15H28Q31 15 32.3 17.5L38 31V46H6V31L11.7 17.5Q13 15 16 15Z',
  },
  cloud: {
    crown: 15.5,
    eyeLine: 29,
    halfWidth: 13,
    d: 'M4.5 46V30A7.6 7.6 0 0 1 13 21.5A9.8 9.8 0 0 1 31 21.5A7.6 7.6 0 0 1 39.5 30V46Z',
  },
  drop: {
    crown: 9,
    eyeLine: 30,
    halfWidth: 15,
    d: 'M20.6 10.2Q22 8 23.4 10.2C27.5 17 38 21.5 38 34V46H6V34C6 21.5 16.5 17 20.6 10.2Z',
  },
  hill: {
    crown: 14,
    eyeLine: 26,
    halfWidth: 11,
    x: 18,
    d: 'M5 46C5 30 6 14 18 14C28.5 14 29 21 30 27C35 29.5 39 36 39 46Z',
  },
};

function Pair({ children }: { children: ReactNode }): ReactElement {
  return (
    <>
      {children}
      <g transform="scale(-1 1)">{children}</g>
    </>
  );
}

const TALL_EAR = (
  <g transform="rotate(-8 -5 3)">
    <ellipse cx="-5.5" cy="-3" rx="3.4" ry="8.5" />
    <ellipse cx="-5.5" cy="-2.5" rx="1.4" ry="5.3" className="avatar-detail" />
  </g>
);

const TOP: Record<AvatarTop, ReactElement | null> = {
  none: null,
  cat: (
    <Pair>
      <path d="M-12.5 10L-11.6-3.4Q-11.2-5.4-9.6-4.1L-1.5 2.5Z" />
      <path d="M-10.6 4.5L-10-1.4L-5.5 2Z" className="avatar-detail" />
    </Pair>
  ),
  fox: (
    <Pair>
      <path d="M-13.5 11L-14.5-5.5Q-14.2-7.8-12.3-6.5L-1.5 2.5Z" />
      <path d="M-13.3 0L-14.5-5.5Q-14.2-7.8-12.3-6.5L-7.7-2.7Z" className="avatar-detail" />
    </Pair>
  ),
  bear: (
    <Pair>
      <circle cx="-9.8" cy="1.8" r="4.8" />
      <circle cx="-9.8" cy="1.8" r="2.2" className="avatar-detail" />
    </Pair>
  ),
  bunny: <Pair>{TALL_EAR}</Pair>,
  bentEar: (
    <>
      {TALL_EAR}
      <path d="M2 3C1.5-7 6-10 9.5-6.5C12-4 14.5-3 14.5 1C14.5 4 10.8 4 10 1.5C9.3-.5 8 0 7.5 3Z" />
      <path
        d="M9.5-6.5C12-4 14.5-3 14.5 1C14.5 4 10.8 4 10 1.5C9.5-1 9-3 9.5-6.5Z"
        className="avatar-detail"
      />
    </>
  ),
  dog: (
    <Pair>
      <path d="M-9.5 3.5Q-16.5 3.5-16.5 11.5T-13 17.5Q-10.5 16-9.5 8Z" className="avatar-detail" />
    </Pair>
  ),
  antenna: (
    <>
      <path d="M0 3V-3.5" strokeWidth="2.2" className="avatar-detail-line" />
      <circle cy="-5.5" r="3" className="avatar-detail" />
    </>
  ),
  twoAntennae: (
    <Pair>
      <path d="M-4 3Q-4-3-7.5-4.5" strokeWidth="2" className="avatar-detail-line" />
      <circle cx="-8.2" cy="-5" r="2.5" className="avatar-detail" />
    </Pair>
  ),
  sprout: (
    <>
      <path d="M0 3V-1" strokeWidth="2" className="avatar-detail-line" />
      <path
        d="M0-.5C-6.5-.5-8.5-5-7.5-8C-2-8-.2-5 0-.5ZM0-.5C.2-4 3-7 7.5-6.5C7.5-2.5 5 0 0-.5Z"
        className="avatar-detail"
      />
    </>
  ),
  tuft: (
    <path
      d="M-3 3Q-3.5-2-6.5-4M0 3Q-.5-3.5 .5-6.5M3 3Q4-1.5 7.5-3"
      strokeWidth="2.5"
      className="avatar-body-line"
    />
  ),
  curl: (
    <path
      d="M0 3C-1-7 8.5-8 7.8-3C7.3 0 3.5-.8 4.7-3.3"
      strokeWidth="2.3"
      className="avatar-body-line"
    />
  ),
  mouse: (
    <Pair>
      <circle cx="-11.5" cy=".5" r="6.3" />
      <circle cx="-11.5" cy=".5" r="3.6" className="avatar-detail" />
    </Pair>
  ),
  crest: (
    <>
      <ellipse cy="-2" rx="2.3" ry="5" />
      <ellipse cy="-2" rx="2.2" ry="4.6" transform="rotate(-38 0 3)" />
      <ellipse cy="-2" rx="2.2" ry="4.6" transform="rotate(38 0 3)" />
    </>
  ),
  leaf: (
    <>
      <path d="M0 3Q0 0 1-2" strokeWidth="2" className="avatar-detail-line" />
      <path d="M.6-1C-1.5-6 3-10 9-9.5C9.5-4 5.5 0 .6-1Z" className="avatar-detail" />
    </>
  ),
};

interface EyesProps {
  /** Distance of each eye from the middle of the face. */
  gap: number;
  /** Shift of both eyes to the side they look at. Only open eyes can look. */
  look: number;
}

function Dot({ x }: { x: number }): ReactElement {
  return <circle cx={x} r="1.85" className="avatar-ink" />;
}

/** An eye closed upwards, as in a smile, or downwards, as in rest. */
function Lid({ x, up = false }: { x: number; up?: boolean }): ReactElement {
  const [end, bend] = up ? [0.7, -2.3] : [-0.5, 2.4];
  return (
    <path
      d={`M${x - 2.2} ${end}Q${x} ${bend} ${x + 2.2} ${end}`}
      strokeWidth="1.9"
      className="avatar-ink-line"
    />
  );
}

const EYES: Record<AvatarEyes, (props: EyesProps) => ReactElement> = {
  dots: ({ gap, look }) => (
    <>
      <Dot x={look - gap} />
      <Dot x={look + gap} />
    </>
  ),
  joy: ({ gap }) => (
    <>
      <Lid x={-gap} up />
      <Lid x={gap} up />
    </>
  ),
  calm: ({ gap }) => (
    <>
      <Lid x={-gap} />
      <Lid x={gap} />
    </>
  ),
  ovals: ({ gap, look }) => (
    <>
      <ellipse cx={look - gap} rx="1.5" ry="2.5" className="avatar-ink" />
      <ellipse cx={look + gap} rx="1.5" ry="2.5" className="avatar-ink" />
    </>
  ),
  wink: ({ gap }) => (
    <>
      <Dot x={-gap} />
      <Lid x={gap} up />
    </>
  ),
};

const MOUTH: Record<AvatarMouth, string | null> = {
  none: null,
  smile: 'M-1.9 0Q0 1.9 1.9 0',
  cat: 'M-2.6 0Q-1.3 1.7 0 .2Q1.3 1.7 2.6 0',
};

function Mark({ mark, body }: { mark: AvatarMark; body: BodyShape }): ReactElement | null {
  switch (mark) {
    case 'plain':
      return null;
    case 'belly':
      return <ellipse cx="22" cy="45.5" rx="8" ry="5.5" className="avatar-detail" />;
    case 'spots':
      return (
        <g className="avatar-detail">
          <circle cx="14.5" cy="39.5" r="2" />
          <circle cx="29.5" cy="38.5" r="2.4" />
        </g>
      );
    case 'cheeks': {
      const { x = 22, eyeLine, halfWidth } = body;
      const reach = halfWidth - 4;
      return (
        <g className="avatar-detail">
          <ellipse cx={x - reach} cy={eyeLine + 4.3} rx="2" ry="1.3" />
          <ellipse cx={x + reach} cy={eyeLine + 4.3} rx="2" ry="1.3" />
        </g>
      );
    }
  }
}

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
  const body = BODY[spec.body];
  const x = body.x ?? 22;
  const topScale = Math.min(1, body.halfWidth / 13.5).toFixed(2);
  const gap = Math.min(4.6 + spec.gap * 0.7, body.halfWidth - 5);
  const Eyes = EYES[spec.eyes];
  const mouth = MOUTH[spec.mouth];

  const shape = TOP[spec.top];
  const top = shape && (
    <g transform={`translate(${x} ${body.crown}) scale(${topScale})`}>{shape}</g>
  );
  // A dog's ears hang over the head; everything else grows from behind it.
  const topInFront = spec.top === 'dog';

  return (
    <span
      aria-hidden="true"
      data-slot="username-avatar"
      className={cn('username-avatar block overflow-hidden', className)}
      style={
        {
          '--avatar-hue': spec.hue.hue - 264,
          '--avatar-chroma': spec.hue.chroma,
          '--avatar-depth': spec.deep ? 0.035 : 0,
        } as CSSProperties
      }
    >
      <svg viewBox="0 0 44 44" className="block size-full">
        <g
          className="avatar-body"
          transform={`${spec.flip ? 'translate(44 0) scale(-1 1) ' : ''}rotate(${spec.tilt * 3} 22 44)`}
        >
          {!topInFront && top}
          <path d={body.d} />
          <Mark mark={spec.mark} body={body} />
          {topInFront && top}
          <g transform={`translate(${x} ${body.eyeLine})`}>
            <Eyes gap={gap} look={spec.look * 0.9} />
            {mouth && (
              <path
                d={mouth}
                transform="translate(0 4.8)"
                strokeWidth="1.6"
                className="avatar-ink-line"
              />
            )}
          </g>
        </g>
      </svg>
    </span>
  );
});
