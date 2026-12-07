import { useT } from '../../i18n/strings';

export function AboutPanel() {
  const t = useT();
  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4 text-sm leading-relaxed text-ink">
      <p className="rounded-xl bg-amber-50 px-3 py-2 text-[13px] font-medium text-amber-900 ring-1 ring-amber-200">{t.prototypeNotice}</p>
      <p>{t.aboutBody}</p>
      <p className="text-[13px]">{t.locPrivacy}</p>
      <div className="rounded-xl bg-white/70 p-3 text-[13px] ring-1 ring-black/5">
        <p className="font-semibold">2026 AI Vibe Coding 大赛</p>
        <p>主办单位｜香港中文大学（深圳）人文社科学院跨文化交流学科部</p>
        <p className="mt-2 font-semibold">2026 AI Vibe Coding Competition</p>
        <p>Presented by the Division of Intercultural Communication, School of Humanities and Social Science, The Chinese University of Hong Kong, Shenzhen</p>
      </div>
      <p className="text-xs text-ink-soft">{t.attributionFull}</p>
      <p className="text-xs text-ink-soft">{t.creditSunCalc}</p>
    </div>
  );
}
