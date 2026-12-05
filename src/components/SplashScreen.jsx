import { motion } from 'framer-motion';

export default function SplashScreen() {
  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.5, ease: 'easeInOut' } }}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: '#000000',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <motion.img
        src="/my-zord-logo.jpg"
        alt="My Zord"
        initial={{ opacity: 0, scale: 0.88 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="object-contain select-none"
        style={{ width: '65vw', maxWidth: 340 }}
        draggable={false}
      />
    </motion.div>
  );
}