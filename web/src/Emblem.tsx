import raw from './tc_emblem.svg?raw';

// TalentCamp-emblemet som i Mentorgruppens præsentation (innovationssiden/Template): lyst emblem (#ececee) på mørk
// baggrund. Med `draw` tegnes det op som manims Write: først omridset, så fyldet (≈ 3 s), og "MENTORGRUPPEN" skrives
// samtidig (≈ 1,2 s).
const drawn = raw.replace(/<path /g, '<path pathLength="1" ');

export default function Emblem({ className, draw }: { className?: string; draw?: boolean }) {
  return (
    <span aria-hidden className={'emblem block text-[#ececee] [&>svg]:h-full [&>svg]:w-full ' + (draw ? 'emblem-draw ' : '') + (className ?? '')}
      dangerouslySetInnerHTML={{ __html: draw ? drawn : raw }} />
  );
}

export function MentorTitle({ draw, className, color = 'text-fg' }: { draw?: boolean; className?: string; color?: string }) {
  return <div className={`font-bold uppercase tracking-wide ${color} ` + (draw ? 'mentor-write ' : '') + (className ?? '')}>Mentorgruppen</div>;
}
