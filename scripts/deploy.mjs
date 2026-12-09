// Publishes the built app (dist/) to the gh-pages branch, which GitHub Pages serves at
// https://301210-cell.github.io/movementor/. Run with `npm run deploy` (it builds first).
// The branch holds only the built files, in a single fresh commit each time.
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';

const run = (cmd, args, cwd = 'dist') => execFileSync(cmd, args, { cwd, stdio: 'inherit' });
const read = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();

if (!existsSync('dist/index.html')) throw new Error('dist/ is missing: run npm run build first');
const remote = read('git', ['remote', 'get-url', 'origin']);
// Same author as the main branch: the GitHub no-reply address, never a personal email.
const name = read('git', ['config', 'user.name']);
const email = read('git', ['config', 'user.email']);
const source = read('git', ['rev-parse', '--short', 'HEAD']);

rmSync('dist/.git', { recursive: true, force: true });
run('git', ['init', '-q', '-b', 'gh-pages']);
run('git', ['add', '-A']);
run('git', ['-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '-q', '-m', `Deploy ${source}`]);
run('git', ['push', '-q', '-f', remote, 'gh-pages']);
rmSync('dist/.git', { recursive: true, force: true });
console.log(`deployed ${source} to gh-pages`);
