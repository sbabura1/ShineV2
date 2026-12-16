import React, { useEffect, useId, useState } from 'react';
import masculineAtlas from '../assets/characters/avatar-complete-masculine-v5.png';
import feminineAtlas from '../assets/characters/avatar-complete-feminine-v5.png';
import masculineShortAtlas from '../assets/characters/avatar-complete-masculine-short-v6.png';
import masculineTiedAtlas from '../assets/characters/avatar-complete-masculine-tied-v6.png';
import feminineShortAtlas from '../assets/characters/avatar-complete-feminine-short-v6.png';
import feminineTiedAtlas from '../assets/characters/avatar-complete-feminine-tied-v6.png';
import avatarInitial from '../assets/characters/avatar-initial-v2.png';
import { AVATAR_DEFAULT, AVATAR_FIELDS, BEACON_FIELDS } from '../characterOptions';
import AnimatedBeacon from '../../components/beacon/AnimatedBeacon';
import { resolveBeaconDesign } from '../../components/beacon/beaconAppearance';
import { BeaconForfeitStatus } from '../../components/beacon/ChallengeContext';

export { AVATAR_DEFAULT, BEACON_DEFAULT } from '../characterOptions';

export const AVATAR_RENDER_VERSION = 'generated-complete-v7';

const avatarCache = new Map();
const avatarAtlases = {
  Masculine: { Short: masculineShortAtlas, Wavy: masculineAtlas, 'Long (tied)': masculineTiedAtlas },
  Feminine: { Short: feminineShortAtlas, Wavy: feminineAtlas, 'Long (tied)': feminineTiedAtlas },
};
const loadImage = (source) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = reject;
  image.src = source;
});

async function renderCompleteAvatar(values) {
  const design = { ...AVATAR_DEFAULT, ...values };
  if (design.gender === 'Neutral') design.gender = 'Masculine';
  const key = `${design.gender}:${design.body}:${design.occupation}:${design.hair}:${design.skin}:${design.hairColor}`;
  if (avatarCache.has(key)) return avatarCache.get(key);

  const atlasSource = avatarAtlases[design.gender]?.[design.hair] || avatarAtlases.Masculine.Wavy;
  const atlas = await loadImage(atlasSource);
  const column = { Slim: 0, Medium: 1, Bulky: 2 }[design.body] ?? 1;
  const row = { Healthcare: 0, Technology: 1, Engineer: 2, Business: 3, Educator: 4, Astronaut: 5 }[design.occupation] ?? 0;
  const cellHeight = atlas.height / 6;
  // The generated atlas deliberately has wide outside breathing room, so its
  // character centers are not the mathematical centers of three equal columns.
  // Anchor each crop to the rendered figure instead of slicing the full sheet.
  const characterCenters = [.3, .5, .695];
  const cropWidth = atlas.width * .2;
  const sourceX = atlas.width * characterCenters[column] - cropWidth / 2;
  const verticalInset = cellHeight * .04;
  const sourceY = row * cellHeight + verticalInset;
  const sourceHeight = cellHeight - verticalInset * 2;
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = 560;
  const context = canvas.getContext('2d');
  context.drawImage(atlas, sourceX, sourceY, cropWidth, sourceHeight, 0, 0, canvas.width, canvas.height);

  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const data = pixels.data;
  const hex = (value) => value.replace('#', '').match(/../g).map((part) => parseInt(part, 16));
  const skinTarget = hex(design.skin);
  const hairTarget = hex(design.hairColor);
  const recolor = (index, target, minimum = .35) => {
    const lightness = (.2126 * data[index] + .7152 * data[index + 1] + .0722 * data[index + 2]) / 255;
    const shade = minimum + lightness * (1.12 - minimum);
    for (let channel = 0; channel < 3; channel += 1) data[index + channel] = Math.min(255, target[channel] * shade);
  };
  for (let y = 0; y < canvas.height; y += 1) for (let x = 0; x < canvas.width; x += 1) {
    const index = (y * canvas.width + x) * 4;
    if (data[index + 3] < 20) continue;
    const red = data[index]; const green = data[index + 1]; const blue = data[index + 2];
    const sourceHairPigment = red > 38 && red < 145 && green > 22 && green < 105 && blue < 88
      && red - green > 13 && green - blue > 3;
    const warmSkin = !sourceHairPigment && red > 72 && red - green > 8 && green - blue > 5;
    const faceZone = y < 170 && x > 125 && x < 295;
    const handZone = y > 135 && y < 365 && ((x > 70 && x < 175) || (x > 245 && x < 350));
    const upperHair = y < 86 && x > 126 && x < 294;
    const sideHair = design.hair !== 'Short' && y >= 62 && y < 146
      && ((x > 120 && x < 168) || (x > 252 && x < 300));
    const tiedHair = design.hair === 'Long (tied)' && y >= 112 && y < 196
      && ((x > 112 && x < 154) || (x > 266 && x < 308));
    const protectedFace = y >= 86 && y < 170 && x >= 164 && x <= 256;
    const darkHair = !protectedFace && (upperHair || sideHair || tiedHair) && sourceHairPigment;
    if (darkHair) recolor(index, hairTarget, .2);
    else if (warmSkin && (faceZone || handZone)) recolor(index, skinTarget, .48);
  }
  context.putImageData(pixels, 0, 0);
  const source = canvas.toDataURL('image/png');
  avatarCache.set(key, source);
  return source;
}

export function IdentityAvatar({ identity, className = '' }) {
  const [rendered, setRendered] = useState(null);
  const designKey = JSON.stringify(identity.avatarDesign || null);
  useEffect(() => {
    let active = true;
    if (identity.avatarDesign) renderCompleteAvatar(identity.avatarDesign).then(source => { if (active) setRendered(source); }).catch(() => {});
    return () => { active = false; };
  }, [designKey]);
  const current = rendered || (identity.avatarRenderVersion === AVATAR_RENDER_VERSION ? identity.avatarImage : null);
  return <img className={className} src={current || avatarInitial} alt="Your customized avatar" width="34" height="34" />;
}

export function IdentityBeacon(props) {
  return <AnimatedBeacon {...props} />;
}

export default function CharacterBuilderGenerated({ kind, identity, setIdentity, disabled = false, onBeaconChange, onBeaconDone, beaconSave }) {
  const avatar = kind === 'avatar';
  const [open, setOpen] = useState(avatar);
  const [preview, setPreview] = useState(() => avatar && identity.avatarRenderVersion === AVATAR_RENDER_VERSION ? identity.avatarImage : null);
  const [beaconAction, setBeaconAction] = useState('idle');
  const [previewEvent, setPreviewEvent] = useState(0);
  const actionId = useId();
  const design = { ...AVATAR_DEFAULT, ...identity.avatarDesign };
  const beaconDesign = resolveBeaconDesign(identity.beaconDesign);

  useEffect(() => {
    if (!avatar) return;
    let active = true;
    renderCompleteAvatar(design).then((source) => {
      if (!active) return;
      setPreview(source);
      setIdentity((current) => {
        return current.avatarImage === source && current.avatarRenderVersion === AVATAR_RENDER_VERSION
          ? current
          : { ...current, avatarImage: source, avatarRenderVersion: AVATAR_RENDER_VERSION };
      });
    }).catch(() => {});
    return () => { active = false; };
  }, [avatar, design.gender, design.body, design.occupation, design.hair, design.skin, design.hairColor, setIdentity]);

  const updateAvatar = (field, value) => setIdentity((current) => ({
    ...current,
    avatarDesign: { ...AVATAR_DEFAULT, ...current.avatarDesign, [field]: value },
  }));
  const updateBeacon = (field, value) => {
    const nextDesign = resolveBeaconDesign({ ...identity.beaconDesign, [field]: value });
    setIdentity(current => ({ ...current, beacon: 'custom', beaconDesign: nextDesign }));
    onBeaconChange?.(nextDesign);
  };
  const doneEditing = async () => {
    if (!avatar && onBeaconDone) { try { await onBeaconDone(); } catch { return; } }
    setOpen(false);
  };
  const fields = avatar ? AVATAR_FIELDS : BEACON_FIELDS;
  const activeDesign = avatar ? design : beaconDesign;
  return <section className={`character-builder ${avatar ? 'character-builder-avatar' : 'character-builder-beacon'}`} aria-label={avatar ? 'Avatar builder' : 'Beacon builder'}>
    <div className="eyebrow">{avatar ? 'Your Avatar' : 'Your Beacon'}</div>
    <div className="character-preview generated-character-preview">{avatar
      ? preview && <img src={preview} alt="Complete customized avatar" width={420} height={560} />
      : <AnimatedBeacon identity={identity} className="beacon-appearance-preview" state={beaconAction} restingState="idle"
        celebrationKey={`${previewEvent}:${JSON.stringify(beaconDesign)}`} />}</div>
    <p className="builder-caption">{avatar ? `${design.body} build · ${design.occupation} · Complete generated character` : 'Your companion, your style'}</p>
    {!avatar && <BeaconForfeitStatus />}
    {!avatar && <div className="beacon-preview-control"><label htmlFor={actionId}>Preview Beacon action</label>
      <select id={actionId} value={beaconAction} onChange={event => { setBeaconAction(event.target.value); setPreviewEvent(current => current + 1); }}>
        {[['idle', 'Idle'], ['listen', 'Listening'], ['think', 'Thinking'], ['talk', 'Talking'], ['encourage', 'You can do it!'], ['celebrate', 'Celebrate']]
          .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      {beaconAction === 'celebrate' && <button type="button" className="btn secondary" onClick={() => setPreviewEvent(current => current + 1)}>Replay celebration</button>}
    </div>}
    <button type="button" className="btn secondary builder-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>{open ? `Close ${avatar ? 'avatar' : 'Beacon'} editor` : `Edit your ${avatar ? 'avatar' : 'Beacon'}`} <span aria-hidden="true">{open ? '▴' : '▾'}</span></button>
    {open && <div className="builder-fields">
      <p>{avatar ? 'Customize your avatar, then save your identity to keep the changes.' : 'Beacon changes save automatically and appear in your missions and loading screens.'}</p>
      {fields.map(([field, label, options]) => <div className="builder-field" key={field}>
        <label htmlFor={`${actionId}-${field}`}>{label}</label>
        <select id={`${actionId}-${field}`} value={activeDesign[field]} disabled={disabled} onChange={(event) => (avatar ? updateAvatar : updateBeacon)(field, event.target.value)}>
          {options.map((option) => <option key={Array.isArray(option) ? option[0] : option} value={Array.isArray(option) ? option[0] : option}>{Array.isArray(option) ? option[1] : option}</option>)}
        </select>
      </div>)}
      <button type="button" className="btn good" disabled={disabled} onClick={doneEditing}>Done editing {avatar ? 'avatar' : 'Beacon'}</button>
    </div>}
    {avatar ? <small className="builder-saved">Save your identity to keep your appearance choices.</small>
      : <div className="beacon-save-status">
        <p role="status">{beaconSave?.status === 'saving' ? 'Saving your Beacon…' : beaconSave?.status === 'unsaved'
          ? 'Your Beacon changes are waiting to save…' : beaconSave?.status === 'error' ? 'Your Beacon changes are not saved yet.'
          : beaconSave?.status === 'saved' ? 'Beacon saved to your account.' : 'Your Beacon choices save automatically.'}</p>
        {beaconSave?.error && <><p className="beacon-save-error" role="alert">{beaconSave.error.message}</p>
          <button type="button" className="btn secondary" onClick={() => onBeaconDone?.().catch(() => {})}>Retry Beacon save</button></>}
      </div>}
  </section>;
}
