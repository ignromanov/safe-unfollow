import type { I18nNamespace } from '@/config/languages';
import common from './en/common.json';
import faq from './en/faq.json';
import hero from './en/hero.json';
import howto from './en/howto.json';
import results from './en/results.json';
import upload from './en/upload.json';
import wizard from './en/wizard.json';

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
