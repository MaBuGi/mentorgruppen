import { useMemo } from 'react';
import GeoFigur from './GeoFigur';
import { laesScene } from './kernel';

// En opgaves figur: "geo:{…}" (skrevet med tools/geo/mgeo.py) bliver en interaktiv geometrifigur, hvor elevens
// tegninger gemmes pr. opgave i browseren; alt andet er et billede (data-URI eller ./fig/<fil>) som før.
// "Åbn i tegnebræt" lægger figuren i localStorage (ÅBEN_OPGAVE) og går til #tegn/opgave; brættet bruger samme gemKey,
// så det, eleven tegner dér, også står på opgavens figur bagefter (og omvendt).
export const AABEN_OPGAVE = 'tegn:opgave';
export type AabenOpgave = { id: string; figure: string; tilbage: string };
export default function Figur({ figure, opgave, imgClass, geoClass, maxH, tilbage }: {
  figure: string; opgave: string; imgClass?: string; geoClass?: string; maxH?: number; tilbage?: string; // hash, tegnebrættet går tilbage til
}) {
  const scene = useMemo(() => laesScene(figure), [figure]);
  const aabn = () => {
    try { localStorage.setItem(AABEN_OPGAVE, JSON.stringify({ id: opgave, figure, tilbage: tilbage || location.hash || '#trae' } satisfies AabenOpgave)); } catch { return; }
    location.hash = 'tegn/opgave';
  };
  if (scene) return <GeoFigur key={opgave} scene={scene} gemKey={`opg:${opgave}`} maxH={maxH} className={geoClass} aabn={aabn} />;
  if (figure.startsWith('geo:')) return null; // ødelagt figur: hellere ingen end en fejl
  return <img src={figure.startsWith('data:') ? figure : `./fig/${figure}`} alt="Figur" className={'figure mx-auto ' + (imgClass ?? '')} loading="lazy" />;
}
