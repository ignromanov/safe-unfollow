import type { I18nNamespace } from '@/config/languages';
import common from './ja/common.json';
import faq from './ja/faq.json';
import hero from './ja/hero.json';
import howto from './ja/howto.json';
import results from './ja/results.json';
import upload from './ja/upload.json';
import wizard from './ja/wizard.json';

const resources = {
  common,
  faq,
  hero,
  howto,
  results,
  upload,
  wizard,
} satisfies Record<I18nNamespace, unknown>;

export default resources;
