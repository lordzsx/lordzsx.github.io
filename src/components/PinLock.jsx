import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Delete } from 'lucide-react';
import { useLang } from '../lib/i18n';

const PIN_KEY = 'zord_pin_hash';
const ATTEMPTS_KEY = 'zord_pin_attempts';
const LOCKOUT_KEY = 'zord_pin_lockout';

// Simple hash (not crypto-grade, but no plain text storage)
function hashPin(pin) {
  let h = 0;
  for (let i = 0; i < pin.length; i++) {
    h = ((h << 5) - h) + pin.charCodeAt(i);
    h |= 0;
  }
  return String(h);
}

export function isPinEnabled() {
  return !!localStorage.getItem(PIN_KEY);
}

export function verifyPin(pin) {
  return localStorage.getItem(PIN_KEY) === hashPin(pin);
}

export function setPin(pin) {
  localStorage.setItem(PIN_KEY, hashPin(pin));
}

export function clearPin() {
  localStorage.removeItem(PIN_KEY);
  localStorage.removeItem(ATTEMPTS_KEY);
  localStorage.removeItem(LOCKOUT_KEY);
}

function getLockout() {
  const t = localStorage.getItem(LOCKOUT_KEY);
  return t ? parseInt(t) : 0;
}

function getAttempts() {
  return parseInt(localStorage.getItem(ATTEMPTS_KEY) || '0');
}

function recordFailedAttempt() {
  const attempts = getAttempts() + 1;
  localStorage.setItem(ATTEMPTS_KEY, String(attempts));
  if (attempts >= 5) {
    const wait = Math.min(30 * 60, Math.pow(2, attempts - 4) * 60); // 1min, 2min, 4min... max 30min
    localStorage.setItem(LOCKOUT_KEY, String(Date.now() + wait * 1000));
  }
  return attempts;
}

function clearAttempts() {
  localStorage.removeItem(ATTEMPTS_KEY);
  localStorage.removeItem(LOCKOUT_KEY);
}

export default function PinLock({ onUnlock, title }) {
  const { t } = useLang();
  const resolvedTitle = title ?? t('pinLock.defaultTitle');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    const lockout = getLockout();
    if (lockout > Date.now()) {
      const interval = setInterval(() => {
        const rem = Math.ceil((getLockout() - Date.now()) / 1000);
        if (rem <= 0) { setRemaining(0); clearInterval(interval); }
        else setRemaining(rem);
      }, 1000);
      setRemaining(Math.ceil((lockout - Date.now()) / 1000));
      return () => clearInterval(interval);
    }
  }, []);

  const handleDigit = (d) => {
    if (remaining > 0) return;
    if (pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    setError('');
    if (next.length === 4) {
      setTimeout(() => checkPin(next), 100);
    }
  };

  const checkPin = (p) => {
    const lockout = getLockout();
    if (lockout > Date.now()) return;
    if (verifyPin(p)) {
      clearAttempts();
      onUnlock();
    } else {
      const attempts = recordFailedAttempt();
      setShake(true);
      setTimeout(() => setShake(false), 500);
      setPin('');
      if (attempts >= 5) {
        const rem = Math.ceil((getLockout() - Date.now()) / 1000);
        setRemaining(rem);
        setError(t('pinLock.tooManyAttempts', { n: Math.ceil(rem / 60) }));
      } else {
        setError(t('pinLock.wrongPin', { n: 5 - attempts }));
      }
    }
  };

  const handleDelete = () => {
    setPin(p => p.slice(0, -1));
    setError('');
  };

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-black"
    >
      {/* Logo */}
      <motion.p
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="text-3xl font-black tracking-widest mb-8"
        style={{ color: 'rgb(var(--neon-rgb))', textShadow: '0 0 20px rgb(var(--neon-rgb) / 0.4)' }}
      >
        <span style={{ color: '#fff' }}>My </span>Zord
      </motion.p>

      <p className="text-white/60 text-sm mb-8">{resolvedTitle}</p>

      {/* PIN dots */}
      <motion.div
        animate={shake ? { x: [-10, 10, -8, 8, -4, 4, 0] } : {}}
        transition={{ duration: 0.4 }}
        className="flex gap-4 mb-6"
      >
        {[0, 1, 2, 3].map(i => (
          <div
            key={i}
            className="w-4 h-4 rounded-full border-2 transition-all duration-150"
            style={{
              borderColor: 'rgb(var(--neon-rgb))',
              background: pin.length > i ? 'rgb(var(--neon-rgb))' : 'transparent',
              boxShadow: pin.length > i ? '0 0 8px rgb(var(--neon-rgb) / 0.6)' : 'none',
            }}
          />
        ))}
      </motion.div>

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.p
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="text-red-400 text-xs mb-4 text-center px-8"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      {/* Lockout countdown */}
      {remaining > 0 && (
        <p className="text-orange-400 text-sm mb-4 font-bold">
          {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
        </p>
      )}

      {/* Keypad */}
      <div className="grid grid-cols-3 gap-3 w-72">
        {digits.map((d, i) => {
          if (d === '') return <div key={i} />;
          if (d === 'del') return (
            <motion.button
              key={i}
              whileTap={{ scale: 0.88 }}
              onClick={handleDelete}
              className="h-16 rounded-2xl flex items-center justify-center bg-white/5 border border-white/10 active:bg-white/10"
            >
              <Delete size={20} className="text-white/60" />
            </motion.button>
          );
          return (
            <motion.button
              key={i}
              whileTap={{ scale: 0.88 }}
              onClick={() => handleDigit(d)}
              disabled={remaining > 0}
              className="h-16 rounded-2xl flex items-center justify-center bg-white/5 border border-white/10 active:bg-white/10 disabled:opacity-30"
            >
              <span className="text-2xl font-bold text-white">{d}</span>
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
}