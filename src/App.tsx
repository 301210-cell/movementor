import { Sidebar } from './components/Sidebar';
import { useRoute } from './router';
import { Home } from './pages/Home';
import { Bots } from './pages/Bots';
import { PlayBot, PlayFriend, PlayStarter } from './pages/Play';
import { Settings } from './pages/Settings';
import { Learn } from './pages/Learn';
import { LessonPage } from './pages/Lesson';
import { Welcome } from './pages/Welcome';
import { ReviewList, ReviewPage } from './pages/Review';
import { PuzzleCustom, PuzzleDaily, PuzzleRated, PuzzleRush, PuzzleTheme, PuzzlesHub } from './pages/Puzzles';
import { MemoryReview, MistakeMemory } from './pages/Memory';
import { Stats } from './pages/Stats';
import { useEffect } from 'react';
import { useProgress } from './store/progress';
import { runWeakPass } from './weak/queue';

export function App() {
  const { path, query } = useRoute();
  const progress = useProgress();
  const [section = '', sub, id] = path;

  // Games not yet reviewed for weak spots (an app closed mid-review, older games): a few at a time, a little after start.
  useEffect(() => {
    const t = setTimeout(() => void runWeakPass(3), 6000);
    return () => clearTimeout(t);
  }, []);

  // First launch: meet Remy before anything else (Settings stays reachable).
  if (!progress.onboarded && section !== 'settings') return <Welcome />;

  let page;
  if (section === 'play' && sub === 'bot' && id) page = <PlayBot key={id} botId={id} colorParam={query.get('color')} />;
  else if (section === 'play' && sub === 'friend') page = <PlayFriend />;
  else if (section === 'play' && sub === 'starter') page = <PlayStarter />;
  else if (section === 'play') page = <Bots />;
  else if (section === 'learn' && sub) page = <LessonPage key={sub} id={sub} />;
  else if (section === 'learn') page = <Learn />;
  else if (section === 'review' && sub) page = <ReviewPage key={sub} id={sub} />;
  else if (section === 'review') page = <ReviewList />;
  else if (section === 'puzzles' && sub === 'rated') page = <PuzzleRated />;
  else if (section === 'puzzles' && sub === 'daily') page = <PuzzleDaily />;
  else if (section === 'puzzles' && sub === 'rush') page = <PuzzleRush key={`${id}-${query.get('again') ?? ''}`} mode={id} />;
  else if (section === 'puzzles' && sub === 'custom') page = <PuzzleCustom query={query} />;
  else if (section === 'puzzles' && sub === 'mistakes' && id) page = <MemoryReview key={id} id={id} />;
  else if (section === 'puzzles' && sub === 'mistakes') page = <MistakeMemory />;
  else if (section === 'puzzles' && sub === 'theme' && id) page = <PuzzleTheme key={`${id}-${query.get('back') ?? ''}`} tag={id} query={query} />;
  else if (section === 'puzzles') page = <PuzzlesHub />;
  else if (section === 'settings') page = <Settings />;
  else if (section === 'stats') page = <Stats />;
  else page = <Home />;
  return (
    <div className="app">
      <Sidebar active={section} />
      <main className="main">{page}</main>
    </div>
  );
}
