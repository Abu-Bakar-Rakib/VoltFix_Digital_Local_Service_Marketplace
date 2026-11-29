import React from 'react';
import { useLanguage } from '../../contexts/LanguageContext';

export const AuthServiceMissionAnimation: React.FC = () => {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  return (
    <div className="w-full max-w-md select-none bg-transparent">
      <svg
        viewBox="0 0 420 290"
        className="w-full h-auto overflow-visible"
        fill="none"
        role="img"
        aria-label={isBn ? 'মানুষের সেবায় ভোল্টফিক্স' : 'VoltFix serving people'}
      >
        <defs>
          {/* Ambient radial glow behind the isometric home */}
          <radialGradient id="vf-iso-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.22" />
            <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
          </radialGradient>

          {/* Soft glow for the dispatch hub */}
          <radialGradient id="vf-hub-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>

          {/* Gradient for the isometric dispatch path */}
          <linearGradient id="vf-iso-route" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.95" />
            <stop offset="60%" stopColor="#FBBF24" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.35" />
          </linearGradient>

          {/* Warm window gradient */}
          <linearGradient id="vf-win-warm" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.18" />
          </linearGradient>
        </defs>

        {/* Ambient backdrop glow */}
        <ellipse cx="262" cy="148" rx="126" ry="92" fill="url(#vf-iso-glow)" />

        {/* Subtle Isometric Perspective Base Grid */}
        <g stroke="#FFFFFF" strokeOpacity="0.06" strokeWidth="1">
          <path d="M 120 198 L 260 128 L 392 194 L 252 264 Z" />
          <path d="M 155 215.5 L 295 145.5" />
          <path d="M 190 233 L 330 163" />
          <path d="M 225 250.5 L 365 180.5" />
          <path d="M 155 180.5 L 287 246.5" />
          <path d="M 190 163 L 322 229" />
          <path d="M 225 145.5 L 357 211.5" />
        </g>

        {/* Tilted Orbital Ring Around Home */}
        <ellipse
          cx="262"
          cy="142"
          rx="118"
          ry="44"
          transform="rotate(-14 262 142)"
          stroke="#FFFFFF"
          strokeOpacity="0.1"
          strokeWidth="1"
          strokeDasharray="4 8"
        />

        {/* Isometric Dispatch Path (from Hub to Doorstep) */}
        <path
          id="vf-iso-path"
          d="M 78 214 C 118 234, 152 228, 184 208 C 206 194, 218 188, 232 182"
          stroke="url(#vf-iso-route)"
          strokeWidth="2"
          strokeDasharray="5 6"
          strokeLinecap="round"
        >
          <animate
            attributeName="stroke-dashoffset"
            from="44"
            to="0"
            dur="2.2s"
            repeatCount="indefinite"
          />
        </path>

        {/* Travelling Service Beacon Along Isometric Route */}
        <g>
          <circle r="4.5" fill="#F59E0B">
            <animateMotion
              dur="4.5s"
              repeatCount="indefinite"
              keyPoints="0;1;1"
              keyTimes="0;0.72;1"
              calcMode="spline"
              keySplines="0.42 0 0.2 1; 0 0 1 1"
            >
              <mpath href="#vf-iso-path" />
            </animateMotion>
            <animate
              attributeName="opacity"
              values="0;1;1;0;0"
              keyTimes="0;0.1;0.7;0.82;1"
              dur="4.5s"
              repeatCount="indefinite"
            />
          </circle>
          <circle r="9" stroke="#F59E0B" strokeWidth="1.2" fill="none">
            <animateMotion
              dur="4.5s"
              repeatCount="indefinite"
              keyPoints="0;1;1"
              keyTimes="0;0.72;1"
              calcMode="spline"
              keySplines="0.42 0 0.2 1; 0 0 1 1"
            >
              <mpath href="#vf-iso-path" />
            </animateMotion>
            <animate
              attributeName="opacity"
              values="0;0.55;0.55;0;0"
              keyTimes="0;0.1;0.7;0.82;1"
              dur="4.5s"
              repeatCount="indefinite"
            />
          </circle>
        </g>

        {/* LEFT: VoltFix Dispatch Core */}
        <g>
          <circle cx="64" cy="206" r="34" fill="url(#vf-hub-glow)" />
          {/* Expanding pulse waves */}
          <circle cx="64" cy="206" r="18" stroke="#F59E0B" strokeWidth="1.2" strokeOpacity="0.5">
            <animate attributeName="r" values="18;40" dur="3.6s" repeatCount="indefinite" />
            <animate attributeName="stroke-opacity" values="0.5;0" dur="3.6s" repeatCount="indefinite" />
          </circle>
          {/* Rotating dashed halo */}
          <circle
            cx="64"
            cy="206"
            r="24"
            stroke="#FFFFFF"
            strokeOpacity="0.28"
            strokeWidth="1"
            strokeDasharray="8 6 2 6"
          >
            <animateTransform
              attributeName="transform"
              type="rotate"
              from="0 64 206"
              to="360 64 206"
              dur="20s"
              repeatCount="indefinite"
            />
          </circle>
          {/* Hub circle */}
          <circle
            cx="64"
            cy="206"
            r="17"
            fill="#0F172A"
            fillOpacity="0.6"
            stroke="#FFFFFF"
            strokeOpacity="0.88"
            strokeWidth="1.6"
          />
          {/* Lightning Bolt */}
          <path
            d="M 65.8 196.5 L 58.2 207 H 63.5 L 61.8 215.5 L 70.2 204.5 H 64.6 Z"
            fill="#F59E0B"
          />
        </g>

        {/* RIGHT: Isometric Architectural Home */}
        <g strokeLinecap="round" strokeLinejoin="round">
          {/* Ground platform */}
          <path
            d="M 192 180 L 266 143 L 340 180 L 266 217 Z"
            fill="#FFFFFF"
            fillOpacity="0.04"
            stroke="#FFFFFF"
            strokeOpacity="0.28"
            strokeWidth="1.2"
          />

          {/* Left Wall (Front-Left) */}
          <path
            d="M 210 174 V 118 L 266 146 V 202 Z"
            fill="#FFFFFF"
            fillOpacity="0.07"
            stroke="#FFFFFF"
            strokeWidth="1.6"
          />

          {/* Right Wall (Front-Right) */}
          <path
            d="M 266 202 V 146 L 322 118 V 174 Z"
            fill="#FFFFFF"
            fillOpacity="0.03"
            stroke="#FFFFFF"
            strokeWidth="1.6"
          />

          {/* Isometric Pitched Roof - Left Slope */}
          <path
            d="M 202 120 L 266 76 L 266 146 L 202 120 Z"
            fill="#FFFFFF"
            fillOpacity="0.11"
            stroke="#FFFFFF"
            strokeWidth="1.8"
          />

          {/* Isometric Pitched Roof - Right Slope */}
          <path
            d="M 266 76 L 330 120 L 266 146 Z"
            fill="#FFFFFF"
            fillOpacity="0.05"
            stroke="#FFFFFF"
            strokeWidth="1.8"
          />

          {/* Roof Ridge Accent */}
          <path
            d="M 202 120 L 266 76 L 330 120"
            stroke="#F59E0B"
            strokeOpacity="0.85"
            strokeWidth="2"
          />

          {/* Front Door (on Left Wall) */}
          <path
            d="M 228 183 V 154 L 244 162 V 191 Z"
            fill="#F59E0B"
            fillOpacity="0.16"
            stroke="#FFFFFF"
            strokeWidth="1.4"
          >
            <animate
              attributeName="fill-opacity"
              values="0.12;0.34;0.12"
              dur="4.5s"
              begin="2.8s"
              repeatCount="indefinite"
            />
          </path>
          {/* Doorstep arrival ripple */}
          <ellipse cx="222" cy="186" rx="10" ry="5" stroke="#F59E0B" strokeWidth="1.2" fill="none">
            <animate
              attributeName="rx"
              values="4;18"
              dur="4.5s"
              begin="3.1s"
              repeatCount="indefinite"
            />
            <animate
              attributeName="ry"
              values="2;9"
              dur="4.5s"
              begin="3.1s"
              repeatCount="indefinite"
            />
            <animate
              attributeName="opacity"
              values="0.8;0"
              dur="4.5s"
              begin="3.1s"
              repeatCount="indefinite"
            />
          </ellipse>

          {/* Glowing Warm Windows (Right Wall) */}
          <path
            d="M 278 152 L 294 144 V 162 L 278 170 Z"
            fill="url(#vf-win-warm)"
            stroke="#FFFFFF"
            strokeWidth="1.3"
          >
            <animate
              attributeName="opacity"
              values="0.55;1;0.55"
              dur="4.5s"
              begin="2.9s"
              repeatCount="indefinite"
            />
          </path>
          <path
            d="M 301 140.5 L 314 134 V 152 L 301 158.5 Z"
            fill="url(#vf-win-warm)"
            stroke="#FFFFFF"
            strokeWidth="1.3"
          >
            <animate
              attributeName="opacity"
              values="0.45;0.95;0.45"
              dur="4.5s"
              begin="3.1s"
              repeatCount="indefinite"
            />
          </path>

          {/* Solar / Care Sparkle on Rooftop */}
          <g>
            <animateTransform
              attributeName="transform"
              type="translate"
              values="0,0; 0,-4; 0,0"
              dur="4.5s"
              repeatCount="indefinite"
            />
            <circle cx="266" cy="50" r="14" fill="#F59E0B" fillOpacity="0.14" stroke="#F59E0B" strokeOpacity="0.7" strokeWidth="1.25" />
            {/* Heart inside rooftop badge */}
            <path
              d="M 266 54.8 C 266 54.8 260.4 50.8 260.4 47.1 C 260.4 45.1 262 43.6 263.8 43.6 C 264.9 43.6 265.6 44.1 266 44.9 C 266.4 44.1 267.1 43.6 268.2 43.6 C 270 43.6 271.6 45.1 271.6 47.1 C 271.6 50.8 266 54.8 266 54.8 Z"
              fill="#F59E0B"
            />
          </g>
        </g>

        {/* Floating Satellite Skill Nodes Around the Isometric Home */}
        {/* 1. Verified Shield (Top Left) */}
        <g>
          <animateTransform
            attributeName="transform"
            type="translate"
            values="0,0; 0,-5; 0,0"
            dur="5.2s"
            repeatCount="indefinite"
          />
          <circle cx="152" cy="96" r="17" fill="#0F172A" fillOpacity="0.55" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.25" />
          <path
            d="M 152 87.5 L 158.5 90.2 V 95.5 C 158.5 99.6 155.7 103 152 104.2 C 148.3 103 145.5 99.6 145.5 95.5 V 90.2 L 152 87.5 Z"
            stroke="#FFFFFF"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M 149.4 95.8 L 151.3 97.7 L 155 93.8"
            stroke="#F59E0B"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>

        {/* 2. Repair Wrench (Top Right) */}
        <g>
          <animateTransform
            attributeName="transform"
            type="translate"
            values="0,0; 0,-6; 0,0"
            dur="5.8s"
            begin="1.2s"
            repeatCount="indefinite"
          />
          <circle cx="364" cy="96" r="16" fill="#0F172A" fillOpacity="0.55" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.25" />
          <path
            d="M 368.5 91.5 A 4.4 4.4 0 0 0 362.8 97.2 L 359.2 100.8 A 1.3 1.3 0 0 0 361 102.6 L 364.6 99 A 4.4 4.4 0 0 0 370.3 93.3 L 368 95.6 L 366.2 93.8 L 368.5 91.5 Z"
            stroke="#FFFFFF"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>

        {/* 3. People / Community Node (Bottom Right) */}
        <g>
          <animateTransform
            attributeName="transform"
            type="translate"
            values="0,0; 0,-4; 0,0"
            dur="4.9s"
            begin="2.1s"
            repeatCount="indefinite"
          />
          <circle cx="358" cy="204" r="16" fill="#0F172A" fillOpacity="0.55" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.25" />
          <circle cx="358" cy="200.2" r="3.2" stroke="#FFFFFF" strokeWidth="1.4" />
          <path
            d="M 352.2 210.2 C 352.2 206.5 363.8 206.5 363.8 210.2"
            stroke="#F59E0B"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </div>
  );
};
