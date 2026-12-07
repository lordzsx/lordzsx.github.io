import { motion } from 'framer-motion';

export default function EmptyState({ icon: Icon, title, subtitle }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center py-28 px-6"
    >
      <div
        className="w-24 h-24 rounded-full flex items-center justify-center mb-7"
        style={{
          background: 'radial-gradient(circle at 50% 50%, rgb(var(--neon-rgb) / 0.12) 0%, rgba(0,0,0,0) 70%)',
          border: '1.5px solid rgb(var(--neon-rgb) / 0.3)',
          boxShadow: '0 0 30px rgb(var(--neon-rgb) / 0.1)',
        }}
      >
        <Icon size={38} className="text-neon" strokeWidth={1.5} />
      </div>
      <h3 className="text-xl font-bold text-foreground mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground text-center max-w-xs leading-relaxed">{subtitle}</p>
    </motion.div>
  );
}