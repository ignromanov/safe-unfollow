import JSZip from 'jszip';

/**
 * A small synthetic Instagram export. Every handle is invented.
 *
 * following = mutual + notFollowingBack = 7; followers = mutual + notFollowedBack = 5.
 */
export const EXPECTED = {
  mutual: ['fx_mutual_1', 'fx_mutual_2', 'fx_mutual_3'],
  notFollowingBack: ['fx_ghost_1', 'fx_ghost_2', 'fx_ghost_3', 'fx_ghost_4'],
  notFollowedBack: ['fx_fan_1', 'fx_fan_2'],
};

const TIMESTAMP = 1_700_000_000;

function entry(username: string) {
  return {
    title: '',
    media_list_data: [],
    string_list_data: [
      { href: `https://www.instagram.com/${username}`, value: username, timestamp: TIMESTAMP },
    ],
  };
}

export async function exportZip(): Promise<Buffer> {
  const zip = new JSZip();
  const dir = 'connections/followers_and_following';
  const following = [...EXPECTED.mutual, ...EXPECTED.notFollowingBack];
  const followers = [...EXPECTED.mutual, ...EXPECTED.notFollowedBack];
  zip.file(
    `${dir}/following.json`,
    JSON.stringify({ relationships_following: following.map(entry) })
  );
  zip.file(`${dir}/followers_1.json`, JSON.stringify(followers.map(entry)));
  return zip.generateAsync({ type: 'nodebuffer' });
}
