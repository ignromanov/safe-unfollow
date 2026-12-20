import { describe, expect, it } from 'vitest';

import { SUPPORTED_LANGUAGES } from '@/config/languages';

const BUNDLES = import.meta.glob<Record<string, any>>('../../locales/*/{wizard,upload}.json', {
  eager: true,
  import: 'default',
});

function bundle(language: string, namespace: 'wizard' | 'upload'): Record<string, any> {
  const entry = BUNDLES[`../../locales/${language}/${namespace}.json`];
  if (!entry) throw new Error(`no ${namespace}.json for ${language}`);
  return entry;
}

/**
 * Meta's own button names, read on 2026-12-20 from its help page in each language:
 * https://help.instagram.com/181231772500920/?locale=<locale>
 *
 * A reader matches these strings against the Instagram app, so a better-sounding translation
 * is a defect. Change one only after reading the new name on that page or in the app.
 * "Last year", "All time" and "Download" are not on the page and are not pinned here.
 */
const META_LABELS: Record<string, Record<string, string>> = {
  ar: {
    account: 'حساب Meta',
    center: 'مركز الحسابات',
    perm: 'المعلومات والأذونات الخاصة بك',
    info: 'تصدير معلوماتك',
    create: 'إنشاء ملف تصدير',
    device: 'تصدير إلى الجهاز',
    start: 'بدء التصدير',
    avail: 'عمليات التنزيل المتوفرة',
  },
  de: {
    account: 'Meta-Konto',
    center: 'Kontenübersicht',
    perm: 'Deine Informationen und Berechtigungen',
    info: 'Deine Informationen exportieren',
    create: 'Export erstellen',
    device: 'Zu Gerät exportieren',
    start: 'Export starten',
    avail: 'Verfügbare Downloads',
  },
  en: {
    account: 'Meta Account',
    center: 'Accounts Center',
    perm: 'Your information and permissions',
    info: 'Export your information',
    create: 'Create export',
    device: 'Export to device',
    start: 'Start export',
    avail: 'Available downloads',
  },
  es: {
    account: 'Cuenta de Meta',
    center: 'Centro de cuentas',
    perm: 'Tu información y permisos',
    info: 'Exportar tu información',
    create: 'Crear exportación',
    device: 'Exportar al dispositivo',
    start: 'Iniciar exportación',
    avail: 'Descargas disponibles',
  },
  fr: {
    account: 'Compte Meta',
    center: 'Espace Comptes',
    perm: 'Vos informations et autorisations',
    info: 'Exporter vos informations',
    create: 'Créer une exportation',
    device: 'Exporter sur mon appareil',
    start: "Commencer l'exportation",
    avail: 'Téléchargements disponibles',
  },
  id: {
    account: 'Akun Meta',
    center: 'Pusat Akun',
    perm: 'Informasi dan izin Anda',
    info: 'Ekspor informasi Anda',
    create: 'Buat ekspor',
    device: 'Ekspor ke perangkat',
    start: 'Mulai ekspor',
    avail: 'Unduhan yang tersedia',
  },
  ja: {
    account: 'Metaアカウント',
    center: 'アカウントセンター',
    perm: 'あなたの情報とアクセス許可',
    info: 'あなたの情報をエクスポート',
    create: 'エクスポートを作成',
    device: 'デバイスにエクスポート',
    start: 'エクスポートを開始',
    avail: '利用可能なダウンロード',
  },
  pt: {
    account: 'Conta Meta',
    center: 'Central de Contas',
    perm: 'Suas informações e permissões',
    info: 'Exportar suas informações',
    create: 'Criar exportação',
    device: 'Exportar para o dispositivo',
    start: 'Iniciar exportação',
    avail: 'Downloads disponíveis',
  },
  ru: {
    account: 'Аккаунт Meta',
    center: 'Центр аккаунтов',
    perm: 'Ваша информация и разрешения',
    info: 'Экспорт вашей информации',
    create: 'Подготовить файлы для экспорта',
    device: 'Экспортировать на устройство',
    start: 'Начать экспорт',
    avail: 'Файлы для скачивания',
  },
  tr: {
    account: 'Meta Hesabı',
    center: 'Hesaplar Merkezi',
    perm: 'Bilgilerin ve izinlerin',
    info: 'Bilgilerini dışa aktar',
    create: 'Dışa aktarım oluştur',
    device: 'Cihaza aktar',
    start: 'Dışa aktarımı başlat',
    avail: 'Mevcut indirmeler',
  },
};

function metaLabels(language: string): Record<string, string> {
  const labels = META_LABELS[language];
  if (!labels) throw new Error(`no Meta labels recorded for ${language}`);
  return labels;
}

describe('the one-screen guide copy', () => {
  it.each(SUPPORTED_LANGUAGES)("names Meta's controls as Meta prints them in %s", language => {
    const { guide } = bundle(language, 'wizard');
    const { request } = bundle(language, 'upload');
    const meta = metaLabels(language);

    for (const path of [guide.steps.openExport.app, guide.steps.openExport.both]) {
      expect(path).toContain(meta.account);
      expect(path).toContain(meta.center);
      expect(path).toContain(`${meta.perm} › ${meta.info}`);
    }
    expect(guide.steps.openExport.web).toContain(meta.info);
    expect(guide.steps.createExport).toBe(`${meta.create} › Instagram › ${meta.device}`);
    expect(guide.steps.startExport).toBe(meta.start);
    expect(request.where).toContain(`${meta.info} › ${meta.avail}`);
    expect(request.reminderDetails).toContain(`${meta.info} › ${meta.avail}`);
  });

  // The whole archive is requested and both formats are read: telling people to narrow the
  // export or to pick a format adds a step that changes nothing.
  it.each(SUPPORTED_LANGUAGES)('never asks for a format or for one data type in %s', language => {
    const guide = JSON.stringify(bundle(language, 'wizard').guide);
    expect(guide).not.toMatch(/Followers and following|JSON|HTML/);
  });

  // People leave for Instagram with a screenshot, and it is the only way back they have.
  it.each(SUPPORTED_LANGUAGES)(
    'keeps our address on the screens people leave from in %s',
    language => {
      expect(bundle(language, 'wizard').guide.screenshot).toContain('safeunfollow.app');
      expect(bundle(language, 'upload').request.phone).toContain('safeunfollow.app');
      expect(bundle(language, 'upload').request.reminderDetails).toContain('safeunfollow.app');
    }
  );
});
