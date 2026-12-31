import { motion } from 'framer-motion';

export default function StatusTabs({ tabs, active, onChange }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-2 mb-4 scrollbar-hide lg:mb-0 lg:pb-0">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          onClick={() => onChange(tab.value)}
          className={`relative whitespace-nowrap text-sm px-4 py-2 rounded-xl transition-all min-h-[40px] flex items-center gap-1.5 ${
            active === tab.value
              ? 'text-neon font-bold'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {active === tab.value && (
            <motion.div
              layoutId="status-tab-bg"
              className="absolute inset-0 bg-neon/10 rounded-xl border border-neon/20"
            />
          )}
          <span className="relative">{tab.label}</span>
          {tab.count !== undefined && tab.count > 0 && (
            <span
              className={`relative inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold rounded-full ${
                active === tab.value
                  ? 'bg-neon text-primary-foreground'
                  : 'bg-muted text-muted-foreground'
              }`}
            >
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}