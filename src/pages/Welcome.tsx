// First launch (App Map section 4): meet Remy, choose the voice, one question, then the first lesson.
// Google sign-in joins this flow in Phase 6.
import { useState } from 'react';
import { Remy } from '../coach/Remy';
import { speak, voiceAvailable } from '../coach/voice';
import { finishOnboarding, setSetting } from '../store/progress';
import { go } from '../router';
import { Wordmark } from '../brand/Logo';

const HELLO =
  "Hi! I'm Remy, your chess coach. I'll teach you chess from the very first move, and I'll be right here to help during your games.";
const QUESTION = 'One quick question: do you already know how all the pieces move?';

export function Welcome() {
  const [step, setStep] = useState<'hello' | 'question'>('hello');
  const [voice, setVoice] = useState(true);

  const chooseVoice = (on: boolean) => {
    setVoice(on);
    setSetting('coachVoice', on);
    setStep('question');
    if (on) speak(`${HELLO} ${QUESTION}`);
  };

  const answer = (knows: boolean) => {
    finishOnboarding(knows, voice);
    go(knows ? '/' : '/learn/board');
  };

  return (
    <div className="welcome">
      <Wordmark />
      <div className="welcome-card">
        <Remy mood={step === 'hello' ? 'cheer' : 'happy'} size={140} />
        <div className="welcome-bubble">
          <p>{HELLO}</p>
          {step === 'question' && <p><b>{QUESTION}</b></p>}
        </div>
        {step === 'hello' ? (
          <>
            <p className="muted small">I can talk out loud, or you can just read my bubbles. You can change this any time in Settings.</p>
            <div className="welcome-actions">
              {voiceAvailable() && <button className="btn btn-primary btn-lg" onClick={() => chooseVoice(true)}>Turn my voice on</button>}
              <button className="btn btn-ghost btn-lg" onClick={() => chooseVoice(false)}>Text only</button>
            </div>
          </>
        ) : (
          <div className="welcome-actions">
            <button className="btn btn-primary btn-lg" onClick={() => answer(false)}>No, teach me from the start</button>
            <button className="btn btn-ghost btn-lg" onClick={() => answer(true)}>Yes, I know the rules</button>
          </div>
        )}
      </div>
    </div>
  );
}
