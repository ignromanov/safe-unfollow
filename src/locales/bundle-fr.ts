import type { I18nNamespace } from '@/config/languages';
import common from './fr/common.json';
import faq from './fr/faq.json';
import hero from './fr/hero.json';
import howto from './fr/howto.json';
import results from './fr/results.json';
import upload from './fr/upload.json';
import wizard from './fr/wizard.json';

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
