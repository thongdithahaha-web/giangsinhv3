import type { RefObject } from 'react';

/**
 * Precision Storybook SVG Artwork for the Fairy-Tale Christmas Portal Intro:
 * - Ornate arched double fairy-tale doors with antique gold filigree & split central keyhole
 * - Carved storybook archway draped with snow-dusted pine garland & glowing lanterns
 * - Illuminated Christmas Fairy (Cô Tiên Nữ) with fluttering translucent wings & Star Magic Wand
 * - Conjured Ornate Golden Skeleton Key (Chìa Khóa Vàng Cổ Tích)
 */

interface StorybookDoorLeafProps {
  side: 'left' | 'right';
}

export function StorybookDoorLeaf({ side }: StorybookDoorLeafProps) {
  const isLeft = side === 'left';
  return (
    <svg
      viewBox="0 0 150 420"
      className="h-full w-full overflow-visible select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`doorWood-${side}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3c2234" />
          <stop offset="45%" stopColor="#271525" />
          <stop offset="100%" stopColor="#160c1a" />
        </linearGradient>
        <linearGradient id={`goldTrim-${side}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fff4be" />
          <stop offset="38%" stopColor="#f3c548" />
          <stop offset="76%" stopColor="#c58922" />
          <stop offset="100%" stopColor="#8a5710" />
        </linearGradient>
        <linearGradient id={`innerPanel-${side}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#201122" />
          <stop offset="100%" stopColor="#351d30" />
        </linearGradient>
      </defs>

      {/* Main arched door panel shape */}
      <path
        d={
          isLeft
            ? 'M 2 418 L 2 146 Q 2 16 149 4 L 149 418 Z'
            : 'M 1 418 L 1 4 Q 148 16 148 146 L 148 418 Z'
        }
        fill={`url(#doorWood-${side})`}
        stroke={`url(#goldTrim-${side})`}
        strokeWidth="3.5"
      />

      {/* Subtle vertical wood plank grooves */}
      <g stroke="rgba(10,4,16,0.48)" strokeWidth="1.5">
        <line x1={isLeft ? 48 : 50} y1="42" x2={isLeft ? 48 : 50} y2="414" />
        <line x1={isLeft ? 98 : 100} y1="18" x2={isLeft ? 98 : 100} y2="414" />
      </g>

      {/* Upper recessed arched fairy-tale relief panel */}
      <path
        d={
          isLeft
            ? 'M 20 205 L 20 140 Q 20 44 134 28 L 134 205 Z'
            : 'M 16 205 L 16 28 Q 130 44 130 140 L 130 205 Z'
        }
        fill={`url(#innerPanel-${side})`}
        stroke={`url(#goldTrim-${side})`}
        strokeWidth="2"
      />

      {/* Delicate golden Gothic trefoil & star filigree inside upper panel */}
      <path
        d={
          isLeft
            ? 'M 32 192 L 32 140 Q 32 62 122 44 L 122 192 Z'
            : 'M 28 192 L 28 44 Q 118 62 118 140 L 118 192 Z'
        }
        fill="none"
        stroke="rgba(247, 206, 94, 0.42)"
        strokeWidth="1.2"
      />
      {/* Carved golden snowflake rosette in upper arch */}
      <g
        transform={`translate(${isLeft ? 82 : 68}, 122)`}
        stroke={`url(#goldTrim-${side})`}
        strokeWidth="1.4"
        opacity="0.82"
      >
        <circle r="18" fill="none" opacity="0.55" />
        <line x1="0" y1="-22" x2="0" y2="22" />
        <line x1="-22" y1="0" x2="22" y2="0" />
        <line x1="-15" y1="-15" x2="15" y2="15" />
        <line x1="15" y1="-15" x2="-15" y2="15" />
        <circle r="4.2" fill="#ffe694" />
      </g>

      {/* Lower recessed rectangular storybook panel */}
      <rect
        x={isLeft ? 20 : 16}
        y="258"
        width="114"
        height="136"
        rx="6"
        fill={`url(#innerPanel-${side})`}
        stroke={`url(#goldTrim-${side})`}
        strokeWidth="2"
      />
      <rect
        x={isLeft ? 30 : 26}
        y="268"
        width="94"
        height="116"
        rx="4"
        fill="none"
        stroke="rgba(247, 206, 94, 0.4)"
        strokeWidth="1.1"
      />
      {/* Corner golden flourishes on lower panel */}
      <path
        d={
          isLeft
            ? 'M 42 326 Q 77 292 112 326 Q 77 360 42 326 Z'
            : 'M 38 326 Q 73 292 108 326 Q 73 360 38 326 Z'
        }
        fill="none"
        stroke={`url(#goldTrim-${side})`}
        strokeWidth="1.4"
        opacity="0.72"
      />

      {/* Outer wrought-gold decorative hinges */}
      <g fill={`url(#goldTrim-${side})`}>
        <rect x={isLeft ? 2 : 126} y="138" width="22" height="10" rx="3" />
        <rect x={isLeft ? 2 : 126} y="346" width="22" height="10" rx="3" />
      </g>

      {/* Ornate door pull ring */}
      <g transform={`translate(${isLeft ? 114 : 36}, 235)`}>
        <circle r="9" fill={`url(#goldTrim-${side})`} />
        <circle cy="8" r="10" fill="none" stroke={`url(#goldTrim-${side})`} strokeWidth="2.8" />
      </g>

      {/* Half of the central Enchanted Golden Keyhole Escutcheon Plate (meets at seam!) */}
      <g transform={`translate(${isLeft ? 149 : 1}, 235)`}>
        <path
          d={
            isLeft
              ? 'M 0 -26 C -16 -26 -24 -12 -24 0 C -24 14 -15 26 0 26 Z'
              : 'M 0 -26 C 16 -26 24 -12 24 0 C 24 14 15 26 0 26 Z'
          }
          fill={`url(#goldTrim-${side})`}
          stroke="#6b3f07"
          strokeWidth="1.2"
        />
        {/* Half keyhole slot */}
        <path
          d={
            isLeft
              ? 'M 0 -10 A 6 6 0 0 0 -5 -4 C -5 -1 -3 1 -2 3 L -4 14 L 0 14 Z'
              : 'M 0 -10 A 6 6 0 0 1 5 -4 C 5 -1 3 1 2 3 L 4 14 L 0 14 Z'
          }
          fill="#0a0612"
        />
      </g>
    </svg>
  );
}

export function EnchantedArchCrownSvg() {
  return (
    <svg
      viewBox="0 0 380 490"
      className="pointer-events-none absolute -inset-x-[15%] -top-[10%] -bottom-[4%] h-[114%] w-[130%] overflow-visible select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="stoneArch" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2c4476" />
          <stop offset="50%" stopColor="#1b2d56" />
          <stop offset="100%" stopColor="#0f1b38" />
        </linearGradient>
        <linearGradient id="archGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fff6c7" />
          <stop offset="48%" stopColor="#f5c644" />
          <stop offset="100%" stopColor="#a76c14" />
        </linearGradient>
        <radialGradient id="lanternWarm" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(255,244,190,0.95)" />
          <stop offset="45%" stopColor="rgba(255,190,72,0.52)" />
          <stop offset="100%" stopColor="rgba(255,165,40,0)" />
        </radialGradient>
      </defs>

      {/* Outer carved storybook archway frame */}
      <path
        d="M 18 470 L 18 194 C 18 76 92 22 190 22 C 288 22 362 76 362 194 L 362 470 L 332 470 L 332 194 C 332 98 272 52 190 52 C 108 52 48 98 48 194 L 48 470 Z"
        fill="url(#stoneArch)"
        stroke="url(#archGold)"
        strokeWidth="3"
      />

      {/* Inner golden arch molding line */}
      <path
        d="M 40 468 L 40 194 C 40 90 104 42 190 42 C 276 42 340 90 340 194 L 340 468"
        fill="none"
        stroke="rgba(255, 224, 130, 0.55)"
        strokeWidth="1.8"
      />

      {/* Snow-dusted evergreen garland draped along the arch crown */}
      <g>
        <path
          d="M 52 162 C 74 88 126 42 190 40 C 254 42 306 88 328 162"
          fill="none"
          stroke="#194d38"
          strokeWidth="18"
          strokeLinecap="round"
        />
        <path
          d="M 56 156 C 78 86 128 45 190 43 C 252 45 302 86 324 156"
          fill="none"
          stroke="#276e4f"
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray="10 7"
        />
        {/* Soft snow frosting on upper garland */}
        <path
          d="M 78 112 C 104 68 144 43 190 41 C 236 43 276 68 302 112"
          fill="none"
          stroke="rgba(235, 246, 255, 0.72)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray="16 14"
        />
        {/* Golden ornaments & holly berries along the arch garland */}
        <circle cx="90" cy="108" r="5" fill="#f7cb4f" />
        <circle cx="132" cy="64" r="4.5" fill="#d93848" />
        <circle cx="158" cy="50" r="4.5" fill="#f7cb4f" />
        <circle cx="222" cy="50" r="4.5" fill="#f7cb4f" />
        <circle cx="248" cy="64" r="4.5" fill="#d93848" />
        <circle cx="290" cy="108" r="5" fill="#f7cb4f" />
      </g>

      {/* Keystone golden crest at top center of arch */}
      <g transform="translate(190, 38)">
        <polygon
          points="0,-16 12,-4 8,14 -8,14 -12,-4"
          fill="url(#archGold)"
          stroke="#75470a"
          strokeWidth="1.4"
        />
        <circle r="4.5" fill="#fff9d9" />
      </g>

      {/* Left & Right glowing winter fairy-tale lanterns on the arch pillars */}
      {[33, 347].map((lx) => (
        <g key={lx} transform={`translate(${lx}, 244)`}>
          <circle r="34" fill="url(#lanternWarm)" />
          <rect
            x="-7"
            y="-12"
            width="14"
            height="22"
            rx="4"
            fill="#ffe599"
            stroke="url(#archGold)"
            strokeWidth="2"
          />
          <path d="M -9 -12 L 0 -20 L 9 -12 Z" fill="url(#archGold)" />
          <line x1="-8" y1="10" x2="8" y2="10" stroke="url(#archGold)" strokeWidth="2.5" />
        </g>
      ))}

      {/* Snowy threshold step at portal base */}
      <path
        d="M 6 472 Q 190 458 374 472 L 380 486 L 0 486 Z"
        fill="#d7e8fb"
        opacity="0.88"
      />
    </svg>
  );
}

interface ChristmasFairySvgProps {
  wingFlap?: number;
  wandSweepRad?: number;
  wingGroupRef?: RefObject<SVGGElement | null>;
  wandGroupRef?: RefObject<SVGGElement | null>;
}

export function ChristmasFairySvg({
  wingFlap = 0.5,
  wandSweepRad = -0.3,
  wingGroupRef,
  wandGroupRef,
}: ChristmasFairySvgProps) {
  const wingScaleX = 0.62 + wingFlap * 0.42;
  const wandDeg = (wandSweepRad * 180) / Math.PI;

  return (
    <svg
      viewBox="-75 -72 175 152"
      className="h-[146px] w-[168px] overflow-visible select-none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="fairyAura" cx="50%" cy="48%" r="50%">
          <stop offset="0%" stopColor="rgba(255, 248, 205, 0.85)" />
          <stop offset="45%" stopColor="rgba(255, 214, 102, 0.32)" />
          <stop offset="100%" stopColor="rgba(255, 195, 70, 0)" />
        </radialGradient>
        <linearGradient id="fairyWingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgba(255, 252, 230, 0.92)" />
          <stop offset="55%" stopColor="rgba(182, 232, 255, 0.66)" />
          <stop offset="100%" stopColor="rgba(255, 214, 128, 0.55)" />
        </linearGradient>
        <linearGradient id="fairyDressGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fff9e2" />
          <stop offset="52%" stopColor="#fde08a" />
          <stop offset="100%" stopColor="#e5a934" />
        </linearGradient>
      </defs>

      {/* Soft ethereal golden halo behind the fairy */}
      <circle cx="2" cy="0" r="56" fill="url(#fairyAura)" />

      {/* Fluttering translucent fairy wings (upper & lower pair) */}
      <g ref={wingGroupRef} transform={`translate(-6, -12) scale(${wingScaleX}, 1)`}>
        {/* Upper sweeping wing */}
        <path
          d="M 0 0 C -18 -46 -56 -48 -58 -16 C -59 4 -30 14 -2 6 Z"
          fill="url(#fairyWingGrad)"
          stroke="rgba(255, 250, 224, 0.9)"
          strokeWidth="1.2"
        />
        {/* Secondary upper wing offset */}
        <path
          d="M 4 -2 C -8 -40 -42 -42 -44 -14 C -44 2 -22 10 2 4 Z"
          fill="rgba(255, 245, 200, 0.34)"
          stroke="rgba(255, 255, 240, 0.65)"
          strokeWidth="0.8"
        />
        {/* Lower delicate wing */}
        <path
          d="M -2 6 C -22 10 -46 30 -34 42 C -22 52 -4 34 0 12 Z"
          fill="url(#fairyWingGrad)"
          stroke="rgba(255, 250, 224, 0.8)"
          strokeWidth="1"
        />
        {/* Delicate iridescent wing veins */}
        <path
          d="M -4 -2 C -22 -24 -42 -26 -50 -14 M -4 2 C -20 -4 -36 0 -46 4"
          fill="none"
          stroke="rgba(255, 255, 255, 0.65)"
          strokeWidth="0.9"
        />
      </g>

      {/* Graceful Fairy Silhouette & Flowing Starlight Dress */}
      <g>
        {/* Flowing ribbon tail behind dress */}
        <path
          d="M -8 24 C -24 38 -36 46 -46 58 C -28 54 -14 44 -4 34 Z"
          fill="rgba(255, 232, 152, 0.55)"
        />
        {/* Layered fairy gown skirt */}
        <path
          d="M -2 -4 C 6 -2 12 8 18 30 C 10 26 5 34 -4 38 C -10 31 -18 34 -24 28 C -16 14 -10 2 -2 -4 Z"
          fill="url(#fairyDressGrad)"
          stroke="#fff6d1"
          strokeWidth="1.1"
        />
        {/* Bodice & delicate waist */}
        <path
          d="M -6 -20 C -1 -22 6 -20 8 -14 L 4 -2 L -5 -3 Z"
          fill="#fff5cf"
        />
        {/* Slender dangling legs in flight */}
        <path
          d="M -6 34 C -10 46 -16 54 -22 60 M 3 32 C 2 44 -2 53 -6 61"
          fill="none"
          stroke="#ffe9b3"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Head & graceful updo bun with tiny golden star hairpin */}
        <circle cx="3" cy="-31" r="8.2" fill="#fff3d6" />
        <circle cx="-4" cy="-37" r="4.5" fill="#f7c85c" />
        <path
          d="M -2 -38 C 4 -42 11 -37 10 -30 C 7 -34 2 -35 -2 -35 Z"
          fill="#f4be48"
        />
        {/* Tiny star tiara glow */}
        <circle cx="8" cy="-38" r="2.2" fill="#fffdf0" />

        {/* Back balance arm */}
        <path
          d="M -5 -16 C -14 -12 -20 -6 -24 -2"
          fill="none"
          stroke="#ffe9b3"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Outstretched wand arm */}
        <path
          d="M 6 -16 C 14 -15 20 -11 24 -7"
          fill="none"
          stroke="#ffe9b3"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>

      {/* Luminous Star-Tipped Magic Wand (rotates smoothly with wandSweepRad!) */}
      <g ref={wandGroupRef} transform={`translate(22, -6) rotate(${wandDeg})`}>
        <line
          x1="0"
          y1="0"
          x2="46"
          y2="0"
          stroke="#ffe58f"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <line
          x1="4"
          y1="0"
          x2="44"
          y2="0"
          stroke="#ffffff"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.85"
        />
        {/* Radiant star crystal at wand tip */}
        <g transform="translate(48, 0)">
          <circle r="13" fill="url(#fairyAura)" />
          <polygon
            points="0,-9 2.4,-2.6 9,0 2.4,2.6 0,9 -2.4,2.6 -9,0 -2.4,-2.6"
            fill="#fffbe3"
            stroke="#f7c948"
            strokeWidth="0.9"
          />
        </g>
      </g>
    </svg>
  );
}

export function EnchantedGoldenKeySvg() {
  return (
    <svg
      viewBox="-56 -30 112 60"
      className="h-[58px] w-[108px] overflow-visible select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="magicKeyGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fffbe0" />
          <stop offset="35%" stopColor="#ffd452" />
          <stop offset="72%" stopColor="#d9941a" />
          <stop offset="100%" stopColor="#fff2b0" />
        </linearGradient>
        <radialGradient id="keyGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(255, 245, 190, 0.85)" />
          <stop offset="55%" stopColor="rgba(255, 204, 72, 0.35)" />
          <stop offset="100%" stopColor="rgba(255, 190, 50, 0)" />
        </radialGradient>
      </defs>

      {/* Warm golden aura around the conjured key */}
      <ellipse cx="0" cy="0" rx="52" ry="26" fill="url(#keyGlow)" />

      {/* Ornate fairy-tale star bow (handle) on the left */}
      <g transform="translate(-26, 0)">
        <circle
          r="15"
          fill="none"
          stroke="url(#magicKeyGold)"
          strokeWidth="3.8"
        />
        <circle
          r="9"
          fill="none"
          stroke="#fff7cc"
          strokeWidth="1.2"
          opacity="0.8"
        />
        {/* Star jewel centered inside bow */}
        <polygon
          points="0,-8 2.2,-2.2 8,0 2.2,2.2 0,8 -2.2,2.2 -8,0 -2.2,-2.2"
          fill="#fffce8"
          stroke="#e5a01e"
          strokeWidth="0.8"
        />
        {/* Decorative crown loops around bow */}
        <circle cx="-17" cy="0" r="3" fill="url(#magicKeyGold)" />
        <circle cx="0" cy="-17" r="2.6" fill="url(#magicKeyGold)" />
        <circle cx="0" cy="17" r="2.6" fill="url(#magicKeyGold)" />
      </g>

      {/* Collar rings + slender gleaming shaft */}
      <rect x="-11" y="-5" width="5" height="10" rx="2" fill="url(#magicKeyGold)" />
      <rect x="-6" y="-2.8" width="52" height="5.6" rx="2.8" fill="url(#magicKeyGold)" />
      <line x1="-4" y1="-1" x2="43" y2="-1" stroke="#fffef2" strokeWidth="1.1" opacity="0.85" />

      {/* Intricate twin-bit fairy-tale key teeth */}
      <path
        d="M 28 2.5 L 28 14 L 33 14 L 33 9 L 37 9 L 37 15 L 43 15 L 43 2.5 Z"
        fill="url(#magicKeyGold)"
        stroke="#8f580b"
        strokeWidth="0.8"
      />
    </svg>
  );
}
