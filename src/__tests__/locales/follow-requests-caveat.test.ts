import { SUPPORTED_LANGUAGES } from '@/config/languages';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const bundle = (language: string) =>
  JSON.parse(readFileSync(join(process.cwd(), 'src/locales', language, 'results.json'), 'utf-8'));

/**
 * GH#406. An unreadable follow-requests file no longer touches "Not following
 * back", so neither notice about that file may open by doubting the count. The
 * page notice does name the badge, in the body, as one of the unaffected ones.
 */
describe.each(SUPPORTED_LANGUAGES)('follow-requests caveat in %s', language => {
  const { badges, caveat, export: exported } = bundle(language);

  it('does not call "Not following back" wrong', () => {
    expect(caveat.followRequests.title).not.toContain(badges.notFollowingBack);
    expect(exported.report.caveat.followRequests).not.toContain(badges.notFollowingBack);
  });

  it('lists it among the counts that are safe', () => {
    expect(caveat.followRequests.body).toContain(badges.notFollowingBack);
  });

  it('has no chip hint, because no chip is marked', () => {
    expect(caveat.followRequests).not.toHaveProperty('chipHint');
  });
});
