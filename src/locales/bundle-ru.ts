import type { I18nNamespace } from '@/config/languages';
import common from './ru/common.json';
import faq from './ru/faq.json';
import hero from './ru/hero.json';
import howto from './ru/howto.json';
import results from './ru/results.json';
import upload from './ru/upload.json';
import wizard from './ru/wizard.json';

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
