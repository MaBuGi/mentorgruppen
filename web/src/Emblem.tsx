import raw from './tc_emblem.svg?raw';

// TalentCamp-emblemet som i Mentorgruppens præsentation (innovationssiden/Template). Farven følger temaet
// (--color-emblem: lyst på mørkt, mørkt på lyst). Med `draw` tegnes det op som manims Write: først omridset, så
// fyldet (≈ 3 s), og "Mentorgruppen" skrives samtidig (≈ 1,2 s).
const drawn = raw.replace(/<path /g, '<path pathLength="1" ');

export default function Emblem({ className, draw }: { className?: string; draw?: boolean }) {
  return (
    <span aria-hidden className={'emblem block text-emblem [&>svg]:h-full [&>svg]:w-full ' + (draw ? 'emblem-draw ' : '') + (className ?? '')}
      dangerouslySetInnerHTML={{ __html: draw ? drawn : raw }} />
  );
}

export function MentorTitle({ draw, className, color = 'text-titel' }: { draw?: boolean; className?: string; color?: string }) {
  return <div className={`font-bold ${color} ` + (draw ? 'mentor-write ' : '') + (className ?? '')}>Mentorgruppen</div>;
}
