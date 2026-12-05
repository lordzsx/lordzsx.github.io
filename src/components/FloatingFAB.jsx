import { motion } from 'framer-motion';
import { Pencil } from 'lucide-react';

export default function FloatingFAB({ onClick }) {
  return (
    <motion.button
      whileTap={{ scale: 0.88 }}
      whileHover={{ scale: 1.08 }}
      onClick={onClick}
      className="fixed left-4 bottom-24 lg:bottom-8 z-40 w-12 h-12 rounded-full flex items-center justify-center shadow-lg"
      style={{
        background: 'rgba(30,30,30,0.9)',
        border: '1px solid rgb(var(--neon-rgb) / 0.25)',
        boxShadow: '0 0 20px rgb(var(--neon-rgb) / 0.15)',
        backdropFilter: 'blur(20px)',
      }}
    >
      <Pencil size={18} className="text-neon" />
    </motion.button>
  );
}