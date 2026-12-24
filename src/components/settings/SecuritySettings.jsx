import { useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import ChangePassword from '@/components/ChangePassword';
import { clearPin, isPinEnabled, setPin, verifyPin } from '@/components/PinLock';
import { useLang } from '@/lib/i18n';
import { getPref, setPref } from '@/lib/prefs';
import { Group, Row, SelectBox, Toggle, softButton } from './ui';

const AUTO_LOCK = [['immediately', 'immediately'], ['1', 'after1'], ['5', 'after5'], ['15', 'after15'], ['30', 'after30'], ['60', 'after60'], ['restart', 'restart']];
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
const PROMPT = { set: 'enterNew', confirm: 'confirmNew', disable: 'enterCurrent' };
const ACTION = { set: 'next', confirm: 'activate', disable: 'deactivate' };

/** Turning the PIN on asks for it twice; turning it off asks for the current one. */
function PinForm({ mode, onDone, onCancel }) {
  const { t } = useLang();
  const [step, setStep] = useState(mode);
  const [first, setFirst] = useState('');
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');

  const press = (key) => {
    setError('');
    setDigits((d) => (key === 'del' ? d.slice(0, -1) : (d + key).slice(0, 4)));
  };
  const submit = () => {
    if (step === 'set') { setFirst(digits); setDigits(''); setStep('confirm'); return; }
    if (step === 'confirm') {
      if (digits !== first) { setError('mismatch'); setDigits(''); return; }
      setPin(digits); onDone(true); return;
    }
    if (!verifyPin(digits)) { setError('wrongCode'); setDigits(''); return; }
    clearPin(); onDone(false);
  };

  return (
    <div className="px-4 py-5">
      <p className="mb-4 text-center text-sm font-bold text-foreground">{t(`settings.pin.${PROMPT[step]}`)}</p>
      <div dir="ltr" className="mb-5 flex justify-center gap-3.5" role="status" aria-label={`${digits.length}/4`}>
        {[0, 1, 2, 3].map((i) => <span key={i} className={`h-3.5 w-3.5 rounded-full border-2 border-primary ${digits.length > i ? 'bg-primary' : ''}`} />)}
      </div>
      <div dir="ltr" className="mx-auto grid max-w-[240px] grid-cols-3 gap-2">
        {KEYS.map((key) => (key === '' ? <span key="gap" /> : (
          <button key={key} type="button" onClick={() => press(key)} aria-label={key === 'del' ? '⌫' : key}
            className="grid h-12 place-items-center rounded-xl border border-border bg-background text-lg font-bold text-foreground active:bg-white/10">
            {key === 'del' ? <Delete size={17} /> : key}
          </button>
        )))}
      </div>
      {error && <p role="alert" className="mt-3 text-center text-xs text-red-400">{t(`settings.pin.${error}`)}</p>}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} className={softButton}>{t('settings.cancel')}</button>
        <button type="button" onClick={submit} disabled={digits.length < 4}
          className="min-h-10 rounded-xl bg-primary px-4 text-[13px] font-bold text-primary-foreground disabled:opacity-40">{t(`settings.pin.${ACTION[step]}`)}</button>
      </div>
    </div>
  );
}

export default function SecuritySettings() {
  const { t } = useLang();
  const [enabled, setEnabled] = useState(isPinEnabled);
  const [form, setForm] = useState(null); // 'set' | 'disable'
  const [autoLock, setAutoLock] = useState(() => {
    const v = getPref('autolock', 'immediately');
    return !v || v === 'never' ? 'immediately' : String(v);
  });
  return (
    <>
      <Group>
        <div id="setting-changePassword.title" className="px-4 py-1"><ChangePassword /></div>
      </Group>
      <Group>
        <Row id="settings.security.pinLabel" icon={Lock} label={t('settings.security.pinLabel')} sub={t(enabled ? 'settings.security.pinEnabledSub' : 'settings.security.pinDisabledSub')}>
          <Toggle value={enabled} onChange={(on) => setForm(on ? 'set' : 'disable')} />
        </Row>
        {form && <PinForm key={form} mode={form} onCancel={() => setForm(null)} onDone={(on) => { setEnabled(on); setForm(null); }} />}
        {enabled && !form && (
          <Row id="settings.security.autoLock" label={t('settings.security.autoLock')}>
            <SelectBox label={t('settings.security.autoLock')} value={autoLock} onChange={(v) => { setAutoLock(v); setPref('autolock', v); }}>
              {AUTO_LOCK.map(([value, key]) => <option key={value} value={value}>{t(`settings.autoLock.${key}`)}</option>)}
            </SelectBox>
          </Row>
        )}
      </Group>
    </>
  );
}
