import { useState } from 'react';
import { Search, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLang } from '../lib/i18n';

export default function SearchBar({ value, onChange, placeholder }) {
  const { t } = useLang();
  const [focused, setFocused] = useState(false);

  return (
    <motion.div
      animate={{ boxShadow: focused ? '0 0 20px rgb(var(--neon-rgb) / 0.15)' : '0 0 0px rgba(0,0,0,0)' }}
      className="relative"
    >
      <div className={`flex items-center gap-2 glass rounded-xl px-4 h-12 transition-all duration-300 ${
        focused ? 'border-neon/30' : 'border-transparent'
      }`}>
        <Search size={18} className="text-muted-foreground flex-shrink-0" />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder !== undefined ? placeholder : t('searchBar.placeholder')}
          className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/50 outline-none min-h-[48px]"
        />
        <AnimatePresence>
          {value && (
            <motion.button
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              onClick={() => onChange('')}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-full hover:bg-muted/50"
            >
              <X size={16} className="text-muted-foreground" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}