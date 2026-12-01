import type { I18nNamespace } from '@/config/languages';
import common from './pt/common.json';
import faq from './pt/faq.json';
import hero from './pt/hero.json';
import howto from './pt/howto.json';
import results from './pt/results.json';
import upload from './pt/upload.json';
import wizard from './pt/wizard.json';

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
