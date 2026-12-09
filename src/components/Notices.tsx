// One-line toasts for badges, new levels and the finished daily plan.
import { useEffect } from 'react';
import { takeNotice, useProgress } from '../store/progress';
import { badgeById } from '../habit/badges';
import { XP } from '../habit/habit';
import { go } from '../router';
import { sounds } from '../chess/sounds';

export function Notices() {
  const p = useProgress();
  const n = p.habit.notices[0];
  useEffect(() => {
    if (!n) return;
    sounds.fanfare();
    const t = setTimeout(takeNotice, 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  if (!n) return null;
  const b = n.kind === 'badge' ? badgeById(n.id) : undefined;
  const text =
    n.kind === 'badge' ? `${b?.icon ?? '🏅'} Badge earned: ${b?.name ?? n.id}`
      : n.kind === 'level' ? `⭐ Level ${n.level}! Keep it up.`
        : `✅ Today's plan is done! +${XP.planDone} XP`;
  return (
    <button key={JSON.stringify(n)} className="notice" role="status" onClick={() => { takeNotice(); go('/profile'); }}>
      {text}
    </button>
  );
}
