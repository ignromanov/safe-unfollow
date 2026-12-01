import type { I18nNamespace } from '@/config/languages';
import common from './es/common.json';
import faq from './es/faq.json';
import hero from './es/hero.json';
import howto from './es/howto.json';
import results from './es/results.json';
import upload from './es/upload.json';
import wizard from './es/wizard.json';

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
