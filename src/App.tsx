import { Sidebar } from './components/Sidebar';
import { useRoute } from './router';
import { Home } from './pages/Home';
import { Bots } from './pages/Bots';
import { PlayBot, PlayFriend, PlayStarter } from './pages/Play';
import { Settings } from './pages/Settings';
import { Soon } from './pages/Soon';
import { Learn } from './pages/Learn';
import { LessonPage } from './pages/Lesson';
import { Welcome } from './pages/Welcome';
import { ReviewList, ReviewPage } from './pages/Review';
import { PuzzleCustom, PuzzleDaily, PuzzleRated, PuzzleRush, PuzzlesHub } from './pages/Puzzles';
import { useProgress } from './store/progress';

export function App() {
  const { path, query } = useRoute();
  const progress = useProgress();
  const [section = '', sub, id] = path;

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
  else if (section === 'puzzles') page = <PuzzlesHub />;
  else if (section === 'settings') page = <Settings />;
  else if (section === 'stats') page = <Soon page={section} />;
  else page = <Home />;
  return (
    <div className="app">
      <Sidebar active={section} />
      <main className="main">{page}</main>
    </div>
  );
}
