import { useEffect, useId, useState } from 'react';
import { resolveBeaconDesign } from './beaconAppearance';
import { BEACON_LABELS, CELEBRATION_DURATION } from './beaconState';
import './beacon.css';
import { useBeaconChallenge } from './ChallengeContext';

// Animation is local feedback. Scores, retries and completion still come from the learning APIs.
export default function AnimatedBeacon({ identity = {}, state = 'listen', celebrationKey = 'celebrate', restingState = 'listen', paused = false, className = '' }) {
  const { forfeits } = useBeaconChallenge();
  const id = useId();
  const [settledEvent, setSettledEvent] = useState(null);
  const requestedState = Object.hasOwn(BEACON_LABELS, state) ? state : 'idle';
  const activeState = requestedState === 'celebrate' && settledEvent === celebrationKey ? restingState : requestedState;
  useEffect(() => {
    if (requestedState !== 'celebrate' || settledEvent === celebrationKey) return;
    const timer = window.setTimeout(() => setSettledEvent(celebrationKey), CELEBRATION_DURATION);
    return () => window.clearTimeout(timer);
  }, [requestedState, celebrationKey, settledEvent]);

  const design = resolveBeaconDesign(identity.beaconDesign);
  const bulbFinish = design.bulb;
  const face = design.faceColor;
  const lightFace = [1, 3, 5].reduce((sum, index) => sum + parseInt(face.slice(index, index + 2), 16), 0) > 540;
  const coatId = `${id}-coat`;
  const shellId = `${id}-shell`;
  const faceId = `${id}-face`;
  const bulbGlowId = `${id}-bulb-glow`;
  const backlightId = `${id}-backlight`;
  const style = {
    '--beacon-coat': design.coat,
    '--beacon-face': face,
    '--beacon-feature': lightFace ? '#152631' : '#ffffff',
    '--beacon-pupil': lightFace ? '#ffffff' : '#0b1014',
    '--beacon-bulb': design.bulbColor,
    '--beacon-shoes': design.sneakers,
  };

  // The supplied Beacon Actions SVG, scoped for multiple companions on the same screen.
  return <span className={`animated-beacon ${className}`} style={style} role="img"
    aria-label={`Beacon · ${BEACON_LABELS[activeState]}${Object.keys(forfeits).length ? ` · Temporary challenge forfeits: ${Object.keys(forfeits).join(', ')}` : ''}`}
    data-beacon-state={activeState} data-motion-paused={paused} data-bulb-finish={bulbFinish}
    data-forfeit-shoes={Boolean(forfeits.shoes)} data-forfeit-shirt={Boolean(forfeits.shirt)} data-forfeit-antenna={Boolean(forfeits.antenna)}>
    <svg key={celebrationKey} viewBox="0 0 400 470" width="200" height="235" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={coatId} x2="1" y2="1"><stop className="beacon-coat-light" /><stop offset="1" className="beacon-coat-shade" /></linearGradient>
        <linearGradient id={shellId} x2="1" y2="1"><stop stopColor="#ffffff" /><stop offset="1" stopColor="#aebfc1" /></linearGradient>
        <linearGradient id={faceId} x2="1" y2="1"><stop className="beacon-face-light" /><stop offset="1" className="beacon-face-shade" /></linearGradient>
        <radialGradient id={bulbGlowId}><stop className="beacon-glow-color" stopOpacity=".65" /><stop offset="1" className="beacon-glow-color" stopOpacity="0" /></radialGradient>
        <radialGradient id={backlightId}>
          <stop className="beacon-backlight-color" stopOpacity=".32" />
          <stop offset=".6" className="beacon-backlight-color" stopOpacity=".22" />
          <stop offset="1" className="beacon-backlight-color" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse className="beacon-backlight" cx="200" cy="240" rx="196" ry="230" fill={`url(#${backlightId})`} />
      <g className="beacon-thought">
        <circle cx="280" cy="78" r="4" /><circle cx="291" cy="65" r="6" />
        <ellipse cx="320" cy="42" rx="25" ry="22" />
        <text x="320" y="51" textAnchor="middle" fontSize="28" fontWeight="700">?</text>
      </g>
      <g className="beacon-confetti">
        <path className="beacon-gold" d="M88 69l8 5-5 8-8-5z M118 116l7-5 6 8-7 5z M298 102l9-4 4 8-9 4z M323 75l7 5-5 8-7-5z M75 187l7-3 4 9-7 3z M320 181l8 3-3 9-8-3z" />
        <path className="beacon-primary" d="M105 55l6-7 8 6-6 7z M296 53l6 7-7 6-6-7z M75 132l7 5-5 8-7-5z M337 132l7-5 5 7-7 5z" />
        <path className="beacon-success" d="M72 96l7-5 5 8-7 5z M325 44l9 1-1 9-9-1z M109 169l8 3-3 8-8-3z M304 153l7-7 6 6-7 7z" />
      </g>
      <g className="beacon-character">
        <ellipse cx="200" cy="444" rx="115" ry="12" className="beacon-ground" />
        <g fill="#101921" stroke="#05090c" strokeWidth="4">
          <path d="M150 338 L132 407 Q130 427 152 429 L179 427 L194 361 L208 361 L224 427 L250 429 Q271 426 268 408 L250 338Z" />
        </g>
        <g className="beacon-sneakers" fill="#101921" stroke="#05090c" strokeWidth="4">
          <path d="M126 399 Q105 402 101 426 Q101 441 126 441 L174 441 Q184 439 182 426 Q181 404 161 400Z" />
          <path d="M239 400 Q218 404 218 426 Q216 439 226 441 L276 441 Q300 441 299 426 Q296 403 275 399Z" />
        <path d="M105 430 H180 M220 430 H296" stroke="#e4e8e5" strokeWidth="10" strokeLinecap="round" />
        <path d="M114 410 Q133 396 154 407 M247 407 Q267 396 287 410" className="beacon-shoes" strokeWidth="8" fill="none" />
        </g>
        <g className="beacon-bare-feet" fill="#99aeb8" stroke="#263b48" strokeWidth="3">
          <path d="M137 414H172L168 440H119Q117 424 137 414Z M228 414H263Q283 424 281 440H232Z" />
          <path d="M127 432H167 M233 432H273" stroke="#dce7eb" strokeWidth="4" />
        </g>
        <g className="beacon-arm-left">
          <path d="M143 236 Q103 238 92 270 Q89 288 119 312" fill="none" stroke={`url(#${coatId})`} strokeWidth="32" strokeLinecap="round" />
          <circle cx="119" cy="313" r="18" fill="#161d23" />
        </g>
        <g className="beacon-arm-right">
          <path d="M258 243 Q300 259 321 225" fill="none" stroke={`url(#${coatId})`} strokeWidth="31" strokeLinecap="round" />
          <circle cx="324" cy="216" r="20" fill="#172027" />
          <path d="M315 208 l-2 -19 M323 206 l5 -22 M330 209 l12 -18 M335 214 l16 -12" stroke="#172027" strokeWidth="10" strokeLinecap="round" />
        </g>
        <path d="M145 229 Q200 210 255 229 L271 331 Q268 349 248 350 H152 Q132 348 129 331Z" fill={`url(#${coatId})`} stroke="#b8c3c2" strokeWidth="3" />
        <g className="beacon-shirt-details">
        <path d="M148 230 Q200 263 252 230" stroke="#141a20" strokeWidth="15" fill="none" strokeLinecap="round" />
        <path d="M200 258 V345" stroke="#20282b" strokeWidth="6" />
        <g transform="translate(200 304)" strokeWidth="8" strokeLinecap="round">
          <path d="M0 -32 V-22 M24 -23 L17 -16 M34 0 H24" className="beacon-logo-primary" />
          <path d="M24 23 L17 16 M-24 23 L-17 16" className="beacon-logo-gold" />
          <path d="M-34 0 H-24 M-24 -23 L-17 -16" className="beacon-logo-success" />
          <circle r="12" fill="#141b20" />
        </g>
        </g>
        <g className="beacon-robot-core" fill="none" stroke="#405866" strokeWidth="3">
          <path d="M162 260H238 M162 323H238" />
          <circle cx="200" cy="291" r="19" fill="#263b48" />
          <circle cx="200" cy="291" r="8" className="beacon-primary" stroke="none" />
          <circle cx="151" cy="255" r="3" /><circle cx="249" cy="255" r="3" />
          <circle cx="150" cy="332" r="3" /><circle cx="250" cy="332" r="3" />
        </g>
        <g className="beacon-celebrate-arms">
          <path d="M145 243 Q112 228 107 182 M255 243 Q288 228 293 182" fill="none" stroke={`url(#${coatId})`} strokeWidth="30" strokeLinecap="round" />
          <circle cx="107" cy="174" r="17" fill="#172027" /><circle cx="293" cy="174" r="17" fill="#172027" />
          <path d="M97 165 L94 149 M104 160 L104 143 M111 160 L114 144 M117 164 L123 151 M283 164 L277 151 M289 160 L286 144 M296 160 L296 143 M303 165 L306 149" fill="none" stroke="#172027" strokeWidth="7" strokeLinecap="round" />
        </g>
        <g className="beacon-banner">
          <path d="M145 243 Q116 248 105 293 M255 243 Q284 248 295 293" fill="none" stroke={`url(#${coatId})`} strokeWidth="24" strokeLinecap="round" />
          <path d="M103 276 Q200 261 297 276 L297 310 Q200 295 103 310 Z" className="beacon-banner-paper" strokeWidth="3" />
          <text x="200" y="294" textAnchor="middle" fontSize="17" fontWeight="800">You can do it!</text>
          <circle cx="105" cy="293" r="11" fill="#172027" /><circle cx="295" cy="293" r="11" fill="#172027" />
        </g>
        <g className="beacon-head">
          <path d="M200 78 V57" stroke="#111820" strokeWidth="9" />
          {bulbFinish !== 'Original' && <circle className="beacon-bulb-glow" cx="200" cy="49" r={bulbFinish === 'Bright glow' ? 38 : 26} fill={`url(#${bulbGlowId})`} />}
          <circle className="beacon-antenna" cx="200" cy="49" r="12" />
          <circle cx="111" cy="145" r="20" fill="#141b20" /><circle cx="289" cy="145" r="20" fill="#141b20" />
          <path d="M109 125 Q98 145 109 164 M291 125 Q301 145 291 164" fill="none" className="beacon-logo-primary" strokeWidth="5" />
          <ellipse cx="200" cy="145" rx="90" ry="79" fill={`url(#${shellId})`} stroke="#c3cecb" strokeWidth="3" />
          <ellipse cx="200" cy="145" rx="75" ry="64" fill={`url(#${faceId})`} stroke="#080d10" strokeWidth="4" />
          <g className="beacon-features">
            <path className="beacon-brows" d="M161 120 Q170 111 180 118 M220 118 Q230 111 239 120" strokeWidth="5" strokeLinecap="round" fill="none" />
            <g className="beacon-eyes"><g className="beacon-blink">
              <ellipse cx="172" cy="144" rx="12" ry="17" /><ellipse cx="228" cy="144" rx="12" ry="17" />
              <g className="beacon-pupils"><ellipse cx="174" cy="146" rx="7" ry="11" /><ellipse cx="230" cy="146" rx="7" ry="11" />
                <circle className="beacon-eye-shine" cx="176" cy="141" r="2.5" /><circle className="beacon-eye-shine" cx="232" cy="141" r="2.5" />
              </g>
            </g></g>
            <path className="beacon-mouth-neutral" d="M188 182 Q200 185 212 182" fill="none" strokeWidth="3.5" strokeLinecap="round" />
            <path className="beacon-mouth-encourage" d="M184 177 Q200 190 216 177" fill="none" strokeWidth="4" strokeLinecap="round" />
            <ellipse className="beacon-mouth-think" cx="200" cy="180" rx="5" ry="3" />
            <path className="beacon-mouth-smile" d="M182 174 Q200 187 218 174 Q215 192 200 192 Q185 192 182 174" />
            <ellipse className="beacon-mouth-talk" cx="200" cy="181" rx="13" ry="9" />
          </g>
        </g>
      </g>
    </svg>
  </span>;
}
