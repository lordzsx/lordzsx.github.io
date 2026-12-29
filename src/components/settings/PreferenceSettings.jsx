// Language, browsing, player/reader and shortcuts: plain saved preferences.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Keyboard, Play } from 'lucide-react';
import { LANGS, useLang } from '@/lib/i18n';
import { START_PAGES, TITLE_LANGS, setAppearance, useAppearance } from '@/lib/appearance';
import { CHAPTER_LANGS, chapterLangPref } from '@/lib/chapterLang';
import { getFranchiseScope, setFranchiseScope } from '@/lib/franchiseSync';
import { shortcutLabel } from '@/lib/playerShortcuts';
import { getPref, setPref } from '@/lib/prefs';
import { Choice, Group, LinkRow, Row, SelectBox, Toggle, softButton } from './ui';

function usePref(key, initial) {
  const [value, setValue] = useState(initial);
  return [value, (next) => { setValue(next); setPref(key, next); }];
}

export function LanguageSettings() {
  const { lang, setLang, t } = useLang();
  const ap = useAppearance();
  const [chapterLang, setChapterLang] = usePref('chLang', chapterLangPref);
  return (
    <Group>
      <Row id="settings.language.label" label={t('settings.language.label')} sub={t('settings.language.sub')} stack>
        <Choice label={t('settings.language.label')} options={LANGS.map((l) => ({ id: l.id, label: l.nativeLabel }))} value={lang} onChange={setLang} />
      </Row>
      <Row id="settings.language.titleLang" label={t('settings.content.titleLang')} sub={t('settings.content.titleLangSub')} stack>
        <Choice label={t('settings.content.titleLang')} options={TITLE_LANGS.map((o) => ({ id: o.id, label: t(o.labelKey) }))} value={ap.titleLang} onChange={(v) => setAppearance({ titleLang: v })} />
      </Row>
      <Row id="settings.language.chapterLang" label={t('settings.player.chapterLang')} sub={t('settings.player.chapterLangSub')} stack>
        <Choice label={t('settings.player.chapterLang')} value={chapterLang} onChange={setChapterLang}
          options={CHAPTER_LANGS.map((l) => ({ id: l.id, label: l.id === 'auto' ? t('settings.player.auto') : l.label }))} />
      </Row>
    </Group>
  );
}

export function BrowsingSettings() {
  const { t } = useLang();
  const navigate = useNavigate();
  const ap = useAppearance();
  const [scope, setScope] = useState(getFranchiseScope);
  const [dataSaver, setDataSaver] = usePref('dataSaver', () => getPref('dataSaver', false) === true);
  return (
    <>
      <Group>
        <Row id="settings.content.startPage" label={t('settings.content.startPage')} sub={t('settings.content.startPageSub')}>
          <SelectBox label={t('settings.content.startPage')} value={ap.startPage} onChange={(v) => setAppearance({ startPage: v })}>
            {START_PAGES.map((o) => <option key={o.id} value={o.id}>{t(o.labelKey)}</option>)}
          </SelectBox>
        </Row>
        <Row id="settings.content.titleLang" label={t('settings.content.titleLang')} sub={t('settings.content.titleLangSub')} stack>
          <Choice label={t('settings.content.titleLang')} options={TITLE_LANGS.map((o) => ({ id: o.id, label: t(o.labelKey) }))} value={ap.titleLang} onChange={(v) => setAppearance({ titleLang: v })} />
        </Row>
        <Row id="settings.content.franchiseScope" label={t('settings.content.franchiseScope')} sub={t('settings.content.franchiseScopeSub')} stack>
          <Choice label={t('settings.content.franchiseScope')} value={scope} onChange={(v) => { setFranchiseScope(v); setScope(v); }}
            options={[
              { id: 'both', label: t('franchise.scopeBoth') },
              { id: 'anime', label: t('franchise.scopeAnime') },
              { id: 'manga', label: t('franchise.scopeManga') },
            ]} />
        </Row>
        <Row id="settings.content.dataSaver" label={t('settings.content.dataSaver')} sub={t('settings.content.dataSaverSub')}>
          <Toggle value={dataSaver} onChange={setDataSaver} />
        </Row>
      </Group>
      <Group>
        <LinkRow id="setting-settings.content.notifications" icon={Bell} label={t('settings.content.notifications')} sub={t('settings.content.notificationsSub')}
          data-route="/notifications" onClick={() => navigate('/notifications')} />
        <LinkRow id="setting-settings.content.introVideo" icon={Play} label={t('settings.content.introVideo')} sub={t('settings.content.introVideoSub')}
          onClick={() => window.dispatchEvent(new Event('zord_play_intro'))} />
      </Group>
    </>
  );
}

const MANGA_BACKGROUNDS = [['#000000', 'settings.mangaBg.amoled'], ['#1c1c1e', 'settings.mangaBg.dark'], ['#f2f2f2', 'settings.mangaBg.light']];

function savedReaderMode() {
  const mode = getPref('readerMode', 'vertical');
  if (mode === 'paged') return getPref('readerRtl', true) === false ? 'ltr' : 'rtl';
  return mode;
}

export function PlayerSettings() {
  const { lang, t } = useLang();
  const ar = lang === 'ar';
  const [autoPlay, setAutoPlay] = usePref('autoplay', () => getPref('autoplay', true) !== false);
  const [size, setSize] = usePref('subSize', () => getPref('subSize', 'md'));
  const [style, setStyle] = usePref('subStyle', () => getPref('subStyle', 'broadcast'));
  const [font, setFont] = usePref('subFont', () => getPref('subFont', 'tajawal'));
  const [subBg, setSubBg] = usePref('subBg', () => getPref('subBg', true) !== false);
  const [chapterLang, setChapterLang] = usePref('chLang', chapterLangPref);
  const [readerMode, setReaderMode] = usePref('readerMode', savedReaderMode);
  const [mangaBg, setMangaBg] = usePref('mangaBg', () => getPref('mangaBg', '#000000'));
  return (
    <>
      <Group title={t('settings.player.playbackTitle')}>
        <Row id="settings.player.autoPlay" label={t('settings.player.autoPlay')} sub={t('settings.player.autoPlaySub')}>
          <Toggle value={autoPlay} onChange={setAutoPlay} />
        </Row>
      </Group>

      <Group title={t('settings.player.subtitlesTitle')}>
        <Row id="settings.player.subtitleSize" label={t('settings.player.subtitleSize')} stack>
          <Choice label={t('settings.player.subtitleSize')} value={size} onChange={setSize}
            options={[['sm', 'small'], ['md', 'medium'], ['lg', 'large']].map(([id, key]) => ({ id, label: t(`settings.subtitleSize.${key}`) }))} />
        </Row>
        <Row id="settings.player.subtitleStyle" label={t('settings.player.subtitleStyle')} stack>
          <Choice label={t('settings.player.subtitleStyle')} value={style}
            onChange={(v) => { setStyle(v); if (v === 'broadcast') setSubBg(true); }}
            options={[['broadcast', 'styleBroadcast'], ['official', 'styleOfficial'], ['outline', 'styleOutline'], ['box', 'styleBox'], ['clean', 'styleClean']].map(([id, key]) => ({ id, label: t(`videoPlayer.${key}`) }))} />
        </Row>
        <Row id="settings.player.subtitleFont" label={t('settings.player.subtitleFont')} stack>
          <Choice label={t('settings.player.subtitleFont')} value={font} onChange={setFont}
            options={[
              { id: 'tajawal', label: ar ? 'طجوال' : 'Tajawal' }, { id: 'cairo', label: 'Cairo' },
              { id: 'kufi', label: ar ? 'كوفي' : 'Kufi' }, { id: 'naskh', label: ar ? 'نسخ' : 'Naskh' },
              { id: 'system', label: ar ? 'النظام' : 'System' },
            ]} />
        </Row>
        <Row id="settings.player.subtitleBg" label={t('settings.player.subtitleBg')} sub={t('settings.player.subtitleBgSub')}>
          <Toggle value={subBg} onChange={setSubBg} />
        </Row>
      </Group>

      <Group title={t('settings.player.readerTitle')}>
        <Row id="settings.player.mangaReadMode" label={t('settings.player.mangaReadMode')} sub={t('settings.player.mangaReadModeSub')} stack>
          <Choice label={t('settings.player.mangaReadMode')} value={readerMode} onChange={setReaderMode}
            options={['rtl', 'ltr', 'vertical'].map((id) => ({ id, label: t(`settings.readerMode.${id}`) }))} />
        </Row>
        <Row id="settings.player.chapterLang" label={t('settings.player.chapterLang')} sub={t('settings.player.chapterLangSub')} stack>
          <Choice label={t('settings.player.chapterLang')} value={chapterLang} onChange={setChapterLang}
            options={CHAPTER_LANGS.map((l) => ({ id: l.id, label: l.id === 'auto' ? t('settings.player.auto') : l.label }))} />
        </Row>
        <Row id="settings.player.mangaReaderBg" label={t('settings.player.mangaReaderBg')} sub={t('settings.player.mangaReaderBgSub')}>
          <div role="radiogroup" aria-label={t('settings.player.mangaReaderBg')} className="flex gap-2.5">
            {MANGA_BACKGROUNDS.map(([value, key]) => (
              <button key={value} type="button" role="radio" aria-checked={mangaBg === value} aria-label={t(key)} title={t(key)} onClick={() => setMangaBg(value)}
                className={`h-9 w-9 rounded-full border border-white/25 ${mangaBg === value ? 'ring-2 ring-primary ring-offset-2 ring-offset-card' : ''}`}
                style={{ background: value }} />
            ))}
          </div>
        </Row>
      </Group>
    </>
  );
}

export function ShortcutSettings() {
  const { t } = useLang();
  const samples = [['playPause', 'play'], ['toggleSubLang', 'subtitles'], ['fullscreen', 'screen'], ['jumpForward', 'seek']];
  return (
    <>
      <Group note={t('settings.shortcuts.hint')}>
        {samples.map(([id, key]) => (
          <Row key={id} label={t(`settings.shortcuts.${key}`)}>
            <kbd dir="ltr" className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-bold text-foreground">{shortcutLabel(id)}</kbd>
          </Row>
        ))}
      </Group>
      <button type="button" onClick={() => window.dispatchEvent(new Event('zord-open-shortcuts'))} className={`${softButton} w-full`}>
        <Keyboard size={16} /> {t('settings.shortcuts.open')}
      </button>
    </>
  );
}
