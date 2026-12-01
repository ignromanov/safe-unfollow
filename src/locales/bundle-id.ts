import type { I18nNamespace } from '@/config/languages';
import common from './id/common.json';
import faq from './id/faq.json';
import hero from './id/hero.json';
import howto from './id/howto.json';
import results from './id/results.json';
import upload from './id/upload.json';
import wizard from './id/wizard.json';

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
