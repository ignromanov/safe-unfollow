import type { I18nNamespace } from '@/config/languages';
import common from './ar/common.json';
import faq from './ar/faq.json';
import hero from './ar/hero.json';
import howto from './ar/howto.json';
import results from './ar/results.json';
import upload from './ar/upload.json';
import wizard from './ar/wizard.json';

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
