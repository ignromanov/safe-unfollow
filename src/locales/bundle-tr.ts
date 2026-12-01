import type { I18nNamespace } from '@/config/languages';
import common from './tr/common.json';
import faq from './tr/faq.json';
import hero from './tr/hero.json';
import howto from './tr/howto.json';
import results from './tr/results.json';
import upload from './tr/upload.json';
import wizard from './tr/wizard.json';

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
