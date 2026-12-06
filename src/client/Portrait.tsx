import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { SPECIES_BY_ID, artOf } from '../shared/content';

// Hand-drawn art lives in /public/art/ (see ELECTION_DESIGN.md §13). Every species shows the portrait/queue art of a
// drawn species of the same category (ART_MAP in shared/content.ts), so no animal emoji is ever rendered.
export const artUrl = (file: string) => `${import.meta.env.BASE_URL}art/${file}`;

/** Decorative art that fills a sized box (no intrinsic ratio needed). CSS background, not an <img>, so long-press cannot target a file. */
export const ArtBg = ({ file, alt, className, fallback }: { file: string; alt: string; className?: string; fallback: ReactNode }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const im = new Image();
    im.onerror = () => setFailed(true);
    im.src = artUrl(file);
  }, [file]);
  if (failed) return <>{fallback}</>;
  return (
    <div
      className={className}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      style={{ backgroundImage: `url("${artUrl(file)}")` }}
    />
  );
};

/** In-flow art: real <img> (for intrinsic size / object-fit) plus a transparent shield so long-press does not hit the file. */
export const Art = ({ file, alt, className, fallback }: { file: string; alt: string; className?: string; fallback: ReactNode }) => {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  const img = (
    <img
      src={artUrl(file)}
      alt={alt}
      className={className}
      draggable={false}
      onContextMenu={(ev) => ev.preventDefault()}
      onDragStart={(ev) => ev.preventDefault()}
      onError={() => setFailed(true)}
    />
  );
  // Absolutely positioned decorative frames size themselves; a wrapper would break that layout.
  const noWrap = (className ?? '').split(/\s+/).some((c) => c === 'stage-bg' || c === 'stage-board' || c === 'podium-img');
  if (noWrap) return img;
  return (
    <span className="art-wrap">
      {img}
      <span className="art-shield" aria-hidden />
    </span>
  );
};

/** Plain-text fallback if a file is ever missing (first letter of the species name, never an emoji). */
const initial = (species: string) => <span>{(SPECIES_BY_ID[species]?.name.en ?? '?').slice(0, 1)}</span>;

/** Candidate portrait: portrait_<drawn species>.png (768x768, transparent), via ART_MAP. */
export const Portrait = ({ species, mood, small, avatar }: { species: string; mood: 'neutral' | 'happy' | 'sad' | 'arrested'; small?: boolean; avatar?: string | null }) => {
  const sp = SPECIES_BY_ID[species]!;
  return (
    <div className={'portrait' + (small ? ' small' : '') + ' ' + mood} style={{ background: sp.color }} aria-label={sp.name.en}>
      {avatar
        ? <img src={avatar} alt="" className="portrait-img avatar-img" draggable={false} />
        : <Art file={`portrait_${artOf(species)}.png`} alt={sp.name.en} className="portrait-img" fallback={initial(species)} />}
      {mood === 'happy' && <i className="laurel" aria-hidden />}
      {mood === 'arrested' && <i className="bars" aria-hidden />}
    </div>
  );
};

/** Tiny round portrait for lists, bars and chips (same art, same tier colour). */
export const SpeciesDot = ({ species, size = 20, avatar }: { species: string; size?: number; avatar?: string | null }) => {
  const sp = SPECIES_BY_ID[species];
  if (!sp) return null;
  return (
    <span className="sp-dot" style={{ width: size, height: size, background: sp.color }} title={sp.name.en}>
      {avatar
        ? <img src={avatar} alt="" className="portrait-img avatar-img" draggable={false} />
        : <Art file={`portrait_${artOf(species)}.png`} alt="" className="portrait-img" fallback={initial(species)} />}
    </span>
  );
};

/** Queue art that should face the ballot box (left). Only the image is mirrored, never the file. */
export const QUEUE_ART_FLIP = new Set<string>([]); // add a drawn-species id to mirror that sprite toward the ballot box

/** Voting-queue sprite: queue_<drawn species>.png (256x384, transparent, full body), via ART_MAP. `you` uses the human art. */
export const QueueSprite = ({ species, className }: { species: string; className?: string }) => {
  const sp = SPECIES_BY_ID[species];
  const art = sp ? artOf(species) : 'human';
  return (
    <Art
      file={`queue_${art}.png`}
      alt={sp?.name.en ?? ''}
      className={'sprite-img' + (className ? ' ' + className : '') + (QUEUE_ART_FLIP.has(art) ? ' flip' : '')}
      fallback={initial(species)}
    />
  );
};
