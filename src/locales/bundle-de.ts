import type { I18nNamespace } from '@/config/languages';
import common from './de/common.json';
import faq from './de/faq.json';
import hero from './de/hero.json';
import howto from './de/howto.json';
import results from './de/results.json';
import upload from './de/upload.json';
import wizard from './de/wizard.json';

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
