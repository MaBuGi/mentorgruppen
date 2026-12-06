import { useMemo } from 'react';
import GeoFigur from './GeoFigur';
import { laesScene } from './kernel';

// En opgaves figur: "geo:{…}" (skrevet med tools/geo/mgeo.py) bliver en interaktiv geometrifigur, hvor elevens
// tegninger gemmes pr. opgave i browseren; alt andet er et billede (data-URI eller ./fig/<fil>) som før.
export default function Figur({ figure, opgave, imgClass, geoClass, maxH }: {
  figure: string; opgave: string; imgClass?: string; geoClass?: string; maxH?: number;
}) {
  const scene = useMemo(() => laesScene(figure), [figure]);
  if (scene) return <GeoFigur key={opgave} scene={scene} gemKey={`opg:${opgave}`} maxH={maxH} className={geoClass} />;
  if (figure.startsWith('geo:')) return null; // ødelagt figur: hellere ingen end en fejl
  return <img src={figure.startsWith('data:') ? figure : `./fig/${figure}`} alt="Figur" className={'figure mx-auto ' + (imgClass ?? '')} loading="lazy" />;
}
