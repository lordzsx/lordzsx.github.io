import { RotateCcw } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { useLang } from '@/lib/i18n';
import { BACKGROUNDS, CARD_SIZES, FONT_SIZES, RADII, setAppearance, resetAppearance, useAppearance } from '@/lib/appearance';
import AccentPicker from './AccentPicker';
import { Choice, Group, Row, Toggle, softButton } from './ui';

const PREVIEW_CARDS = { small: 5, medium: 4, large: 3 };

/** A small piece of the real app, so every choice below is seen at once. */
function Preview({ appearance }) {
  const { t } = useLang();
  const count = PREVIEW_CARDS[appearance.cardSize] || 4;
  return (
    <div aria-hidden className="mb-5 overflow-hidden rounded-2xl border border-border/70 bg-background p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="rounded-lg border border-primary/40 bg-primary/15 px-3 py-1.5 text-xs font-bold text-primary">{t('settings.appearance.previewTab')}</span>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full w-2/5 rounded-full bg-primary" /></span>
        <span className="rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground">{t('settings.appearance.primaryButton')}</span>
      </div>
      <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i}>
            <div className="relative h-24 rounded-xl border border-border/70 sm:h-28"
              style={{ background: `linear-gradient(160deg, rgb(var(--neon-rgb) / ${0.5 - i * 0.09}), hsl(var(--card)) 75%)` }}>
              <span data-score className="absolute bottom-1.5 start-1.5 rounded bg-black/70 px-1 text-[10px] font-bold text-white">{(8.9 - i * 0.3).toFixed(1)}</span>
            </div>
            <p data-card-title className="mt-1.5 truncate text-[11px] font-bold text-foreground">{t('settings.appearance.previewWork')}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AppearanceSettings() {
  const { t } = useLang();
  const ap = useAppearance();
  const labelled = (list) => list.map((o) => ({ id: o.id, label: t(o.labelKey) }));
  const toggle = (key, labelKey, subKey) => (
    <Row id={labelKey} label={t(labelKey)} sub={subKey && t(subKey)}>
      <Toggle value={ap[key]} onChange={(v) => setAppearance({ [key]: v })} />
    </Row>
  );
  const choice = (key, labelKey, list, subKey) => (
    <Row id={labelKey} label={t(labelKey)} sub={subKey && t(subKey)} stack>
      <Choice label={t(labelKey)} options={labelled(list)} value={ap[key]} onChange={(v) => setAppearance({ [key]: v })} />
    </Row>
  );

  return (
    <>
      <Preview appearance={ap} />

      <Group title={t('settings.appearance.colorsTitle')}>
        <Row id="settings.appearance.accentColor" label={t('settings.appearance.accentColor')} sub={t(`settings.accent.${ap.accent}`)} stack>
          <AccentPicker appearance={ap} />
        </Row>
        <Row id="settings.appearance.background" label={t('settings.appearance.background')} stack>
          <div role="radiogroup" aria-label={t('settings.appearance.background')} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {BACKGROUNDS.map((b) => {
              const on = ap.background === b.id;
              return (
                <button key={b.id} type="button" role="radio" aria-checked={on} onClick={() => setAppearance({ background: b.id })}
                  className={`flex min-h-11 items-center gap-2.5 rounded-xl border px-3 text-[13px] font-bold transition-colors ${on ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:text-foreground'}`}>
                  <span className="h-5 w-5 shrink-0 rounded-full border border-white/25" style={{ background: b.swatch }} />
                  <span className="truncate">{t(b.labelKey)}</span>
                </button>
              );
            })}
          </div>
        </Row>
      </Group>

      <Group title={t('settings.appearance.cardsTitle')}>
        {choice('cardSize', 'settings.appearance.cardSize', CARD_SIZES, 'settings.appearance.cardSizeSub')}
        {choice('radius', 'settings.appearance.radius', RADII)}
        {toggle('showScores', 'settings.appearance.showScores')}
        {toggle('showTitles', 'settings.appearance.showTitles')}
      </Group>

      <Group title={t('settings.appearance.textTitle')}>
        {choice('fontSize', 'settings.appearance.fontSize', FONT_SIZES)}
        {toggle('motion', 'settings.appearance.motion', 'settings.appearance.motionSub')}
        {toggle('glass', 'settings.appearance.glass', 'settings.appearance.glassSub')}
      </Group>

      <button type="button" onClick={() => { resetAppearance(); toast({ title: t('settings.appearance.resetToast') }); }} className={`${softButton} w-full`}>
        <RotateCcw size={15} /> {t('settings.appearance.resetButton')}
      </button>
    </>
  );
}
